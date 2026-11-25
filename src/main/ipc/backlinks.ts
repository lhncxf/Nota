import { ipcMain } from 'electron'
import { join, relative, dirname, normalize } from 'path'
import { noteIndex } from './note-index'
import { getVaultPath } from './settings'

export interface BacklinkItem {
  path: string
  name: string
  context: string
  line: number
}

function resolveLinkPath(linkPath: string, linkingDir: string, vaultPath: string): string | null {
  const clean = linkPath.split('#')[0].split('?')[0].trim()
  if (!clean || clean.startsWith('http://') || clean.startsWith('https://') || clean.startsWith('#')) {
    return null
  }
  const resolved = normalize(join(linkingDir, clean))
  if (!resolved.startsWith(vaultPath)) return null
  const rel = relative(vaultPath, resolved)
  const idx = rel.lastIndexOf('.')
  return idx > rel.lastIndexOf('/') ? rel : rel + '.md'
}

export function registerBacklinksIPC(): void {
  ipcMain.handle('backlinks:scan', async (_, notePath: string): Promise<BacklinkItem[]> => {
    if (!notePath) return []

    await noteIndex.ensureBuilt()
    const vaultPath = getVaultPath()
    const targetPath = normalize(join(vaultPath, notePath))
    const results: BacklinkItem[] = []

    for (const note of noteIndex.getAll()) {
      if (normalize(join(vaultPath, note.path)) === targetPath) continue

      const lines = note.content.split('\n')
      const linkingDir = dirname(join(vaultPath, note.path))
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i]
        const regex = /\[([^\]]*)\]\(([^)]*)\)/g
        let match: RegExpExecArray | null
        while ((match = regex.exec(line)) !== null) {
          const resolved = resolveLinkPath(match[2], linkingDir, vaultPath)
          if (resolved && normalize(join(vaultPath, resolved)) === targetPath) {
            const ctxStart = Math.max(0, match.index - 30)
            const ctxEnd = Math.min(line.length, match.index + match[0].length + 30)
            let context = line.slice(ctxStart, ctxEnd).trim()
            if (ctxStart > 0) context = '…' + context
            if (ctxEnd < line.length) context = context + '…'
            results.push({
              path: note.path,
              name: note.name,
              context,
              line: i + 1
            })
          }
        }
      }
    }

    return results
  })
}
