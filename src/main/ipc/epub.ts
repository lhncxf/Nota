import { ipcMain } from 'electron'
import { readFileSync, writeFileSync, existsSync } from 'fs'
import { join } from 'path'
import { getDataDir } from './settings'

export interface EpubReadingState {
  cfi: string
  percentage: number
  flow: 'paginated' | 'scrolled-doc'
  fontSize: number
  updatedAt: number
}

type EpubStateMap = Record<string, EpubReadingState>

function getStatePath(): string {
  return join(getDataDir(), 'epub-reading-state.json')
}

function readAll(): EpubStateMap {
  try {
    const p = getStatePath()
    if (!existsSync(p)) return {}
    return JSON.parse(readFileSync(p, 'utf-8'))
  } catch {
    return {}
  }
}

function writeAll(map: EpubStateMap): void {
  writeFileSync(getStatePath(), JSON.stringify(map, null, 2), 'utf-8')
}

export function registerEpubIPC(): void {
  ipcMain.handle('epub:load-state', async (_, relativePath: string): Promise<EpubReadingState | null> => {
    const map = readAll()
    return map[relativePath] ?? null
  })

  ipcMain.handle('epub:save-state', async (_, relativePath: string, state: EpubReadingState): Promise<boolean> => {
    try {
      const map = readAll()
      map[relativePath] = { ...state, updatedAt: Date.now() }
      writeAll(map)
      return true
    } catch {
      return false
    }
  })
}
