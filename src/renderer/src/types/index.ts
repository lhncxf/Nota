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
  path: string
  name: string
  isDirty: boolean
  type?: 'note'
}

export interface SearchResult {
  path: string
  name: string
  matches: { line: number; text: string; column: number; isCode: boolean }[]
}

export type ThemeMode = 'light' | 'dark' | 'auto'

/** 主题预设（配色方案），对应 assets/styles/themes/ 下的 CSS 文件 */
export type ThemePreset = 'pine' | 'steel'

export interface AppSettings {
  theme: ThemeMode
  themePreset: ThemePreset
  fontSize: number
  fontFamily: string
  codeFontFamily: string
  vaultPath: string | null
  editorLayout: 'horizontal' | 'horizontal-reverse' | 'vertical' | 'vertical-reverse'
  /** 编辑器模式：source = 纯源码，live = 实时预览（Obsidian 式） */
  editorMode: 'source' | 'live'
  focusHidePreview: boolean
  favorites: string[]
  materialsApiKeys: {
    unsplash: string
    pexels: string
    pixabay: string
  }
}
