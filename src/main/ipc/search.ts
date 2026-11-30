import { ipcMain } from 'electron'
import { noteIndex } from './note-index'
import { existsSync, readFileSync } from 'fs'
import { join } from 'path'
import { getDataDir } from './settings'

interface SearchResult {
  path: string
  name: string
  matches: { line: number; text: string; column: number; isCode: boolean }[]
}

function getLockPaths(): Set<string> {
  const lockFile = join(getDataDir(), 'note-locks.json')
  if (!existsSync(lockFile)) return new Set()
  try {
    const data = JSON.parse(readFileSync(lockFile, 'utf-8'))
    return new Set(Array.isArray(data) ? data : [])
  } catch {
    return new Set()
  }
}

function isLocked(path: string, lockPaths: Set<string>): boolean {
  if (lockPaths.has(path)) return true
  const parts = path.split('/')
  for (let i = 1; i < parts.length; i++) {
    if (lockPaths.has(parts.slice(0, i).join('/'))) return true
  }
  return false
}

export function registerSearchIPC(): void {
  /** 标签清单:扫描全部笔记 frontmatter 的 tags 字段(数组或单值),锁定笔记跳过 */
  ipcMain.handle('search:tags', async () => {
    await noteIndex.ensureBuilt()
    const lockPaths = getLockPaths()
    const tagMap = new Map<string, { path: string; name: string }[]>()
    for (const note of noteIndex.getAll()) {
      if (isLocked(note.path, lockPaths)) continue
      const raw = note.frontmatter?.tags
      const tags = Array.isArray(raw)
        ? raw
        : typeof raw === 'string' && raw.trim()
          ? [raw]
          : []
      for (const t of tags) {
        const tag = String(t).trim()
        if (!tag) continue
        if (!tagMap.has(tag)) tagMap.set(tag, [])
        tagMap.get(tag)!.push({ path: note.path, name: note.name })
      }
    }
    return Array.from(tagMap.entries())
      .map(([tag, notes]) => ({ tag, count: notes.length, notes }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, 'zh'))
  })

  ipcMain.handle('search:fulltext', async (_, query: string) => {
    if (!query.trim()) return []

    await noteIndex.ensureBuilt()
    const lowerQuery = query.toLowerCase()
    const results: SearchResult[] = []
    const lockPaths = getLockPaths()

    for (const note of noteIndex.getAll()) {
      if (isLocked(note.path, lockPaths)) continue
      const matches: SearchResult['matches'] = []

      let bodyContent = note.content
      let fmLineCount = 0
      if (note.content.trimStart().startsWith('---')) {
        const afterFirst = note.content.slice(note.content.indexOf('---') + 3)
        const endIdx = afterFirst.indexOf('\n---')
        if (endIdx !== -1) {
          const fmBlock = note.content.slice(0, note.content.indexOf('---') + 3 + endIdx + 4)
          bodyContent = note.content.slice(fmBlock.length).replace(/^\n+/, '')
          fmLineCount = fmBlock.split('\n').length
        }
      }

      const nameMatch = note.name.toLowerCase().includes(lowerQuery)
      if (nameMatch) {
        matches.push({ line: 0, text: note.name, column: 0, isCode: false })
      }

      const bodyLines = bodyContent.split('\n')
      let inCodeBlock = false
      for (let i = 0; i < bodyLines.length; i++) {
        const raw = bodyLines[i]
        const trimmed = raw.trim()
        if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
          inCodeBlock = !inCodeBlock
          continue
        }
        const lowerLine = raw.toLowerCase()
        const idx = lowerLine.indexOf(lowerQuery)
        if (idx !== -1) {
          matches.push({
            line: fmLineCount + i + 1,
            text: raw.trim(),
            column: idx,
            isCode: inCodeBlock || raw.includes('`')
          })
        }
      }

      if (matches.length > 0) {
        results.push({
          path: note.path,
          name: note.name,
          matches: matches.slice(0, 10)
        })
      }
    }

    return results.slice(0, 50)
  })
}
