import { FileNode, NoteData, SearchResult, TagGroup, AppSettings, HistoryEntry, HistoryFileSummary, TemplateInfo, VaultStats, MaterialSearchResult } from './index'
import type { BacklinkItem } from '../main/ipc/backlinks'
import type { EpubReadingState } from '../main/ipc/epub'
import type { CountdownEvent, CountdownEventInput } from '../main/ipc/countdown'
export interface NotaAPI {
  fs: {
    readTree(): Promise<FileNode[]>
    readNote(path: string): Promise<NoteData | null>
    writeNote(path: string, body: string, frontmatter?: Record<string, unknown>): Promise<boolean>
    createNote(path: string): Promise<string>
    createFolder(path: string): Promise<string>
    delete(path: string): Promise<boolean>
    rename(oldPath: string, newPath: string): Promise<string>
    copy(srcPath: string, destDir: string): Promise<string>
    move(srcPath: string, destDir: string): Promise<string>
    saveImage(imageData: string, fileName: string): Promise<string>
    chooseImage(): Promise<string | null>
    getVaultPath(): Promise<string>
    readImage(path: string): Promise<string | null>
    listAssets(): Promise<{ path: string; name: string; size: number; type: string }[]>
    deleteAsset(assetPath: string): Promise<boolean>
    chooseAttachment(): Promise<string[]>
    readAssetText(path: string): Promise<string | null>
    readAssetBuffer(path: string): Promise<ArrayBuffer | null>
    stat(path: string): Promise<{ size: number; modifiedAt: number; createdAt: number } | null>
  }
  search: {
    fulltext(query: string): Promise<SearchResult[]>
    tags(): Promise<TagGroup[]>
  }
  settings: {
    get(): Promise<AppSettings>
    set(settings: Partial<AppSettings>): Promise<AppSettings>
  }
  vault: {
    choose(): Promise<string | null>
    resetDefault(): Promise<string>
  }
  shell: {
    openInFinder(path: string): Promise<boolean>
    openExternal(url: string): Promise<boolean>
    openInWindow(url: string): Promise<boolean>
    clearBrowserData(): Promise<boolean>
  }
  lock: {
    getAll(): Promise<string[]>
    hasPassword(): Promise<boolean>
    setPassword(password: string): Promise<boolean>
    verifyPassword(password: string): Promise<boolean>
    lock(path: string): Promise<{ locks: string[]; locked: boolean }>
    unlock(path: string): Promise<{ locks: string[]; locked: boolean }>
    isLocked(path: string): Promise<boolean>
    reset(): Promise<boolean>
    replaceAll(paths: string[]): Promise<boolean>
  }
  history: {
    list(path: string): Promise<HistoryEntry[]>
    listAll(): Promise<HistoryFileSummary[]>
    read(path: string, id: string): Promise<string | null>
    clear(path: string): Promise<boolean>
    clearAll(): Promise<boolean>
  }
  templates: {
    list(): Promise<TemplateInfo[]>
    read(path: string): Promise<string | null>
    create(name: string): Promise<string>
    delete(path: string): Promise<boolean>
  }
  stats: {
    get(): Promise<VaultStats>
  }
  trash: {
    list(): Promise<{ name: string; originalPath: string; deletedAt: number; isFolder: boolean }[]>
    restore(name: string): Promise<boolean>
    delete(name: string): Promise<boolean>
    clear(): Promise<boolean>
  }
  material: {
    search(source: 'unsplash' | 'pexels' | 'pixabay', mediaType: 'photo' | 'video', query: string, page: number, perPage: number): Promise<MaterialSearchResult>
    download(source: 'unsplash' | 'pexels' | 'pixabay', type: 'photo' | 'video', downloadUrl: string, id: string): Promise<string | null>
    onProgress(callback: (pct: number) => void): () => void
  }
  backlinks: {
    scan(notePath: string): Promise<BacklinkItem[]>
  }
  quote: {
    say(): Promise<{ hitokoto: string; from: string; from_who: string } | null>
    poem(): Promise<{ content: string; origin: string; author: string; category: string } | null>
  }
  onthisday: {
    events(): Promise<{ title: string; year: string; description: string; link: string; eventType: string }[] | null>
  }
  countdown: {
    list(): Promise<CountdownEvent[]>
    save(event: CountdownEventInput): Promise<CountdownEvent[]>
    delete(id: string): Promise<CountdownEvent[]>
  }
  daily: {
    open(date?: string): Promise<{ path: string; created: boolean }>
    listMonth(year: number, month: number): Promise<string[]>
    clear(): Promise<boolean>
  }
  web: {
    fetchTitle(url: string): Promise<string | null>
  }
  session: {
    save(data: { tabs: { id: string; path: string; name: string }[]; activeTabId: string | null }): Promise<boolean>
    load(): Promise<{ tabs: { id: string; path: string; name: string }[]; activeTabId: string | null } | null>
    clear(): Promise<boolean>
  }
  epub: {
    loadState(path: string): Promise<EpubReadingState | null>
    saveState(path: string, state: EpubReadingState): Promise<boolean>
  }
  /** 原生菜单动作（main → renderer），返回取消订阅函数 */
  onMenuAction(callback: (action: string) => void): () => void
}

declare global {
  interface Window {
    api: NotaAPI
  }
}
