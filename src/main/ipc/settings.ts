import { ipcMain, dialog, BrowserWindow, app } from 'electron'
import { readFile, writeFile, mkdir } from 'fs/promises'
import { existsSync, readFileSync, mkdirSync } from 'fs'
import { join, dirname } from 'path'
import { getICloudPath, ensureVaultDir } from '../utils/icloud'

/** 主题预设（配色方案），需与渲染端 types/ThemePreset 及 themes/ 下的 CSS 文件保持一致 */
type ThemePreset = 'pine' | 'steel' | 'celadon' | 'ember' | 'iris' | 'sakura' | 'graphite'

interface AppSettings {
  theme: 'light' | 'dark' | 'auto'
  themePreset: ThemePreset
  fontSize: number
  fontFamily: string
  codeFontFamily: string
  editorMode: 'source' | 'live'
  readingMode: boolean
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
  fontFamily: "'LXGW WenKai', '霞鹜文楷', 'Noto Serif CJK SC', 'PingFang SC', serif",
  codeFontFamily: '"JetBrains Mono", "JetBrainsMono NF", "Fira Code", monospace',
  editorMode: 'live',
  readingMode: false,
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

// 旧版默认字体（MiSans 未随应用打包，且会盖掉内置的霞鹜文楷）→ 迁移为新默认值
const LEGACY_DEFAULT_FONTS: Record<string, string> = {
  '"MiSans", "PingFang SC", sans-serif': defaultSettings.fontFamily,
  '"JetBrains Mono", monospace': defaultSettings.codeFontFamily
}

function migrateLegacyFonts(settings: AppSettings): AppSettings {
  return {
    ...settings,
    fontFamily: LEGACY_DEFAULT_FONTS[settings.fontFamily] ?? settings.fontFamily,
    codeFontFamily: LEGACY_DEFAULT_FONTS[settings.codeFontFamily] ?? settings.codeFontFamily
  }
}

export async function readSettings(): Promise<AppSettings> {
  const settingsPath = getSettingsPath()
  if (!existsSync(settingsPath)) return { ...defaultSettings }
  try {
    const content = await readFile(settingsPath, 'utf-8')
    return migrateLegacyFonts({ ...defaultSettings, ...JSON.parse(content) })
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
