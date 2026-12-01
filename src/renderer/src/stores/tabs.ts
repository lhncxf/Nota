import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { Tab, NoteData } from '@/types'

export const useTabStore = defineStore('tabs', () => {
  const tabs = ref<Tab[]>([])
  const activeTabId = ref<string | null>(null)

  const activeTab = computed(() => tabs.value.find((t) => t.id === activeTabId.value) || null)

  const noteCache = ref<Record<string, NoteData>>({})

  // 滚动位置存储：path -> { editor: 滚动百分比, preview: 滚动百分比 }
  const scrollPositions = ref<Record<string, { editor: number; preview: number }>>({})

  let tabCounter = 0

  function generateId(): string {
    return `tab-${Date.now()}-${tabCounter++}`
  }

  async function openTab(path: string, name?: string) {
    const existing = tabs.value.find((t) => t.path === path)
    if (existing) {
      activeTabId.value = existing.id
      return existing
    }

    const noteName = name || path.split('/').pop()?.replace(/\.md$/i, '') || '未命名'
    const tab: Tab = {
      id: generateId(),
      path,
      name: noteName,
      isDirty: false,
      type: 'note'
    }
    tabs.value.push(tab)
    activeTabId.value = tab.id
    return tab
  }

  /** 打开网页标签（按 URL 去重），path 随页面导航由 WebTabView 更新 */
  function openWebTab(url: string, name?: string) {
    const existing = tabs.value.find((t) => t.type === 'web' && t.path === url)
    if (existing) {
      activeTabId.value = existing.id
      return existing
    }
    const tab: Tab = {
      id: generateId(),
      path: url,
      name: name || url,
      isDirty: false,
      type: 'web'
    }
    tabs.value.push(tab)
    activeTabId.value = tab.id
    return tab
  }

  /** web 标签页面内导航后回写 URL，保证会话恢复到最后浏览的页面 */
  function updateWebPath(tabId: string, url: string) {
    const tab = tabs.value.find((t) => t.id === tabId)
    if (tab && tab.type === 'web' && tab.path !== url) tab.path = url
  }

  function closeTab(tabId: string, force = false): boolean {
    const idx = tabs.value.findIndex((t) => t.id === tabId)
    if (idx === -1) return true

    const tab = tabs.value[idx]
    if (tab.isDirty && !force) return false

    // 清理滚动位置
    removeScrollPosition(tab.path)

    tabs.value.splice(idx, 1)

    if (activeTabId.value === tabId) {
      if (tabs.value.length > 0) {
        const newIdx = Math.min(idx, tabs.value.length - 1)
        activeTabId.value = tabs.value[newIdx].id
      } else {
        activeTabId.value = null
      }
    }
    return true
  }

  function markDirty(tabId: string) {
    const tab = tabs.value.find((t) => t.id === tabId)
    if (tab) tab.isDirty = true
  }

  function markClean(tabId: string) {
    const tab = tabs.value.find((t) => t.id === tabId)
    if (tab) tab.isDirty = false
  }

  function updateTabName(tabId: string, name: string) {
    const tab = tabs.value.find((t) => t.id === tabId)
    if (tab) tab.name = name
  }

  function removeTabsByPath(path: string) {
    tabs.value = tabs.value.filter((t) => !t.path.startsWith(path))
    if (activeTabId.value && !tabs.value.find((t) => t.id === activeTabId.value)) {
      activeTabId.value = tabs.value.length > 0 ? tabs.value[0].id : null
    }
  }

  function closeOtherTabs(keepTabId: string) {
    const keepTab = tabs.value.find((t) => t.id === keepTabId)
    tabs.value = keepTab ? [keepTab] : []
    activeTabId.value = keepTab?.id ?? null
  }

  function closeTabsToRight(tabId: string) {
    const idx = tabs.value.findIndex((t) => t.id === tabId)
    if (idx === -1) return
    tabs.value = tabs.value.slice(0, idx + 1)
    if (activeTabId.value && !tabs.value.find((t) => t.id === activeTabId.value)) {
      activeTabId.value = tabs.value[tabs.value.length - 1]?.id ?? null
    }
  }

  function closeAllTabs() {
    tabs.value = []
    activeTabId.value = null
  }

  function moveTab(fromId: string, toId: string) {
    const fromIdx = tabs.value.findIndex(t => t.id === fromId)
    const toIdx = tabs.value.findIndex(t => t.id === toId)
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return
    const [tab] = tabs.value.splice(fromIdx, 1)
    const targetIdx = tabs.value.findIndex(t => t.id === toId)
    if (targetIdx === -1) return
    tabs.value.splice(fromIdx < toIdx ? targetIdx + 1 : targetIdx, 0, tab)
  }

  function saveScrollPosition(path: string, editorPct: number, previewPct: number) {
    if (!path) return
    scrollPositions.value[path] = { editor: editorPct, preview: previewPct }
  }

  function getScrollPosition(path: string): { editor: number; preview: number } {
    if (!path) return { editor: 0, preview: 0 }
    return scrollPositions.value[path] || { editor: 0, preview: 0 }
  }

  function removeScrollPosition(path: string) {
    delete scrollPositions.value[path]
  }

  function updateTabsPath(oldPrefix: string, newPrefix: string) {
    const prefix = oldPrefix.endsWith('/') ? oldPrefix : oldPrefix + '/'
    for (const tab of tabs.value) {
      if (tab.path === oldPrefix || tab.path.startsWith(prefix)) {
        const suffix = tab.path === oldPrefix ? '' : tab.path.slice(prefix.length)
        tab.path = suffix ? `${newPrefix}/${suffix}` : newPrefix
        tab.name = tab.path.split('/').pop()?.replace(/\.md$/i, '') || '未命名'
      }
    }
    for (const key of Object.keys(noteCache.value)) {
      const prefix2 = oldPrefix.endsWith('/') ? oldPrefix : oldPrefix + '/'
      if (key === oldPrefix || key.startsWith(prefix2)) {
        const suffix = key === oldPrefix ? '' : key.slice(prefix2.length)
        const newKey = suffix ? `${newPrefix}/${suffix}` : newPrefix
        const data = noteCache.value[key]
        if (data) {
          noteCache.value[newKey] = { ...data, path: newKey }
          delete noteCache.value[key]
        }
      }
    }
  }

  return {
    tabs,
    activeTabId,
    activeTab,
    noteCache,
    scrollPositions,
    openTab,
    openWebTab,
    updateWebPath,
    closeTab,
    markDirty,
    markClean,
    updateTabName,
    removeTabsByPath,
    updateTabsPath,
    closeOtherTabs,
    closeTabsToRight,
    closeAllTabs,
    moveTab,
    saveScrollPosition,
    getScrollPosition,
    removeScrollPosition
  }
})
