import { ipcMain } from 'electron'
import { fetchJson } from '../utils/fetch-json'

/** 瘦身后的历史事件（给渲染层） */
export interface HistoryEvent {
  title: string
  year: string
  description: string
  link: string
  eventType: string
}

interface SixtySecondsItem {
  title: string
  year: string
  description: string
  event_type: string
  link: string
}

interface SixtySecondsResponse {
  code: number
  data: { items: SixtySecondsItem[] } | null
}

const ONTHISDAY_TIMEOUT_MS = 8000

/** 同一天的结果进程内缓存，避免每次回欢迎页都重新拉取 */
const cache = new Map<string, HistoryEvent[]>()

export function registerOnThisDayIPC(): void {
  ipcMain.handle('onthisday:events', async (): Promise<HistoryEvent[] | null> => {
    const now = new Date()
    const key = `${now.getMonth() + 1}-${now.getDate()}`
    const cached = cache.get(key)
    if (cached) return cached

    const data = await fetchJson<SixtySecondsResponse>('https://60s.viki.moe/v2/today_in_history', ONTHISDAY_TIMEOUT_MS)
    const items = data?.data?.items
    if (!Array.isArray(items) || items.length === 0) return null

    const events: HistoryEvent[] = items
      .filter(item => item.title && item.year)
      .map(item => ({
        title: item.title,
        year: item.year,
        description: item.description || '',
        link: item.link || '',
        eventType: item.event_type || 'event'
      }))
    if (events.length === 0) return null

    cache.clear()
    cache.set(key, events)
    return events
  })
}
