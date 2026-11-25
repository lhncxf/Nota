import { ipcMain } from 'electron'
import { readFileSync, writeFileSync, existsSync } from 'fs'
import { join } from 'path'
import { getDataDir, getVaultPath } from './settings'
import { statSync } from 'fs'

export interface SessionTab {
  id: string
  path: string
  name: string
}

export interface SessionData {
  tabs: SessionTab[]
  activeTabId: string | null
}

function getSessionPath(): string {
  return join(getDataDir(), 'tabs-session.json')
}

export function registerSessionIPC(): void {
  ipcMain.handle('session:save', async (_, data: SessionData) => {
    try {
      writeFileSync(getSessionPath(), JSON.stringify(data), 'utf-8')
      return true
    } catch {
      return false
    }
  })

  ipcMain.handle('session:load', async (): Promise<SessionData | null> => {
    try {
      const sessionPath = getSessionPath()
      if (!existsSync(sessionPath)) return null

      const raw = readFileSync(sessionPath, 'utf-8')
      const data: SessionData = JSON.parse(raw)
      if (!data.tabs || !Array.isArray(data.tabs)) return null

      const vaultPath = getVaultPath()
      const validTabs: SessionTab[] = []

      for (const tab of data.tabs) {
        if (!tab.path || !tab.id) continue
        const fullPath = join(vaultPath, tab.path)
        try {
          if (existsSync(fullPath) && statSync(fullPath).isFile()) {
            validTabs.push(tab)
          }
        } catch {
          // skip tabs whose files no longer exist
        }
      }

      if (validTabs.length === 0) return null

      const activeStillValid = data.activeTabId && validTabs.some(t => t.id === data.activeTabId)
      return {
        tabs: validTabs,
        activeTabId: activeStillValid ? data.activeTabId : validTabs[0].id
      }
    } catch {
      return null
    }
  })

  ipcMain.handle('session:clear', async () => {
    try {
      const sessionPath = getSessionPath()
      if (existsSync(sessionPath)) {
        writeFileSync(sessionPath, '{}', 'utf-8')
      }
      return true
    } catch {
      return false
    }
  })
}
