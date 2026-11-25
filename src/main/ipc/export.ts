import { ipcMain, dialog, BrowserWindow } from 'electron'
import { writeFile } from 'fs/promises'
import { join, basename } from 'path'
import { getVaultPath, getDataDir } from './settings'
import { marked } from 'marked'
import { existsSync, readFileSync } from 'fs'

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

function generateHtml(title: string, body: string): string {
  const html = marked.parse(body) as string

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title}</title>
<style>
  :root { --font-sans: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif; --font-mono: 'SF Mono', Monaco, 'Fira Code', Consolas, monospace; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: var(--font-sans); max-width: 800px; margin: 0 auto; padding: 40px 24px; color: #1a1a1a; line-height: 1.8; }
  h1 { font-size: 1.8em; margin: 24px 0 12px; padding-bottom: 8px; border-bottom: 1px solid #e5e5e5; }
  h2 { font-size: 1.5em; margin: 20px 0 10px; padding-bottom: 6px; border-bottom: 1px solid #eee; }
  h3 { font-size: 1.25em; margin: 16px 0 8px; }
  p { margin: 8px 0; }
  a { color: #0066cc; text-decoration: none; }
  a:hover { text-decoration: underline; }
  img { max-width: 100%; border-radius: 6px; margin: 8px 0; }
  blockquote { border-left: 3px solid #ddd; margin: 8px 0; padding: 4px 16px; color: #666; }
  pre { background: #f6f8fa; border-radius: 8px; padding: 16px; overflow-x: auto; margin: 12px 0; font-size: 0.875em; }
  code { font-family: var(--font-mono); font-size: 0.9em; }
  p code, li code { background: #f0f0f0; padding: 2px 6px; border-radius: 4px; }
  table { border-collapse: collapse; width: 100%; margin: 12px 0; }
  th, td { border: 1px solid #ddd; padding: 8px 12px; text-align: left; }
  th { background: #f6f8fa; font-weight: 600; }
  ul, ol { padding-left: 24px; margin: 8px 0; }
  li { margin: 4px 0; }
  hr { border: none; border-top: 1px solid #e5e5e5; margin: 24px 0; }
  .task-list-item { list-style: none; margin-left: -20px; }
  .task-list-item input { margin-right: 6px; }
</style>
</head>
<body>
${html}
</body>
</html>`
}

export function registerExportIPC(): void {
  ipcMain.handle('export:html', async (_, notePath: string) => {
    if (notePath !== '__clipboard__') {
      const lockPaths = getLockPaths()
      if (isLocked(notePath, lockPaths)) {
        return { success: false, reason: 'locked' }
      }
    }

    const vaultPath = getVaultPath()
    const { readFileSync } = await import('fs')
    const matter = (await import('gray-matter')).default

    let fullPath: string
    let body: string
    if (notePath === '__clipboard__') {
      body = ''
    } else {
      fullPath = join(vaultPath, notePath)
      const raw = readFileSync(fullPath, 'utf-8')
      const parsed = matter(raw)
      body = parsed.content
    }

    const title = notePath === '__clipboard__' ? '笔记' : basename(notePath, '.md')
    const htmlContent = generateHtml(title, body)

    const { canceled, filePath } = await dialog.showSaveDialog(BrowserWindow.getFocusedWindow()!, {
      title: '导出 HTML',
      defaultPath: `${title}.html`,
      filters: [{ name: 'HTML', extensions: ['html'] }]
    })
    if (canceled || !filePath) return { success: false, reason: 'cancelled' }

    await writeFile(filePath, htmlContent, 'utf-8')
    return { success: true }
  })

  ipcMain.handle('export:pdf', async (_, notePath: string) => {
    if (notePath !== '__clipboard__') {
      const lockPaths = getLockPaths()
      if (isLocked(notePath, lockPaths)) {
        return { success: false, reason: 'locked' }
      }
    }

    const vaultPath = getVaultPath()
    const { readFileSync } = await import('fs')
    const matter = (await import('gray-matter')).default

    let body: string
    if (notePath === '__clipboard__') {
      body = ''
    } else {
      const fullPath = join(vaultPath, notePath)
      const raw = readFileSync(fullPath, 'utf-8')
      const parsed = matter(raw)
      body = parsed.content
    }

    const title = notePath === '__clipboard__' ? '笔记' : basename(notePath, '.md')
    const htmlContent = generateHtml(title, body)

    const win = BrowserWindow.getFocusedWindow()!
    const pdfWin = new BrowserWindow({ width: 800, height: 600, show: false, webPreferences: { offscreen: true } })

    await pdfWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(htmlContent)}`)

    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      title: '导出 PDF',
      defaultPath: `${title}.pdf`,
      filters: [{ name: 'PDF', extensions: ['pdf'] }] as Electron.FileFilter[]
    })
    if (canceled || !filePath) {
      pdfWin.destroy()
      return { success: false, reason: 'cancelled' }
    }

    const pdfData = await pdfWin.webContents.printToPDF({
      pageSize: 'A4',
      printBackground: true,
      margins: { marginType: 'default' }
    })

    await writeFile(filePath, pdfData)
    pdfWin.destroy()
    return { success: true }
  })
}
