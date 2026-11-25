import { ipcMain } from 'electron'
import { readdir, readFile, writeFile, mkdir } from 'fs/promises'
import { existsSync } from 'fs'
import { join, basename } from 'path'
import { getVaultPath } from './settings'

interface TemplateInfo {
  name: string
  path: string
  preview: string
  content: string
}

const DEFAULT_TEMPLATES: Record<string, string> = {
  '会议记录.md': `---
标签: [会议]
类型: 会议记录
---

# 会议记录

## 基本信息

- **日期**：
- **主题**：
- **参与人**：
- **主持人**：

## 议题

### 议题一



### 议题二



## 决议



## 待办事项

- [ ] 
- [ ] 
`,
  '读书笔记.md': `---
标签: [读书]
类型: 读书笔记
---

# 《书名》读书笔记

## 基本信息

- **书名**：
- **作者**：
- **阅读时间**：

## 核心观点



## 精彩摘录

> 

## 个人思考



## 行动计划

- [ ] 
`,
  '日记.md': `---
标签: [日记]
类型: 日记
---

# 日记

## 今日天气



## 今日事项



## 心情与感悟



## 明日计划

- [ ] 
`,
  '项目计划.md': `---
标签: [项目]
类型: 项目计划
---

# 项目计划

## 项目概述

- **项目名称**：
- **目标**：
- **负责人**：
- **起止日期**：

## 阶段划分

### 第一阶段

- 目标：
- 时间：
- 交付物：

### 第二阶段

- 目标：
- 时间：
- 交付物：

## 资源需求



## 风险评估

| 风险 | 影响 | 应对措施 |
|------|------|----------|
|  |  |  |
`,
  '周总结.md': `---
标签: [周总结]
类型: 周总结
---

# 周总结

## 本周完成

- [x] 
- [x] 
- [ ] 

## 本周收获



## 遇到的问题



## 下周计划

- [ ] 
- [ ] 

## 自我评价

⭐⭐⭐⭐⭐
`
}

async function ensureTemplates(vaultPath: string): Promise<void> {
  const templatesDir = join(vaultPath, 'templates')
  if (!existsSync(templatesDir)) {
    await mkdir(templatesDir, { recursive: true })
  }
  for (const [fileName, content] of Object.entries(DEFAULT_TEMPLATES)) {
    const filePath = join(templatesDir, fileName)
    if (!existsSync(filePath)) {
      await writeFile(filePath, content, 'utf-8')
    }
  }
}

export function registerTemplatesIPC(): void {
  ipcMain.handle('templates:list', async (): Promise<TemplateInfo[]> => {
    const vaultPath = getVaultPath()
    await ensureTemplates(vaultPath)
    const templatesDir = join(vaultPath, 'templates')
    const entries = await readdir(templatesDir, { withFileTypes: true })
    const templates: TemplateInfo[] = []
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.md')) continue
      const fullPath = join(templatesDir, entry.name)
      const content = await readFile(fullPath, 'utf-8')
      const lines = content.split('\n')
      let preview = ''
      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed || trimmed.startsWith('---') || trimmed.startsWith('标签:') || trimmed.startsWith('类型:')) continue
        preview = trimmed.replace(/^#+\s*/, '')
        break
      }
      templates.push({
        name: basename(entry.name, '.md'),
        path: `templates/${entry.name}`,
        preview: preview || '空白模板',
        content
      })
    }
    templates.sort((a, b) => a.name.localeCompare(b.name, 'zh'))
    return templates
  })

  ipcMain.handle('templates:read', async (_, templatePath: string): Promise<string | null> => {
    const vaultPath = getVaultPath()
    const fullPath = join(vaultPath, templatePath)
    if (!existsSync(fullPath)) return null
    return readFile(fullPath, 'utf-8')
  })

  ipcMain.handle('templates:create', async (_, name: string): Promise<string> => {
    const vaultPath = getVaultPath()
    await ensureTemplates(vaultPath)
    const safeName = name.replace(/[/\\]/g, '_')
    const fileName = safeName.endsWith('.md') ? safeName : `${safeName}.md`
    const filePath = join(vaultPath, 'templates', fileName)
    if (!existsSync(filePath)) {
      await writeFile(filePath, '', 'utf-8')
    }
    return `templates/${fileName}`
  })

  ipcMain.handle('templates:delete', async (_, templatePath: string): Promise<boolean> => {
    const vaultPath = getVaultPath()
    const fullPath = join(vaultPath, templatePath)
    if (!existsSync(fullPath)) return false
    const { unlink } = await import('fs/promises')
    await unlink(fullPath)
    return true
  })
}
