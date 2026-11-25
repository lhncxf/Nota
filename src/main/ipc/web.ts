import { ipcMain } from 'electron'

export function registerWebIPC(): void {
  ipcMain.handle('web:fetch-title', async (_e, url: string): Promise<string | null> => {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 8000)

    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Nota/1.0)' }
      })
      if (!res.ok) return null
      const html = await res.text()
      const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
      if (!match) return null
      const title = match[1]
        .replace(/<[^>]+>/g, '')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#x27;/g, "'")
        .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
        .trim()
      if (!title) return null
      return title.length > 200 ? title.slice(0, 200) : title
    } catch {
      return null
    } finally {
      clearTimeout(timeout)
    }
  })
}
