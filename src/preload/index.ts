import { contextBridge, ipcRenderer } from 'electron'
import type { BacklinkItem } from '../main/ipc/backlinks'
import type { EpubReadingState } from '../main/ipc/epub'
import type { CountdownEvent, CountdownEventInput } from '../main/ipc/countdown'

export interface FileNode {
  name: string
  path: string
  type: 'file' | 'folder'
  children?: FileNode[]
  modifiedAt?: number
  createdAt?: number
}

export interface NoteData {
  frontmatter: Record<string, unknown>
  body: string
  path: string
}

export interface SearchResult {
  path: string
  name: string
  matches: { line: number; text: string; column: number; isCode: boolean }[]
}

export interface TagGroup {
  tag: string
  count: number
  notes: { path: string; name: string }[]
}

export interface HistoryEntry {
  id: string
  timestamp: number
}

export interface HistoryFileSummary {
  path: string
  versionCount: number
}

export interface TemplateInfo {
  name: string
  path: string
  preview: string
  content: string
}

export interface VaultStats {
  totalNotes: number
  totalWords: number
  totalAssets: number
  totalFolders: number
  weeklyCount: number
  heatmap: { date: string; count: number }[]
  topByWords: { name: string; path: string; words: number }[]
  recentEdited: { name: string; path: string; modifiedAt: number }[]
  randomNote: { name: string; path: string } | null
}

export interface MaterialItem {
  id: string
  source: 'unsplash' | 'pexels' | 'pixabay'
  type: 'photo' | 'video'
  thumbnail: string
  preview: string
  full: string
  downloadUrl: string
  pageUrl: string
  description: string
  author: string
  width: number
  height: number
}

export interface MaterialSearchResult {
  items: MaterialItem[]
  total: number
  page: number
  perPage: number
}

export interface AppSettings {
  theme: 'light' | 'dark' | 'auto'
  themePreset: 'pine' | 'steel' | 'celadon' | 'ember' | 'iris' | 'sakura' | 'graphite'
  fontSize: number
  fontFamily: string
  codeFontFamily: string
  vaultPath: string | null
  editorMode: 'source' | 'live'
  focusHidePreview: boolean
  favorites: string[]
  materialsApiKeys: {
    unsplash: string
    pexels: string
    pixabay: string
  }
}

