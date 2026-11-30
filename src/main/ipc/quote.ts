import { ipcMain } from 'electron'
import { fetchJson } from '../utils/fetch-json'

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
    const data = await fetchJson<HitokotoResult>('https://v1.hitokoto.cn')
    if (!data?.hitokoto) return null
    return { hitokoto: data.hitokoto, from: data.from || '', from_who: data.from_who || '' }
  })

  ipcMain.handle('quote:poem', async (): Promise<GushiciResult | null> => {
    const data = await fetchJson<GushiciResult>('https://v1.jinrishici.com/all.json')
    if (!data?.content) return null
    return { content: data.content, origin: data.origin || '', author: data.author || '', category: data.category || '' }
  })
}
