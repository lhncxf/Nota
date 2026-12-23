import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import type { AppSettings, ThemeMode, ThemePreset } from '@/types'
import { showToast } from '@/utils/toast'

const THEME_PRESETS: ThemePreset[] = ['pine', 'steel', 'celadon', 'ember', 'iris', 'sakura', 'graphite']

function normalizePreset(value: unknown): ThemePreset {
  return THEME_PRESETS.includes(value as ThemePreset) ? (value as ThemePreset) : 'pine'
}

function normalizeEditorMode(value: unknown): 'source' | 'live' {
  return value === 'source' ? 'source' : 'live'
}

function normalizeReadingMode(value: unknown): boolean {
  return value === true
}

export const useSettingsStore = defineStore('settings', () => {
  const theme = ref<ThemeMode>('auto')
  const themePreset = ref<ThemePreset>('pine')
  const fontSize = ref(14)
  const fontFamily = ref("'LXGW WenKai', '霞鹜文楷', 'Noto Serif CJK SC', 'PingFang SC', serif")
  const codeFontFamily = ref('"JetBrains Mono", "JetBrainsMono NF", "Fira Code", monospace')
  const vaultPath = ref<string | null>(null)
  // 固定为左右结构，不可改变
  // 编辑器模式：live = 实时预览（默认），source = 纯源码
  const editorMode = ref<'source' | 'live'>('live')
  // 全局阅读模式：整页只读渲染，所有标签页共用，持久化到 settings.json
  const readingMode = ref(false)
  const focusHidePreview = ref(true)
  const favorites = ref<string[]>([])
  const materialsApiKeys = ref({ unsplash: '', pexels: '', pixabay: '' })
  const loaded = ref(false)

  let systemThemeListener: ((e: MediaQueryListEvent) => void) | null = null

  function resolvedTheme(): 'light' | 'dark' {
    if (theme.value === 'auto') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    }
    return theme.value
  }

  /** 字体栈尾部补 "Apple Color Emoji"（已有则原样返回） */
  function withEmojiFallback(stack: string): string {
    return /apple\s+color\s+emoji/i.test(stack) ? stack : `${stack}, "Apple Color Emoji"`
  }

  function initSystemTheme() {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    if (systemThemeListener) {
      media.removeEventListener('change', systemThemeListener)
      systemThemeListener = null
    }
    if (theme.value === 'auto') {
      systemThemeListener = () => { applyTheme() }
      media.addEventListener('change', systemThemeListener)
    }
  }

  function applyTheme() {
    const el = document.documentElement
    const mode = resolvedTheme()

    // 主题 = 预设（配色）× 明暗（light/dark），两个属性正交；
    // CSS 变量由 main.css + themes/*.css 处理
    el.setAttribute('data-theme-mode', mode)
    el.setAttribute('data-theme-preset', themePreset.value)

    // 用户可自定义的字体和大小仍通过 JS 设置；
    // 栈尾强制补 emoji 回退字体，自定义字体下 emoji（含 :短代码: 渲染）仍能彩色显示
    el.style.setProperty('--font-body', withEmojiFallback(fontFamily.value))
    el.style.setProperty('--font-code', withEmojiFallback(codeFontFamily.value))
    el.style.setProperty('--editor-font-size', `${fontSize.value}px`)
    el.style.setProperty('--editor-font-family', withEmojiFallback(fontFamily.value))
  }

  async function load() {
    try {
      const settings = await window.api.settings.get()
      fontSize.value = settings.fontSize || 14
      fontFamily.value = settings.fontFamily || "'LXGW WenKai', '霞鹜文楷', 'Noto Serif CJK SC', 'PingFang SC', serif"
      codeFontFamily.value = settings.codeFontFamily || '"JetBrains Mono", "JetBrainsMono NF", "Fira Code", monospace'
      vaultPath.value = settings.vaultPath
      editorMode.value = normalizeEditorMode(settings.editorMode)
      readingMode.value = normalizeReadingMode(settings.readingMode)
      focusHidePreview.value = settings.focusHidePreview ?? true
      favorites.value = settings.favorites || []
      if (settings.materialsApiKeys) {
        materialsApiKeys.value = settings.materialsApiKeys
      }
      theme.value = settings.theme || 'auto'
      themePreset.value = normalizePreset(settings.themePreset)
      loaded.value = true
      initSystemTheme()
      applyTheme()
    } catch {
      showToast('加载设置失败', 'error')
    }
  }

  async function save(partial: Partial<AppSettings>) {
    try {
      const updated = await window.api.settings.set(partial)
      fontSize.value = updated.fontSize || 14
      fontFamily.value = updated.fontFamily || "'LXGW WenKai', '霞鹜文楷', 'Noto Serif CJK SC', 'PingFang SC', serif"
      codeFontFamily.value = updated.codeFontFamily || '"JetBrains Mono", "JetBrainsMono NF", "Fira Code", monospace'
      vaultPath.value = updated.vaultPath
      editorMode.value = normalizeEditorMode(updated.editorMode)
      readingMode.value = normalizeReadingMode(updated.readingMode)
      focusHidePreview.value = updated.focusHidePreview ?? true
      favorites.value = updated.favorites || []
      materialsApiKeys.value = updated.materialsApiKeys
      theme.value = updated.theme || 'auto'
      themePreset.value = normalizePreset(updated.themePreset)
      applyTheme()
    } catch {
      showToast('保存设置失败', 'error')
    }
  }

  async function chooseVault(): Promise<string | null> {
    try {
      const path = await window.api.vault.choose()
      if (path) {
        vaultPath.value = path
      }
      return path
    } catch {
      showToast('更改存储位置失败', 'error')
      return null
    }
  }

  async function resetVault(): Promise<string> {
    try {
      const path = await window.api.vault.resetDefault()
      vaultPath.value = null
      return path
    } catch {
      showToast('恢复默认位置失败', 'error')
      return ''
    }
  }

  watch([theme, themePreset], () => {
    initSystemTheme()
    applyTheme()
  })

  function activeEditorTheme(): string {
    return resolvedTheme()
  }

  return {
    theme,
    themePreset,
    fontSize,
    fontFamily,
    codeFontFamily,
    vaultPath,
    editorMode,
    readingMode,
    focusHidePreview,
    favorites,
    materialsApiKeys,
    loaded,
    load,
    save,
    chooseVault,
    resetVault,
    applyTheme,
    resolvedTheme,
    activeEditorTheme,
    toggleReadingMode() {
      readingMode.value = !readingMode.value
      save({ readingMode: readingMode.value })
    },
    toggleFavorite(path: string) {
      const idx = favorites.value.indexOf(path)
      if (idx >= 0) {
        favorites.value.splice(idx, 1)
      } else {
        favorites.value.push(path)
      }
      save({ favorites: [...favorites.value] } as Partial<AppSettings>)
    },
    isFavorite(path: string): boolean {
      return favorites.value.includes(path)
    },
    updateFavoritesPath(oldPrefix: string, newPrefix: string) {
      favorites.value = favorites.value.map(p =>
        p.startsWith(oldPrefix) ? p.replace(oldPrefix, newPrefix) : p
      )
    }
  }
})