const api = {
  /** 原生菜单动作（main → renderer），返回取消订阅函数 */
  onMenuAction: (callback: (action: string) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, action: string) => callback(action)
    ipcRenderer.on('menu:action', handler)
    return () => ipcRenderer.removeListener('menu:action', handler)
  },
  fs: {
    readTree: (): Promise<FileNode[]> => ipcRenderer.invoke('fs:read-tree'),
    readNote: (path: string): Promise<NoteData | null> => ipcRenderer.invoke('fs:read-note', path),
    writeNote: (path: string, body: string, frontmatter?: Record<string, unknown>): Promise<boolean> =>
      ipcRenderer.invoke('fs:write-note', path, body, frontmatter),
    createNote: (path: string): Promise<string> => ipcRenderer.invoke('fs:create-note', path),
    createFolder: (path: string): Promise<string> => ipcRenderer.invoke('fs:create-folder', path),
    delete: (path: string): Promise<boolean> => ipcRenderer.invoke('fs:delete', path),
    rename: (oldPath: string, newPath: string): Promise<string> => ipcRenderer.invoke('fs:rename', oldPath, newPath),
    copy: (srcPath: string, destDir: string): Promise<string> => ipcRenderer.invoke('fs:copy', srcPath, destDir),
    move: (srcPath: string, destDir: string): Promise<string> => ipcRenderer.invoke('fs:move', srcPath, destDir),
    saveImage: (imageData: string, fileName: string): Promise<string> =>
      ipcRenderer.invoke('fs:save-image', imageData, fileName),
    chooseImage: (): Promise<string | null> => ipcRenderer.invoke('fs:choose-image'),
    getVaultPath: (): Promise<string> => ipcRenderer.invoke('fs:get-vault-path'),
    readImage: (path: string): Promise<string | null> => ipcRenderer.invoke('fs:read-image', path),
    listAssets: (): Promise<{ path: string; name: string; size: number; type: string }[]> => ipcRenderer.invoke('fs:list-assets'),
    deleteAsset: (assetPath: string): Promise<boolean> => ipcRenderer.invoke('fs:delete-asset', assetPath),
    chooseAttachment: (): Promise<string[]> => ipcRenderer.invoke('fs:choose-attachment'),
    readAssetText: (path: string): Promise<string | null> => ipcRenderer.invoke('fs:read-asset-text', path),
    readAssetBuffer: (path: string): Promise<ArrayBuffer | null> => ipcRenderer.invoke('fs:read-asset-buffer', path),
    stat: (path: string): Promise<{ size: number; modifiedAt: number; createdAt: number } | null> => ipcRenderer.invoke('fs:stat', path)
  },
  search: {
    fulltext: (query: string): Promise<SearchResult[]> => ipcRenderer.invoke('search:fulltext', query),
    tags: (): Promise<TagGroup[]> => ipcRenderer.invoke('search:tags')
  },
  settings: {
    get: (): Promise<AppSettings> => ipcRenderer.invoke('settings:get'),
    set: (settings: Partial<AppSettings>): Promise<AppSettings> => ipcRenderer.invoke('settings:set', settings)
  },
  vault: {
    choose: (): Promise<string | null> => ipcRenderer.invoke('vault:choose'),
    resetDefault: (): Promise<string> => ipcRenderer.invoke('vault:reset-default')
  },
  shell: {
    openInFinder: (path: string): Promise<boolean> => ipcRenderer.invoke('shell:open-in-finder', path),
    openExternal: (url: string): Promise<boolean> => ipcRenderer.invoke('shell:open-external', url),
    openInWindow: (url: string): Promise<boolean> => ipcRenderer.invoke('shell:open-in-window', url),
    clearBrowserData: (): Promise<boolean> => ipcRenderer.invoke('shell:clear-browser-data')
  },
  lock: {
    getAll: (): Promise<string[]> => ipcRenderer.invoke('lock:get-all'),
    hasPassword: (): Promise<boolean> => ipcRenderer.invoke('lock:has-password'),
    setPassword: (password: string): Promise<boolean> => ipcRenderer.invoke('lock:set-password', password),
    verifyPassword: (password: string): Promise<boolean> => ipcRenderer.invoke('lock:verify-password', password),
    lock: (path: string): Promise<{ locks: string[]; locked: boolean }> => ipcRenderer.invoke('lock:lock', path),
    unlock: (path: string): Promise<{ locks: string[]; locked: boolean }> => ipcRenderer.invoke('lock:unlock', path),
    isLocked: (path: string): Promise<boolean> => ipcRenderer.invoke('lock:is-locked', path),
    reset: (): Promise<boolean> => ipcRenderer.invoke('lock:reset'),
    replaceAll: (paths: string[]): Promise<boolean> => ipcRenderer.invoke('lock:replace-all', paths)
  },
    history: {
    list: (path: string): Promise<HistoryEntry[]> => ipcRenderer.invoke('history:list', path),
    listAll: (): Promise<HistoryFileSummary[]> => ipcRenderer.invoke('history:list-all'),
    read: (path: string, id: string): Promise<string | null> => ipcRenderer.invoke('history:read', path, id),
    clear: (path: string): Promise<boolean> => ipcRenderer.invoke('history:clear', path),
    clearAll: (): Promise<boolean> => ipcRenderer.invoke('history:clear-all')
  },
  templates: {
    list: (): Promise<TemplateInfo[]> => ipcRenderer.invoke('templates:list'),
    read: (path: string): Promise<string | null> => ipcRenderer.invoke('templates:read', path),
    create: (name: string): Promise<string> => ipcRenderer.invoke('templates:create', name),
    delete: (path: string): Promise<boolean> => ipcRenderer.invoke('templates:delete', path)
  },
  stats: {
    get: (): Promise<VaultStats> => ipcRenderer.invoke('stats:get')
  },
  trash: {
    list: (): Promise<{ name: string; originalPath: string; deletedAt: number; isFolder: boolean }[]> => ipcRenderer.invoke('trash:list'),
    restore: (name: string): Promise<boolean> => ipcRenderer.invoke('trash:restore', name),
    delete: (name: string): Promise<boolean> => ipcRenderer.invoke('trash:delete', name),
    clear: (): Promise<boolean> => ipcRenderer.invoke('trash:clear')
  },
  material: {
    search: (source: 'unsplash' | 'pexels' | 'pixabay', mediaType: 'photo' | 'video', query: string, page: number, perPage: number): Promise<MaterialSearchResult> =>
      ipcRenderer.invoke('material:search', source, mediaType, query, page, perPage),
    download: (source: 'unsplash' | 'pexels' | 'pixabay', type: 'photo' | 'video', downloadUrl: string, id: string): Promise<string | null> =>
      ipcRenderer.invoke('material:download', source, type, downloadUrl, id),
    onProgress: (callback: (pct: number) => void): (() => void) => {
      const handler = (_event: Electron.IpcRendererEvent, pct: number) => callback(pct)
      ipcRenderer.on('material:download-progress', handler)
      return () => ipcRenderer.removeListener('material:download-progress', handler)
    }
  },
  backlinks: {
    scan: (notePath: string): Promise<BacklinkItem[]> => ipcRenderer.invoke('backlinks:scan', notePath)
  },
  countdown: {
    list: (): Promise<CountdownEvent[]> => ipcRenderer.invoke('countdown:list'),
    save: (event: CountdownEventInput): Promise<CountdownEvent[]> => ipcRenderer.invoke('countdown:save', event),
    delete: (id: string): Promise<CountdownEvent[]> => ipcRenderer.invoke('countdown:delete', id)
  },
  daily: {
    open: (date?: string): Promise<{ path: string; created: boolean }> => ipcRenderer.invoke('daily:open', date),
    listMonth: (year: number, month: number): Promise<string[]> => ipcRenderer.invoke('daily:list-month', year, month),
    clear: (): Promise<boolean> => ipcRenderer.invoke('daily:clear'),
    capture: (content: string): Promise<{ path: string; time: string } | null> => ipcRenderer.invoke('daily:capture', content),
    appendTodo: (content: string): Promise<{ path: string } | null> => ipcRenderer.invoke('daily:append-todo', content),
    toggleTodo: (text: string, done: boolean): Promise<{ path: string } | null> => ipcRenderer.invoke('daily:toggle-todo', text, done)
  },
  web: {
    fetchTitle: (url: string): Promise<string | null> => ipcRenderer.invoke('web:fetch-title', url),
    /** webview 的 target=_blank 被主进程拦截后转发到此（main → renderer），返回取消订阅函数 */
    onOpenInTab: (callback: (url: string) => void): (() => void) => {
      const handler = (_e: unknown, url: string) => callback(url)
      ipcRenderer.on('web:open-in-tab', handler)
      return () => ipcRenderer.removeListener('web:open-in-tab', handler)
    }
  },
  session: {
    save: (data: { tabs: { id: string; path: string; name: string; type?: 'note' | 'web' }[]; activeTabId: string | null }): Promise<boolean> =>
      ipcRenderer.invoke('session:save', data),
    load: (): Promise<{ tabs: { id: string; path: string; name: string; type?: 'note' | 'web' }[]; activeTabId: string | null } | null> =>
      ipcRenderer.invoke('session:load'),
    clear: (): Promise<boolean> => ipcRenderer.invoke('session:clear')
  },
  epub: {
    loadState: (path: string): Promise<EpubReadingState | null> => ipcRenderer.invoke('epub:load-state', path),
    saveState: (path: string, state: EpubReadingState): Promise<boolean> => ipcRenderer.invoke('epub:save-state', path, state)
  }

}

contextBridge.exposeInMainWorld('api', api)
