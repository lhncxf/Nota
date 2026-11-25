import { readdir, readFile, stat } from 'fs/promises'
import { join, extname, relative, basename } from 'path'
import matter from 'gray-matter'
import { watch } from 'fs'
import { isSystemDir } from '../utils/system-dirs'

export interface IndexedNote {
  content: string
  frontmatter: Record<string, unknown>
  mtime: number
  path: string
  name: string
}

class NoteIndex {
  private cache = new Map<string, IndexedNote>()
  private vaultPath = ''
  private ready = false
  private building: Promise<void> | null = null
  private watcher: ReturnType<typeof watch> | null = null

  async ensureBuilt(): Promise<void> {
    // 延迟导入避免循环依赖
    const { getVaultPath } = await import('./settings')
    const currentVault = getVaultPath()

    if (this.vaultPath !== currentVault) {
      this.destroy()
      this.vaultPath = currentVault
    }

    if (this.ready) return
    if (this.building) {
      await this.building
      return
    }
    this.building = this.build()
    await this.building
    this.building = null
    this.ready = true
    this.startWatching()
  }

  getAll(): IndexedNote[] {
    return Array.from(this.cache.values())
  }

  get(relativePath: string): IndexedNote | undefined {
    return this.cache.get(relativePath)
  }

  async refreshFile(relativePath: string): Promise<void> {
    try {
      const fullPath = join(this.vaultPath, relativePath)
      const content = await readFile(fullPath, 'utf-8')
      const s = await stat(fullPath)
      const parsed = matter(content)
      this.cache.set(relativePath, {
        content,
        frontmatter: parsed.data as Record<string, unknown>,
        mtime: s.mtimeMs,
        path: relativePath,
        name: basename(relativePath, '.md')
      })
    } catch {
      this.cache.delete(relativePath)
    }
  }

  invalidate(relativePath: string): void {
    this.cache.delete(relativePath)
  }

  reindexAll(): void {
    this.cache.clear()
    this.ready = false
    this.building = null
  }

  destroy(): void {
    if (this.watcher) {
      this.watcher.close()
      this.watcher = null
    }
    this.cache.clear()
    this.ready = false
    this.building = null
  }

  private async build(): Promise<void> {
    await this.walkDir(this.vaultPath)
  }

  private async walkDir(dirPath: string): Promise<void> {
    let entries
    try {
      entries = await readdir(dirPath, { withFileTypes: true })
    } catch {
      return
    }

    for (const entry of entries) {
      if (isSystemDir(entry.name)) continue

      const fullPath = join(dirPath, entry.name)
      if (entry.isDirectory()) {
        await this.walkDir(fullPath)
      } else if (entry.isFile() && extname(entry.name).toLowerCase() === '.md') {
        try {
          const content = await readFile(fullPath, 'utf-8')
          const s = await stat(fullPath)
          const parsed = matter(content)
          const relPath = relative(this.vaultPath, fullPath)
          this.cache.set(relPath, {
            content,
            frontmatter: parsed.data as Record<string, unknown>,
            mtime: s.mtimeMs,
            path: relPath,
            name: basename(relPath, '.md')
          })
        } catch {
          // skip unreadable files
        }
      }
    }
  }

  private startWatching(): void {
    if (this.watcher) return
    try {
      this.watcher = watch(this.vaultPath, { recursive: true }, (_eventType, filename) => {
        if (!filename || !filename.endsWith('.md')) return
        const relPath = filename.startsWith(this.vaultPath)
          ? relative(this.vaultPath, filename)
          : filename
        if (relPath.split('/').some(p => isSystemDir(p))) return
        this.refreshFile(relPath)
      })
    } catch {
      // fs.watch may fail on some setups, degrade gracefully
    }
  }
}

export const noteIndex = new NoteIndex()
