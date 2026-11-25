import { app, shell, BrowserWindow, ipcMain, protocol, nativeTheme, session } from 'electron'
import { join, resolve, relative, extname } from 'path'
import { existsSync, readFileSync, writeFileSync, mkdirSync, createReadStream, statSync } from 'fs'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { registerFilesystemIPC } from './ipc/filesystem'
import { registerSearchIPC } from './ipc/search'
import { registerSettingsIPC } from './ipc/settings'
import { registerLockIPC } from './ipc/lock'
import { registerHistoryIPC } from './ipc/history'
import { registerTemplatesIPC } from './ipc/templates'
import { registerStatsIPC } from './ipc/stats'
import { registerMaterialsIPC } from './ipc/materials'
import { registerExportIPC } from './ipc/export'
import { registerBacklinksIPC } from './ipc/backlinks'
import { registerQuoteIPC } from './ipc/quote'
import { registerDailyIPC } from './ipc/daily'
import { registerWebIPC } from './ipc/web'
import { registerSessionIPC } from './ipc/session'
import { registerEpubIPC } from './ipc/epub'

import { getVaultPath, getDataDir } from './ipc/settings'

let mainWindow: BrowserWindow | null = null

function getWindowStatePath(): string {
  return join(getDataDir(), 'window-state.json')
}

interface WindowState {
  x?: number
  y?: number
  width: number
  height: number
  isMaximized: boolean
}

function loadWindowState(): WindowState {
  try {
    const data = JSON.parse(readFileSync(getWindowStatePath(), 'utf-8'))
    return { width: 1200, height: 800, isMaximized: false, ...data }
  } catch {
    return { width: 1200, height: 800, isMaximized: false }
  }
}

function saveWindowState(state: WindowState): void {
  try {
    writeFileSync(getWindowStatePath(), JSON.stringify(state), 'utf-8')
  } catch { /* ignore */ }
}

function createWindow(): void {
  const saved = loadWindowState()

  mainWindow = new BrowserWindow({
    width: saved.width,
    height: saved.height,
    minWidth: 800,
    minHeight: 600,
    x: saved.x,
    y: saved.y,
    show: false,
    frame: false,
    backgroundColor: '#f5f7fa',
    icon: join(__dirname, '../../resources/icon.png'),
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 16, y: 16 },
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  if (saved.isMaximized) {
    mainWindow.maximize()
  }

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show()
  })

  let saveTimer: ReturnType<typeof setTimeout> | null = null
  function scheduleSave() {
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
      if (!mainWindow || mainWindow.isDestroyed()) return
      const isMaximized = mainWindow.isMaximized()
      const bounds = mainWindow.getBounds()
      saveWindowState({ ...bounds, isMaximized })
    }, 500)
  }

  mainWindow.on('resize', scheduleSave)
  mainWindow.on('move', scheduleSave)
  mainWindow.on('maximize', scheduleSave)
  mainWindow.on('unmaximize', scheduleSave)

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'nota-vault',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true
    }
  }
])

