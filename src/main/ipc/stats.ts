import { ipcMain } from 'electron'
import { readdir } from 'fs/promises'
import { join } from 'path'
import { existsSync } from 'fs'
import { noteIndex } from './note-index'
import { getVaultPath } from './settings'

interface VaultStats {
  totalNotes: number
  totalWords: number
  totalAssets: number
  totalFolders: number
  weeklyCount: number
  heatmap: { date: string; count: number }[]
  topByWords: { name: string; path: string; words: number }[]
  recentEdited: { name: string; path: string; modifiedAt: number }[]
  randomNote: { name: string; path: string } | null
}

function countWords(text: string): number {
  const noFrontmatter = text.replace(/^---[\s\S]*?---/, '')
  const cleaned = noFrontmatter
    .replace(/```[\s\S]*?```/g, '')
    .replace(/!\[.*?\]\(.*?\)/g, '')
    .replace(/\[.*?\]\(.*?\)/g, '')
    .replace(/[#*_~`>|]/g, '')
    .replace(/- \[[ x]\]/g, '')
    .replace(/\d+\./g, '')
    .replace(/\|/g, '')
    .trim()
  const chinese = (cleaned.match(/[一-鿿㐀-䶿]/g) || []).length
  const english = cleaned
    .replace(/[一-鿿㐀-䶿]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 0).length
  return chinese + english
}

async function countFilesInDir(dirPath: string): Promise<number> {
  let count = 0
  const entries = await readdir(dirPath, { withFileTypes: true })
  for (const entry of entries) {
    if (entry.isDirectory()) {
      count += await countFilesInDir(join(dirPath, entry.name))
    } else if (entry.isFile()) {
      count++
    }
  }
  return count
}

export function registerStatsIPC(): void {
  ipcMain.handle('stats:get', async (): Promise<VaultStats> => {
    await noteIndex.ensureBuilt()
    const notes = noteIndex.getAll()

    let totalWords = 0
    const wordMap: { name: string; path: string; words: number }[] = []
    const heatmapMap = new Map<string, number>()
    const folderSet = new Set<string>()

    for (const note of notes) {
      const words = countWords(note.content)
      totalWords += words
      wordMap.push({ name: note.name, path: note.path, words })

      const date = new Date(note.mtime).toISOString().slice(0, 10)
      heatmapMap.set(date, (heatmapMap.get(date) || 0) + 1)

      const parts = note.path.split('/')
      for (let i = 1; i < parts.length; i++) {
        folderSet.add(parts.slice(0, i).join('/'))
      }
    }

    // 资源数量需要单独扫描 assets 目录
    let totalAssets = 0
    const vaultPath = getVaultPath()
    const assetsDir = join(vaultPath, 'assets')
    if (existsSync(assetsDir)) {
      try {
        totalAssets = await countFilesInDir(assetsDir)
      } catch { /* ignore */ }
    }

    const now = new Date()
    const heatmap: { date: string; count: number }[] = []
    for (let i = 364; i >= 0; i--) {
      const d = new Date(now)
      d.setDate(d.getDate() - i)
      const dateStr = d.toISOString().slice(0, 10)
      heatmap.push({ date: dateStr, count: heatmapMap.get(dateStr) || 0 })
    }

    const weeklyCount = heatmap.slice(-7).reduce((sum, d) => sum + d.count, 0)

    wordMap.sort((a, b) => b.words - a.words)

    const sorted = [...notes].sort((a, b) => b.mtime - a.mtime)

    const randomNote = notes.length
      ? (() => {
          const n = notes[Math.floor(Math.random() * notes.length)]
          return { name: n.name, path: n.path }
        })()
      : null

    return {
      totalNotes: notes.length,
      totalWords,
      totalAssets,
      totalFolders: folderSet.size,
      weeklyCount,
      heatmap,
      topByWords: wordMap.slice(0, 5),
      recentEdited: sorted.slice(0, 7).map(n => ({
        name: n.name,
        path: n.path,
        modifiedAt: n.mtime
      })),
      randomNote
    }
  })
}
