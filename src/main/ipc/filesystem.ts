import { ipcMain, dialog, shell } from 'electron'
import {
  readdir,
  readFile,
  writeFile,
  mkdir,
  rename,
  stat,
  copyFile,
  rm,
  cp
} from 'fs/promises'
import { existsSync } from 'fs'
import { join, extname, basename, dirname, relative } from 'path'
import matter from 'gray-matter'
import { getVaultPath } from './settings'
import { saveHistorySnapshot } from './history'
import { noteIndex } from './note-index'
import { isSystemDir } from '../utils/system-dirs'

interface FileNode {
  name: string
  path: string
  type: 'file' | 'folder'
  children?: FileNode[]
  modifiedAt?: number
  createdAt?: number
}

// 隐藏常见 AI/程序生成的配置文件
const HIDDEN_FILES = new Set([
  'CLAUDE.md',
  'README.md',
  'AGENTS.md',
  'MEMORY.md',
  'package.json',
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'tsconfig.json',
  '.gitignore',
  '.DS_Store',
  'opencode.json',
  'LICENSE'
])

function isHiddenFile(name: string): boolean {
  return HIDDEN_FILES.has(name) || isSystemDir(name)
}

async function buildFileTree(dirPath: string, basePath: string): Promise<FileNode[]> {
  const items: FileNode[] = []

  try {
    const entries = await readdir(dirPath, { withFileTypes: true })
    for (const entry of entries) {
      if (isHiddenFile(entry.name)) continue

      const fullPath = join(dirPath, entry.name)
      const relativePath = relative(basePath, fullPath)

      if (entry.isDirectory()) {
        items.push({
          name: entry.name,
          path: relativePath,
          type: 'folder',
          children: await buildFileTree(fullPath, basePath)
        })
      } else if (entry.isFile() && extname(entry.name).toLowerCase() === '.md') {
        const s = await stat(fullPath)
        items.push({
          name: basename(entry.name, '.md'),
          path: relativePath,
          type: 'file',
          modifiedAt: s.mtimeMs,
          createdAt: s.birthtimeMs
        })
      }
    }
  } catch {
    // directory might not exist yet
  }

  items.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'folder' ? -1 : 1
    return a.name.localeCompare(b.name, 'zh', { numeric: true, sensitivity: 'base' })
  })

  return items
}

async function ensureDir(filePath: string): Promise<void> {
  const dir = dirname(filePath)
  if (!existsSync(dir)) {
    await mkdir(dir, { recursive: true })
  }
}

