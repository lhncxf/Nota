import { ipcMain, dialog, BrowserWindow, app } from 'electron'
import { readFile, writeFile, mkdir } from 'fs/promises'
import { existsSync, readFileSync, mkdirSync } from 'fs'
import { join, dirname } from 'path'
import { getICloudPath, ensureVaultDir } from '../utils/icloud'

interface AppSettings {
  theme: 'light' | 'dark' | 'auto'
  themePreset: 'pine' | 'steel'
  fontSize: number
  fontFamily: string
  codeFontFamily: string
  editorLayout: 'horizontal' | 'horizontal-reverse' | 'vertical' | 'vertical-reverse'
  editorMode: 'source' | 'live'
  focusHidePreview: boolean
  materialsApiKeys: {
    unsplash: string
    pexels: string
    pixabay: string
  }
  favorites: string[]
}

const defaultSettings: AppSettings = {
  theme: 'light',
  themePreset: 'pine',
  fontSize: 14,
  fontFamily: '"MiSans", "PingFang SC", sans-serif',
  codeFontFamily: '"JetBrains Mono", monospace',
  editorLayout: 'horizontal',
  editorMode: 'live',
  focusHidePreview: true,
  materialsApiKeys: {
    unsplash: '',
    pexels: '',
    pixabay: ''
  },
  favorites: []
}

function getVaultConfigPath(): string {
  const dir = join(app.getPath('userData'), 'data')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return join(dir, 'vault-config.json')
}

function readVaultConfigSync(): string | null {
  const configPath = getVaultConfigPath()
  if (!existsSync(configPath)) return null
  try {
    const data = JSON.parse(readFileSync(configPath, 'utf-8'))
    return data.vaultPath || null
  } catch {
    return null
  }
}

async function writeVaultConfig(vaultPath: string | null): Promise<void> {
  const configPath = getVaultConfigPath()
  await writeFile(configPath, JSON.stringify({ vaultPath }, null, 2), 'utf-8')
}

export function getDataDir(): string {
  const dir = join(getVaultPath(), 'data')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  return dir
}

function getSettingsPath(): string {
  return join(getDataDir(), 'settings.json')
}

export async function readSettings(): Promise<AppSettings> {
  const settingsPath = getSettingsPath()
  if (!existsSync(settingsPath)) return { ...defaultSettings }
  try {
    const content = await readFile(settingsPath, 'utf-8')
    return { ...defaultSettings, ...JSON.parse(content) }
  } catch {
    return { ...defaultSettings }
  }
}

async function writeSettings(settings: AppSettings): Promise<void> {
  const settingsPath = getSettingsPath()
  const dir = dirname(settingsPath)
  if (!existsSync(dir)) {
    await mkdir(dir, { recursive: true })
  }
  await writeFile(settingsPath, JSON.stringify(settings, null, 2), 'utf-8')
}

export function getVaultPath(): string {
  const path = readVaultConfigSync() || getICloudPath()
  if (!existsSync(path)) {
    mkdirSync(path, { recursive: true })
    const assetsPath = join(path, 'assets')
    if (!existsSync(assetsPath)) mkdirSync(assetsPath, { recursive: true })
  }
  return path
}

export function registerSettingsIPC(): void {
  ipcMain.handle('settings:get', async () => {
    const settings = await readSettings()
    return { ...settings, vaultPath: readVaultConfigSync() }
  })

  ipcMain.handle('settings:set', async (_, settings: Partial<AppSettings & { vaultPath: string | null }>) => {
    const { vaultPath, ...rest } = settings
    if (vaultPath !== undefined) {
      await writeVaultConfig(vaultPath)
    }
    const current = await readSettings()
    const updated = { ...current, ...rest }
    await writeSettings(updated)
    return { ...updated, vaultPath: vaultPath !== undefined ? vaultPath : readVaultConfigSync() }
  })

  ipcMain.handle('vault:choose', async () => {
    const win = BrowserWindow.getFocusedWindow()
    if (!win) return null
    const result = await dialog.showOpenDialog(win, {
      title: '选择笔记存储位置',
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || result.filePaths.length === 0) return null
    const chosen = result.filePaths[0]
    const vaultPath = join(chosen, 'Nota')
    await ensureVaultDir(vaultPath)
    await writeVaultConfig(vaultPath)
    return vaultPath
  })

  ipcMain.handle('vault:reset-default', async () => {
    await writeVaultConfig(null)
    const vaultPath = getICloudPath()
    await ensureVaultDir(vaultPath)
    return vaultPath
  })
}
