import { ipcMain } from 'electron'
import { randomUUID } from 'crypto'
import { readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import { getDataDir } from './settings'

/** 倒数日事件（渲染端 types/index.ts 的 CountdownEvent 与此保持一致） */
export interface CountdownEvent {
  id: string
  /** 事件名称 */
  title: string
  /** 目标日 YYYY-MM-DD */
  date: string
  /** 每年重复（生日/纪念日），天数自动折算到最近一个周年日 */
  repeat: 'none' | 'yearly'
  /** 色卡序号 0~5，对应 main.css 的 --cd-color-N */
  color: number
  /** 可选 emoji 标识 */
  emoji: string
  /** 置顶 */
  pinned: boolean
  createdAt: number
}

/** 保存入参：无 id 视为新建（与渲染端 CountdownEventInput 保持一致） */
export type CountdownEventInput = Omit<CountdownEvent, 'id' | 'createdAt'> & { id?: string; createdAt?: number }

const MAX_TITLE = 60

function getCountdownPath(): string {
  return join(getDataDir(), 'countdown.json')
}

/** 读列表：文件不存在或损坏时按空列表处理 */
async function readEvents(): Promise<CountdownEvent[]> {
  try {
    const raw = await readFile(getCountdownPath(), 'utf-8')
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (e): e is CountdownEvent =>
        !!e &&
        typeof e === 'object' &&
        typeof (e as CountdownEvent).id === 'string' &&
        typeof (e as CountdownEvent).title === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test((e as CountdownEvent).date || '')
    )
  } catch {
    return []
  }
}

async function writeEvents(events: CountdownEvent[]): Promise<void> {
  await writeFile(getCountdownPath(), JSON.stringify(events, null, 2), 'utf-8')
}

export function registerCountdownIPC(): void {
  ipcMain.handle('countdown:list', async (): Promise<CountdownEvent[]> => readEvents())

  ipcMain.handle('countdown:save', async (_, input: CountdownEventInput): Promise<CountdownEvent[]> => {
    const events = await readEvents()
    const existed = input.id ? events.find(e => e.id === input.id) : undefined
    const normalized: CountdownEvent = {
      id: input.id || randomUUID(),
      title: String(input.title ?? '').trim().slice(0, MAX_TITLE),
      date: input.date,
      repeat: input.repeat === 'yearly' ? 'yearly' : 'none',
      color: Math.min(Math.max(Math.floor(input.color) || 0, 0), 5),
      emoji: String(input.emoji ?? '').trim().slice(0, 8),
      pinned: Boolean(input.pinned),
      createdAt: existed?.createdAt ?? Date.now()
    }
    const index = events.findIndex(e => e.id === normalized.id)
    if (index >= 0) events[index] = normalized
    else events.push(normalized)
    await writeEvents(events)
    return events
  })

  ipcMain.handle('countdown:delete', async (_, id: string): Promise<CountdownEvent[]> => {
    const events = (await readEvents()).filter(e => e.id !== id)
    await writeEvents(events)
    return events
  })
}