export function registerFilesystemIPC(): void {
  ipcMain.handle('fs:read-tree', async () => {
    const vaultPath = getVaultPath()
    return buildFileTree(vaultPath, vaultPath)
  })

  ipcMain.handle('fs:read-note', async (_, relativePath: string) => {
    const vaultPath = getVaultPath()
    const fullPath = join(vaultPath, relativePath)
    if (!existsSync(fullPath)) return null
    const content = await readFile(fullPath, 'utf-8')
    const { data: frontmatter, content: body } = matter(content)
    return { frontmatter, body, path: relativePath }
  })

  ipcMain.handle('fs:write-note', async (_, relativePath: string, body: string, frontmatter?: Record<string, unknown>) => {
    const vaultPath = getVaultPath()
    const fullPath = join(vaultPath, relativePath)

    try {
      await ensureDir(fullPath)

      let content: string
      if (frontmatter && Object.keys(frontmatter).length > 0) {
        content = matter.stringify(body, frontmatter)
      } else {
        content = body
      }

      await writeFile(fullPath, content, 'utf-8')
      // 跳过 .xxx 目录下的文件历史记录
      if (!relativePath.startsWith('.')) {
        await saveHistorySnapshot(relativePath, content)
      }
      noteIndex.refreshFile(relativePath)
      return true
    } catch (e) {
      console.error('fs:write-note error:', e)
      throw e
    }
  })

  ipcMain.handle('fs:stat', async (_, relativePath: string) => {
    const vaultPath = getVaultPath()
    const fullPath = join(vaultPath, relativePath)
    if (!existsSync(fullPath)) return null
    const s = await stat(fullPath)
    return { size: s.size, modifiedAt: s.mtimeMs, createdAt: s.birthtimeMs }
  })

  ipcMain.handle('fs:create-note', async (_, relativePath: string) => {
    const vaultPath = getVaultPath()
    const fullPath = join(vaultPath, relativePath)
    await ensureDir(fullPath)
    if (!existsSync(fullPath)) {
      await writeFile(fullPath, '', 'utf-8')
    }
    return relativePath
  })

  ipcMain.handle('fs:create-folder', async (_, relativePath: string) => {
    const vaultPath = getVaultPath()
    const fullPath = join(vaultPath, relativePath)
    await mkdir(fullPath, { recursive: true })
    return relativePath
  })

  ipcMain.handle('fs:delete', async (_, relativePath: string) => {
    const vaultPath = getVaultPath()
    const fullPath = join(vaultPath, relativePath)
    if (!existsSync(fullPath)) return true
    const trashDir = join(vaultPath, 'trash')
    await mkdir(trashDir, { recursive: true })
    const baseName = basename(relativePath)
    let finalName = baseName
    let counter = 1
    while (existsSync(join(trashDir, finalName))) {
      const ext = extname(baseName)
      const nameNoExt = ext ? baseName.slice(0, -ext.length) : baseName
      finalName = `${nameNoExt}-${counter}${ext}`
      counter++
    }
    const destPath = join(trashDir, finalName)
    await cp(fullPath, destPath, { recursive: true })
    await rm(fullPath, { recursive: true, force: true })
    const metaPath = destPath + '.meta.json'
    await writeFile(metaPath, JSON.stringify({
      originalPath: relativePath,
      deletedAt: Date.now()
    }), 'utf-8')
    if (relativePath.endsWith('.md')) {
      noteIndex.invalidate(relativePath)
    }
    return true
  })

  ipcMain.handle('fs:rename', async (_, oldPath: string, newPath: string) => {
    const vaultPath = getVaultPath()
    const fullOld = join(vaultPath, oldPath)
    const fullNew = join(vaultPath, newPath)
    if (existsSync(fullOld)) {
      await ensureDir(fullNew)
      await rename(fullOld, fullNew)
      if (oldPath.endsWith('.md')) {
        noteIndex.invalidate(oldPath)
        noteIndex.refreshFile(newPath)
      }
    }
    return newPath
  })

  ipcMain.handle('fs:save-image', async (_, imageData: string, fileName: string) => {
    const vaultPath = getVaultPath()
    const assetsDir = join(vaultPath, 'assets')
    if (!existsSync(assetsDir)) {
      await mkdir(assetsDir, { recursive: true })
    }
    const imagePath = join(assetsDir, fileName)
    const buffer = Buffer.from(imageData, 'base64')
    await writeFile(imagePath, buffer)
    return `assets/${fileName}`
  })

  ipcMain.handle('fs:choose-image', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openFile'],
      filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'] }]
    })
    if (result.canceled || result.filePaths.length === 0) return null

    const sourcePath = result.filePaths[0]
    const vaultPath = getVaultPath()
    const fileName = basename(sourcePath)
    const assetsDir = join(vaultPath, 'assets')
    if (!existsSync(assetsDir)) {
      await mkdir(assetsDir, { recursive: true })
    }
    const destPath = join(assetsDir, fileName)
    await copyFile(sourcePath, destPath)
    return `assets/${fileName}`
  })

  ipcMain.handle('fs:get-vault-path', async () => {
    return getVaultPath()
  })

  ipcMain.handle('fs:copy', async (_, srcPath: string, destDir: string) => {
    const vaultPath = getVaultPath()
    const fullSrc = join(vaultPath, srcPath)
    const srcName = basename(fullSrc)
    const fullDestDir = join(vaultPath, destDir)
    await ensureDir(join(fullDestDir, 'dummy'))

    let finalName = srcName
    let fullDest = join(fullDestDir, finalName)
    let counter = 1
    while (existsSync(fullDest)) {
      const ext = extname(srcName)
      const base = basename(srcName, ext)
      finalName = `${base} ${counter}${ext}`
      fullDest = join(fullDestDir, finalName)
      counter++
    }

    const srcStat = await stat(fullSrc)
    if (srcStat.isDirectory()) {
      await cp(fullSrc, fullDest, { recursive: true })
    } else {
      await copyFile(fullSrc, fullDest)
    }

    return relative(vaultPath, fullDest)
  })

  ipcMain.handle('fs:move', async (_, srcPath: string, destDir: string) => {
    const vaultPath = getVaultPath()
    const fullSrc = join(vaultPath, srcPath)
    const srcName = basename(fullSrc)
    const fullDestDir = join(vaultPath, destDir)
    await ensureDir(join(fullDestDir, 'dummy'))

    let finalName = srcName
    let fullDest = join(fullDestDir, finalName)
    let counter = 1
    while (existsSync(fullDest)) {
      const ext = extname(srcName)
      const base = basename(srcName, ext)
      finalName = `${base} ${counter}${ext}`
      fullDest = join(fullDestDir, finalName)
      counter++
    }

    await rename(fullSrc, fullDest)
    return relative(vaultPath, fullDest)
  })

  ipcMain.handle('fs:read-image', async (_, relativePath: string) => {
    const vaultPath = getVaultPath()
    const fullPath = join(vaultPath, relativePath)
    if (!existsSync(fullPath)) return null
    const buffer = await readFile(fullPath)
    return buffer.toString('base64')
  })

  ipcMain.handle('fs:list-assets', async () => {
    const vaultPath = getVaultPath()
    const assetsDir = join(vaultPath, 'assets')
    if (!existsSync(assetsDir)) return []

    const imageExts = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.bmp', '.ico']
    const assets: { path: string; name: string; size: number; type: string }[] = []

    async function scan(dir: string) {
      const entries = await readdir(dir, { withFileTypes: true })
      for (const entry of entries) {
        if (entry.name.startsWith('.')) continue
        const fullPath = join(dir, entry.name)
        if (entry.isDirectory()) {
          await scan(fullPath)
        } else if (entry.isFile()) {
          const ext = extname(entry.name).toLowerCase()
          const s = await stat(fullPath)
          const rel = relative(assetsDir, fullPath)
          assets.push({
            path: `assets/${rel}`,
            name: entry.name,
            size: s.size,
            type: imageExts.includes(ext) ? 'image' : 'file'
          })
        }
      }
    }

    await scan(assetsDir)
    return assets
  })

  ipcMain.handle('fs:delete-asset', async (_, assetPath: string) => {
    const vaultPath = getVaultPath()
    const fullPath = join(vaultPath, assetPath)
    if (!existsSync(fullPath)) return false
    try {
      await shell.trashItem(fullPath)
    } catch {
      await rm(fullPath, { force: true })
    }
    return true
  })

  ipcMain.handle('fs:read-asset-text', async (_, relativePath: string) => {
    const vaultPath = getVaultPath()
    const fullPath = join(vaultPath, relativePath)
    if (!existsSync(fullPath)) return null
    return await readFile(fullPath, 'utf-8')
  })

  ipcMain.handle('fs:read-asset-buffer', async (_, relativePath: string) => {
    const vaultPath = getVaultPath()
    const fullPath = join(vaultPath, relativePath)
    if (!existsSync(fullPath)) return null
    const buffer = await readFile(fullPath)
    return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength)
  })

  ipcMain.handle('fs:choose-attachment', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: '图片', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'] },
        { name: '文档', extensions: ['pdf', 'epub', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv'] },
        { name: '压缩包', extensions: ['zip', 'rar', '7z', 'tar', 'gz'] },
        { name: '所有文件', extensions: ['*'] }
      ]
    })
    if (result.canceled || result.filePaths.length === 0) return []

    const vaultPath = getVaultPath()
    const assetsDir = join(vaultPath, 'assets')
    if (!existsSync(assetsDir)) {
      await mkdir(assetsDir, { recursive: true })
    }

    const saved: string[] = []
    for (const sourcePath of result.filePaths) {
      let fileName = basename(sourcePath)
      let destPath = join(assetsDir, fileName)
      let counter = 1
      while (existsSync(destPath)) {
        const ext = extname(fileName)
        const base = basename(fileName, ext)
        fileName = `${base} ${counter}${ext}`
        destPath = join(assetsDir, fileName)
        counter++
      }
      await copyFile(sourcePath, destPath)
      saved.push(`assets/${fileName}`)
    }
    return saved
  })

  ipcMain.handle('trash:list', async () => {
    const vaultPath = getVaultPath()
    const trashDir = join(vaultPath, 'trash')
    if (!existsSync(trashDir)) return []
    const entries = await readdir(trashDir)
    const items: { name: string; originalPath: string; deletedAt: number; isFolder: boolean }[] = []
    for (const entry of entries) {
      if (entry.endsWith('.meta.json')) continue
      const fullPath = join(trashDir, entry)
      const metaPath = fullPath + '.meta.json'
      const s = await stat(fullPath)
      let originalPath = entry
      let deletedAt = s.mtimeMs
      if (existsSync(metaPath)) {
        try {
          const meta = JSON.parse(await readFile(metaPath, 'utf-8'))
          originalPath = meta.originalPath || entry
          deletedAt = meta.deletedAt || s.mtimeMs
        } catch { /* ignore */ }
      }
      items.push({
        name: entry,
        originalPath,
        deletedAt,
        isFolder: s.isDirectory()
      })
    }
    items.sort((a, b) => b.deletedAt - a.deletedAt)
    return items
  })

  ipcMain.handle('trash:restore', async (_, name: string) => {
    const vaultPath = getVaultPath()
    const trashDir = join(vaultPath, 'trash')
    const srcPath = join(trashDir, name)
    const metaPath = srcPath + '.meta.json'
    if (!existsSync(srcPath)) return false
    let originalPath = name
    if (existsSync(metaPath)) {
      try {
        const meta = JSON.parse(await readFile(metaPath, 'utf-8'))
        originalPath = meta.originalPath || name
      } catch { /* ignore */ }
    }
    const destPath = join(vaultPath, originalPath)
    if (existsSync(destPath)) return false
    const destDir = dirname(destPath)
    if (!existsSync(destDir)) await mkdir(destDir, { recursive: true })
    await rename(srcPath, destPath)
    if (existsSync(metaPath)) await rm(metaPath)
    return true
  })

  ipcMain.handle('trash:delete', async (_, name: string) => {
    const vaultPath = getVaultPath()
    const trashDir = join(vaultPath, 'trash')
    const fullPath = join(trashDir, name)
    const metaPath = fullPath + '.meta.json'
    if (!existsSync(fullPath)) return false
    try {
      await shell.trashItem(fullPath)
    } catch {
      await rm(fullPath, { recursive: true, force: true })
    }
    if (existsSync(metaPath)) await rm(metaPath)
    return true
  })

  ipcMain.handle('trash:clear', async () => {
    const vaultPath = getVaultPath()
    const trashDir = join(vaultPath, 'trash')
    if (!existsSync(trashDir)) return true
    await rm(trashDir, { recursive: true, force: true })
    return true
  })
}
