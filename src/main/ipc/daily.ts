import { ipcMain } from 'electron'
import { readFile, writeFile, mkdir, rm } from 'fs/promises'
import { existsSync, readdirSync } from 'fs'
import { join } from 'path'
import { getVaultPath } from './settings'

function todayStr(date: Date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function getDailyTemplateContent(): string {
  return `---
标签: [日记]
日期: {date}
---

# 日记 {date}

## 今日事项



## 心情与感悟



## 明日计划

- [ ]
`
}

const DAILY_DIR = '.daily'

export function registerDailyIPC(): void {
  ipcMain.handle('daily:open', async (_, date?: string) => {
    const vaultPath = getVaultPath()
    const dateStr = date || todayStr()
    const noteName = `${dateStr}.md`
    const dirPath = join(vaultPath, DAILY_DIR)
    const filePath = join(dirPath, noteName)
    const relativePath = `${DAILY_DIR}/${noteName}`

    if (existsSync(filePath)) {
      return { path: relativePath, created: false }
    }

    if (!existsSync(dirPath)) {
      await mkdir(dirPath, { recursive: true })
    }

    let content = getDailyTemplateContent()
    const templatePath = join(vaultPath, 'templates', '日记.md')
    if (existsSync(templatePath)) {
      try {
        content = await readFile(templatePath, 'utf-8')
      } catch {
        // use default
      }
    }
    content = content.replace(/\{date\}/g, dateStr)
    await writeFile(filePath, content, 'utf-8')

    return { path: relativePath, created: true }
  })

  ipcMain.handle('daily:list-month', async (_, year: number, month: number) => {
    const vaultPath = getVaultPath()
    const dirPath = join(vaultPath, DAILY_DIR)

    if (!existsSync(dirPath)) return []

    const pattern = /^(\d{4}-\d{2}-\d{2})\.md$/
    const dates: string[] = []

    try {
      const entries = readdirSync(dirPath, { withFileTypes: true })
      for (const entry of entries) {
        if (!entry.isFile()) continue
        const match = entry.name.match(pattern)
        if (!match) continue
        const d = match[1]
        const parts = d.split('-')
        if (parseInt(parts[0]) === year && parseInt(parts[1]) === month) {
          dates.push(d)
        }
      }
    } catch {
      return []
    }

    return dates
  })

  ipcMain.handle('daily:clear', async () => {
    const vaultPath = getVaultPath()
    const dirPath = join(vaultPath, DAILY_DIR)
    if (existsSync(dirPath)) {
      await rm(dirPath, { recursive: true, force: true })
    }
    return true
  })
}
