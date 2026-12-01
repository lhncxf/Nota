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

function timeStr(date: Date = new Date()): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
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

function dailyFilePath(dateStr: string): { filePath: string; relativePath: string } {
  const vaultPath = getVaultPath()
  const dirPath = join(vaultPath, DAILY_DIR)
  return {
    filePath: join(dirPath, `${dateStr}.md`),
    relativePath: `${DAILY_DIR}/${dateStr}.md`
  }
}

/** 确保某天的每日笔记存在：不存在则按模板（templates/日记.md 优先）创建 */
async function ensureDailyNote(dateStr: string): Promise<{ filePath: string; relativePath: string }> {
  const { filePath, relativePath } = dailyFilePath(dateStr)
  if (existsSync(filePath)) return { filePath, relativePath }

  const dirPath = join(getVaultPath(), DAILY_DIR)
  if (!existsSync(dirPath)) {
    await mkdir(dirPath, { recursive: true })
  }

  let content = getDailyTemplateContent()
  const templatePath = join(getVaultPath(), 'templates', '日记.md')
  if (existsSync(templatePath)) {
    try {
      content = await readFile(templatePath, 'utf-8')
    } catch {
      // use default
    }
  }
  content = content.replace(/\{date\}/g, dateStr)
  await writeFile(filePath, content, 'utf-8')

  return { filePath, relativePath }
}

/**
 * 把一行追加到指定小节（如「## 今日事项」）末尾：
 * 小节存在 → 插入到小节内最后一个列表项之后（跳过尾部空行）；
 * 小节不存在 → 在文末新建标题。只追加、不改动已有行。
 */
function appendToSection(content: string, heading: string, line: string): string {
  const lines = content.split('\n')
  const hIdx = lines.findIndex(l => l.trim().startsWith(heading))
  if (hIdx === -1) {
    const base = content.endsWith('\n') ? content : `${content}\n`
    return `${base}\n${heading}\n\n${line}\n`
  }
  let end = hIdx + 1
  while (end < lines.length && !lines[end].trimStart().startsWith('## ')) end++
  let insertAt = end
  while (insertAt > hIdx + 1 && lines[insertAt - 1].trim() === '') insertAt--
  lines.splice(insertAt, 0, line)
  return lines.join('\n')
}

export function registerDailyIPC(): void {
  ipcMain.handle('daily:open', async (_, date?: string) => {
    const dateStr = date || todayStr()
    const existed = existsSync(dailyFilePath(dateStr).filePath)
    const { relativePath } = await ensureDailyNote(dateStr)
    return { path: relativePath, created: !existed }
  })

  /** 快速记录：追加「- HH:MM 内容」到今日笔记的「快速记录」小节（笔记/小节不存在则自动创建） */
  ipcMain.handle('daily:capture', async (_, content: string): Promise<{ path: string; time: string } | null> => {
    const text = String(content ?? '').trim().slice(0, 500)
    if (!text) return null
    const { filePath, relativePath } = await ensureDailyNote(todayStr())
    const note = await readFile(filePath, 'utf-8')
    const time = timeStr()
    const updated = appendToSection(note, '## 快速记录', `- ${time} ${text}`)
    await writeFile(filePath, updated, 'utf-8')
    return { path: relativePath, time }
  })

  /** 追加待办：追加「- [ ] 内容」到今日笔记的「今日事项」小节。append-only，不勾选不删除 */
  ipcMain.handle('daily:append-todo', async (_, content: string): Promise<{ path: string } | null> => {
    const text = String(content ?? '').trim().slice(0, 300)
    if (!text) return null
    const { filePath, relativePath } = await ensureDailyNote(todayStr())
    const note = await readFile(filePath, 'utf-8')
    const updated = appendToSection(note, '## 今日事项', `- [ ] ${text}`)
    await writeFile(filePath, updated, 'utf-8')
    return { path: relativePath }
  })

  /** 勾选/取消待办：在今日笔记「今日事项」小节按文本匹配第一条，翻转 checkbox。只改标记，不增删行 */
  ipcMain.handle('daily:toggle-todo', async (_, text: string, done: boolean): Promise<{ path: string } | null> => {
    const target = String(text ?? '').trim()
    if (!target) return null
    const { filePath, relativePath } = dailyFilePath(todayStr())
    if (!existsSync(filePath)) return null
    const note = await readFile(filePath, 'utf-8')
    const lines = note.split('\n')
    const hIdx = lines.findIndex(l => l.trim().startsWith('## 今日事项'))
    if (hIdx === -1) return null
    for (let i = hIdx + 1; i < lines.length; i++) {
      if (lines[i].trimStart().startsWith('## ')) break
      const m = lines[i].match(/^(\s*-\s\[)( |x|X)(\]\s*)(.+)$/)
      if (!m) continue
      const isChecked = m[2].toLowerCase() === 'x'
      if (isChecked === done || m[4].trim() !== target) continue
      lines[i] = `${m[1]}${done ? 'x' : ' '}${m[3]}${m[4]}`
      await writeFile(filePath, lines.join('\n'), 'utf-8')
      return { path: relativePath }
    }
    return null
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