app.whenReady().then(() => {
  protocol.handle('nota-vault', (request) => {
    const vaultPath = getVaultPath()
    const cleanUrl = request.url.split('#')[0].split('?')[0]
    const relativePath = decodeURIComponent(cleanUrl.replace('nota-vault://', ''))
    const fullPath = resolve(vaultPath, relativePath)
    const rel = relative(vaultPath, fullPath)
    if (rel.startsWith('..') || resolve(vaultPath, rel) !== fullPath) {
      return new Response('Forbidden', { status: 403 })
    }
    if (rel.startsWith('data/') || rel === 'data') {
      return new Response('Forbidden', { status: 403 })
    }
    if (!existsSync(fullPath)) {
      return new Response('Not Found', { status: 404 })
    }

    const stat = statSync(fullPath)
    const fileSize = stat.size
    const rangeHeader = request.headers.get('range')

    const mimeMap: Record<string, string> = {
      '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.avi': 'video/x-msvideo',
      '.mkv': 'video/x-matroska', '.webm': 'video/webm',
      '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg',
      '.flac': 'audio/flac', '.aac': 'audio/aac', '.m4a': 'audio/mp4',
      '.pdf': 'application/pdf', '.epub': 'application/epub+zip',
      '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
      '.gif': 'image/gif', '.webp': 'image/webp',
      '.svg': 'image/svg+xml', '.bmp': 'image/bmp', '.ico': 'image/x-icon'
    }
    const ext = extname(fullPath).toLowerCase()
    const contentType = mimeMap[ext] || 'application/octet-stream'

    if (rangeHeader) {
      const match = rangeHeader.match(/bytes=(\d+)-(\d*)/)
      if (match) {
        const start = parseInt(match[1], 10)
        const end = match[2] ? parseInt(match[2], 10) : fileSize - 1
        const chunkSize = end - start + 1
        const stream = createReadStream(fullPath, { start, end })
        return new Response(stream as any, {
          status: 206,
          headers: {
            'Content-Range': `bytes ${start}-${end}/${fileSize}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': chunkSize.toString(),
            'Content-Type': contentType
          }
        })
      }
    }

    const stream = createReadStream(fullPath)
    return new Response(stream as any, {
      status: 200,
      headers: {
        'Accept-Ranges': 'bytes',
        'Content-Length': fileSize.toString(),
        'Content-Type': contentType
      }
    })
  })

  electronApp.setAppUserModelId('com.nota.app')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  registerFilesystemIPC()
  registerSearchIPC()
  registerSettingsIPC()
  registerLockIPC()
  registerHistoryIPC()
  registerTemplatesIPC()
  registerStatsIPC()
  registerMaterialsIPC()
  registerExportIPC()
  registerBacklinksIPC()
  registerQuoteIPC()
  registerDailyIPC()
	registerWebIPC()
	registerSessionIPC()
	registerEpubIPC()

  ipcMain.handle('shell:open-in-finder', async (_e, filePath: string) => {
    const vaultPath = getVaultPath()
    const fullPath = join(vaultPath, filePath)
    await shell.showItemInFolder(fullPath)
    return true
  })

  ipcMain.handle('shell:open-external', async (_e, url: string) => {
    await shell.openExternal(url)
    return true
  })

  ipcMain.handle('shell:open-in-window', async (_e, url: string) => {
    const isDark = nativeTheme.shouldUseDarkColors
    const bgColor = isDark ? '#1c1c1e' : '#ffffff'
    const spinnerColor = isDark ? '#4f6ef7' : '#4f6ef7'

    const loadingHtml = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{
  display:flex;flex-direction:column;align-items:center;justify-content:center;
  height:100vh;background:${bgColor};font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
  gap:24px;user-select:none
}
.spinner{
  width:36px;height:36px;border:3px solid ${isDark ? '#3a3a3c' : '#e5e5ea'};
  border-top-color:${spinnerColor};border-radius:50%;
  animation:spin .8s linear infinite
}
@keyframes spin{to{transform:rotate(360deg)}}
.url-text{font-size:13px;color:${isDark ? '#8e8e93' : '#8e8e93'};max-width:80%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
</style>
</head>
<body>
<div class="spinner"></div>
<div class="url-text">${url}</div>
</body>
</html>`

    const win = new BrowserWindow({
      width: 900,
      height: 700,
      minWidth: 600,
      minHeight: 400,
      show: false,
      autoHideMenuBar: true,
      title: url,
      backgroundColor: bgColor,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false
      }
    })

    const loadingPage = 'data:text/html;charset=utf-8,' + encodeURIComponent(loadingHtml)
    await win.loadURL(loadingPage)
    win.show()

    win.loadURL(url).catch(() => {
      const errorHtml = `<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><style>body{display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;background:${bgColor};font-family:-apple-system,sans-serif;gap:16px;color:${isDark ? '#ff453a' : '#ff3b30'};text-align:center;padding:20px}</style></head><body><div style="font-size:48px">⚠️</div><div style="font-size:16px;color:${isDark ? '#8e8e93' : '#8e8e93'}">页面加载失败</div><div style="font-size:13px;color:${isDark ? '#636366' : '#c7c7cc'};word-break:break-all">${url}</div></body></html>`
      win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(errorHtml))
    })

    win.webContents.on('did-finish-load', () => {
      win.setTitle(win.webContents.getTitle() || url)
    })

    return true
  })

  ipcMain.handle('shell:clear-browser-data', async () => {
    await session.defaultSession.clearStorageData({
      storages: ['cookies', 'localstorage', 'indexdb', 'websql', 'cachestorage']
    })
    return true
  })

  createWindow()

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
