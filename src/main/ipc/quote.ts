import { ipcMain } from 'electron'

interface HitokotoResult {
  hitokoto: string
  from: string
  from_who: string
}

interface GushiciResult {
  content: string
  origin: string
  author: string
  category: string
}

export function registerQuoteIPC(): void {
  ipcMain.handle('quote:say', async (): Promise<HitokotoResult | null> => {
    try {
      const res = await fetch('https://v1.hitokoto.cn')
      if (!res.ok) return null
      const data = await res.json()
      return {
        hitokoto: data.hitokoto || '',
        from: data.from || '',
        from_who: data.from_who || ''
      }
    } catch {
      return null
    }
  })

  ipcMain.handle('quote:poem', async (): Promise<GushiciResult | null> => {
    try {
      const res = await fetch('https://v1.jinrishici.com/all.json')
      if (!res.ok) return null
      const data = await res.json()
      return {
        content: data.content || '',
        origin: data.origin || '',
        author: data.author || '',
        category: data.category || ''
      }
    } catch {
      return null
    }
  })
}
