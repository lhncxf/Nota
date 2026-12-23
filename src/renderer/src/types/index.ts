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

export interface Tab {
  id: string
  /** note = vault 相对路径；web = 页面 URL（实时跟随页面导航） */
  path: string
  name: string
  isDirty: boolean
  type?: 'note' | 'web'
}

export interface SearchResult {
  path: string
  name: string
  matches: { line: number; text: string; column: number; isCode: boolean }[]
}

export type ThemeMode = 'light' | 'dark' | 'auto'

/** 主题预设（配色方案），对应 assets/styles/themes/ 下的 CSS 文件 */
export type ThemePreset = 'pine' | 'steel' | 'celadon' | 'ember' | 'iris' | 'sakura' | 'graphite'

export interface AppSettings {
  theme: ThemeMode
  themePreset: ThemePreset
  fontSize: number
  fontFamily: string
  codeFontFamily: string
  vaultPath: string | null
  /** 编辑器模式：source = 纯源码，live = 实时预览（Obsidian 式） */
  editorMode: 'source' | 'live'
  /** 全局阅读模式：true = 整页只读渲染笔记，false = 编辑模式 */
  readingMode: boolean
  focusHidePreview: boolean
  favorites: string[]
  materialsApiKeys: {
    unsplash: string
    pexels: string
    pixabay: string
  }
}

/** 倒数日事件（与 main/ipc/countdown.ts 的 CountdownEvent 保持一致） */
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

/** 保存入参：无 id 视为新建（与 main/ipc/countdown.ts 的 CountdownEventInput 保持一致） */
export type CountdownEventInput = Omit<CountdownEvent, 'id' | 'createdAt'> & { id?: string; createdAt?: number }
