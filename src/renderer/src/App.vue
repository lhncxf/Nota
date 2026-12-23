<template>
  <div class="app-layout" :class="{ 'sidebar-collapsed': sidebarCollapsed, 'focus-mode': focusMode }">
    <div class="app-body">
      <Sidebar :collapsed="sidebarCollapsed || focusMode" @new-note="createNewNote" @new-note-in="createNewNoteIn" @collapse="sidebarCollapsed = true" />
      <main class="main-area">
        <div class="editor-area">
          <TabBar v-show="!focusMode" :sidebar-collapsed="sidebarCollapsed" @toggle-sidebar="sidebarCollapsed = !sidebarCollapsed" />
          <template v-if="tabStore.activeTab">
            <div class="editor-area-content">
              <Editor v-if="tabStore.activeTab.type !== 'web'" :focusMode="focusMode" />
              <!-- 所有 webview 常驻挂载、v-show 切换：切标签不丢页面状态 -->
              <div v-else class="web-tab-stack">
                <div v-for="tab in webTabs" :key="tab.id" v-show="tab.id === tabStore.activeTabId" class="web-tab-pane">
                  <WebTabView :tab="tab" />
                </div>
              </div>
            </div>
          </template>
          <WelcomeView
            v-else
            @new-note="createNewNote"
            @quick-open="quickOpen = true"
            @open-daily="openTodayDaily"
            @open-note="openWelcomeNote"
            @open-countdown="countdownOpen = true"
          />
        </div>
        <SearchOverlay v-if="searchStore.isOpen" />
        <QuickOpen v-if="quickOpen" @close="quickOpen = false" />
        <SettingsModal v-if="showSettings" @close="showSettings = false" @vault-changed="handleVaultChanged" />
        <PasswordModal
          v-if="pwModal.visible"
          :mode="pwModal.mode"
          @confirm="pwModal.onConfirm"
          @cancel="pwModal.onCancel"
          @reset="handlePasswordReset"
        />
        <ToastOverlay />
        <ConfirmDialog />
        <PromptDialog />
        <TemplatePicker v-if="templatePickerOpen" @close="templatePickerOpen = false" @select="createNoteWithTemplate" @edit="editTemplate" />
      </main>
    </div>

    <TrashPanel v-if="trashOpen" @close="trashOpen = false" @restored="handleTrashRestored" />
    <MaterialCenter v-if="materialOpen" @close="materialOpen = false" />
    <CountdownPanel v-if="countdownOpen" @close="countdownOpen = false" />
    <CalendarPanel v-if="showCalendar" @close="showCalendar = false" @select="handleCalendarSelect" />
    <Teleport to="body">
      <button v-if="focusMode" class="focus-exit-btn" @click="focusMode = false" title="退出专注模式 (Cmd+Shift+F / Esc)">
        <Icon icon="lucide:x" width="16" height="16" />
      </button>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { Icon } from '@iconify/vue'
import { useFileStore } from '@/stores/files'
import { useTabStore } from '@/stores/tabs'
import { useSearchStore } from '@/stores/search'
import { useSettingsStore } from '@/stores/settings'
import { useLockStore } from '@/stores/lock'
import { showToast } from '@/utils/toast'
import { confirm as confirmDialog } from '@/utils/dialog'
import Sidebar from '@/components/Sidebar.vue'
import TabBar from '@/components/TabBar.vue'
import Editor from '@/components/Editor.vue'
import WebTabView from '@/components/WebTabView.vue'
import SearchOverlay from '@/components/SearchOverlay.vue'
import QuickOpen from '@/components/QuickOpen.vue'
import SettingsModal from '@/components/SettingsModal.vue'
import PasswordModal from '@/components/PasswordModal.vue'
import ToastOverlay from '@/components/ToastOverlay.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import PromptDialog from '@/components/PromptDialog.vue'
import TemplatePicker from '@/components/TemplatePicker.vue'
import TrashPanel from '@/components/TrashPanel.vue'
import MaterialCenter from '@/components/MaterialCenter.vue'
import CountdownPanel from '@/components/CountdownPanel.vue'
import CalendarPanel from '@/components/CalendarPanel.vue'
import WelcomeView from '@/components/WelcomeView.vue'

const fileStore = useFileStore()
const tabStore = useTabStore()
const searchStore = useSearchStore()
const settingsStore = useSettingsStore()
const lockStore = useLockStore()

const sidebarCollapsed = ref(false)
const focusMode = ref(false)
const showSettings = ref(false)
const showCalendar = ref(false)
const quickOpen = ref(false)
const trashOpen = ref(false)
const materialOpen = ref(false)
const countdownOpen = ref(false)
const templatePickerOpen = ref(false)
const templateTargetFolder = ref('')

const pwModal = ref<{
  visible: boolean
  mode: 'set' | 'verify'
  onConfirm: (password: string) => void
  onCancel: () => void
}>({
  visible: false,
  mode: 'set',
  onConfirm: () => {},
  onCancel: () => {}
})

/** 当前打开的网页标签（各自 webview 常驻） */
const webTabs = computed(() => tabStore.tabs.filter(t => t.type === 'web'))

function openPasswordModal(mode: 'set' | 'verify'): Promise<string> {
  return new Promise((resolve, reject) => {
    pwModal.value = {
      visible: true,
      mode,
      onConfirm: (pw: string) => {
        pwModal.value.visible = false
        resolve(pw)
      },
      onCancel: () => {
        pwModal.value.visible = false
        reject(new Error('cancelled'))
      }
    }
  })
}

function handlePasswordRequest(e: CustomEvent) {
  e.detail.callback(openPasswordModal)
}

async function handlePasswordReset() {
  const confirmed = await confirmDialog('重置密码？所有锁定项将被解锁。')
  if (!confirmed) return
  await lockStore.reset()
  pwModal.value.visible = false
}

function handleKeydown(e: KeyboardEvent) {
  if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.code === 'KeyK') {
    e.preventDefault()
    e.stopPropagation()
    searchStore.toggleSearch()
  }
  if ((e.metaKey || e.ctrlKey) && e.key === 'o') {
    e.preventDefault()
    quickOpen.value = !quickOpen.value
  }
  if ((e.metaKey || e.ctrlKey) && e.key === 'p') {
    e.preventDefault()
    showSettings.value = !showSettings.value
  }
  if ((e.metaKey || e.ctrlKey) && e.key === 'n') {
    e.preventDefault()
    createNewNote()
  }
  if ((e.metaKey || e.ctrlKey) && e.key === 's') {
    e.preventDefault()
    document.dispatchEvent(new Event('save-note'))
  }
  if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
    e.preventDefault()
    sidebarCollapsed.value = !sidebarCollapsed.value
  }
  if ((e.metaKey || e.ctrlKey) && e.key === 'd') {
    e.preventDefault()
    openTodayDaily()
  }
  if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.code === 'KeyF') {
    e.preventDefault()
    e.stopPropagation()
    toggleFocusMode()
  }
  if (e.key === 'Escape' && focusMode.value) {
    e.preventDefault()
    focusMode.value = false
  }
}

function toggleFocusMode() {
  if (!focusMode.value && !tabStore.activeTab) {
    showToast('请先打开一篇笔记', 'info')
    return
  }
  if (!focusMode.value && tabStore.activeTab.type === 'web') {
    showToast('网页标签不支持专注模式', 'info')
    return
  }
  focusMode.value = !focusMode.value
  if (focusMode.value) {
    document.dispatchEvent(new Event('focus-mode-enter'))
  } else {
    document.dispatchEvent(new Event('focus-mode-exit'))
  }
}

async function createNewNote() {
  templateTargetFolder.value = ''
  templatePickerOpen.value = true
}

async function createNewNoteIn(folderPath: string) {
  templateTargetFolder.value = folderPath
  templatePickerOpen.value = true
}

function openWelcomeNote(path: string, name: string) {
  tabStore.openTab(path, name)
}

async function createNoteWithTemplate(content: string) {
  templatePickerOpen.value = false
  try {
    const folder = templateTargetFolder.value
    const path = await fileStore.createNote(folder, `未命名 ${Date.now()}`)
    if (content) {
      await window.api.fs.writeNote(path, content)
    }
    if (folder) {
      fileStore.toggleFolder(folder)
    }
    await tabStore.openTab(path)
  } catch {
    showToast('新建笔记失败', 'error')
  }
}

async function editTemplate(path: string) {
  templatePickerOpen.value = false
  await tabStore.openTab(path)
}

function handleOpenSettings() {
  showSettings.value = true
}

async function openTodayDaily() {
  try {
    const result = await window.api.daily.open()
    await fileStore.loadTree()
    await tabStore.openTab(result.path)
  } catch {
    showToast('打开每日笔记失败', 'error')
  }
}

function handleOpenDaily() {
  showCalendar.value = !showCalendar.value
}

async function handleCalendarSelect(date: string) {
  showCalendar.value = false
  try {
    const result = await window.api.daily.open(date)
    await fileStore.loadTree()
    await tabStore.openTab(result.path)
  } catch {
    showToast('打开每日笔记失败', 'error')
  }
}

async function handleVaultChanged() {
  tabStore.closeAllTabs()
  await fileStore.loadTree()
}

function handleTrashRestored() {
  fileStore.loadTree()
}

function handleOpenMaterial() {
  materialOpen.value = true
}

function handleOpenCountdown() {
  countdownOpen.value = true
}

function handleOpenTrash() {
  trashOpen.value = true
}

onMounted(async () => {
  document.addEventListener('keydown', handleKeydown, { capture: true })
  document.addEventListener('open-settings', handleOpenSettings)
  document.addEventListener('open-daily', handleOpenDaily)
  document.addEventListener('toggle-focus-mode', toggleFocusMode)
  document.addEventListener('open-password-modal', handlePasswordRequest as EventListener)
  document.addEventListener('open-material', handleOpenMaterial)
  document.addEventListener('open-countdown', handleOpenCountdown)
  document.addEventListener('open-trash', handleOpenTrash)
  window.addEventListener('focus', handleWindowFocus)
  disposeMenuAction = window.api.onMenuAction(handleMenuAction)
  disposeWebOpenInTab = window.api.web.onOpenInTab(url => tabStore.openWebTab(url))
  await Promise.all([settingsStore.load(), lockStore.load()])
  await fileStore.loadTree()
  await restoreSession()
})

let disposeMenuAction: (() => void) | null = null
let disposeWebOpenInTab: (() => void) | null = null

function handleMenuAction(action: string) {
  switch (action) {
    case 'settings':
      showSettings.value = !showSettings.value
      break
    case 'help':
      showSettings.value = true
      // 等 SettingsModal(v-if) 挂载完成、监听注册后再派发,否则冷启动时事件丢失
      void nextTick(() => document.dispatchEvent(new Event('settings-show-guide')))
      break
    case 'new-note':
      createNewNote()
      break
    case 'quick-open':
      quickOpen.value = !quickOpen.value
      break
    case 'daily':
      openTodayDaily()
      break
    case 'save':
      document.dispatchEvent(new Event('save-note'))
      break
    case 'toggle-sidebar':
      sidebarCollapsed.value = !sidebarCollapsed.value
      break
    case 'toggle-reading-mode':
      settingsStore.toggleReadingMode()
      break
    case 'global-search':
      searchStore.toggleSearch()
      break
    case 'focus-mode':
      toggleFocusMode()
      break
  }
}

async function restoreSession() {
  const data = await window.api.session.load()
  if (!data || data.tabs.length === 0) return

  for (const tab of data.tabs) {
    const existing = tabStore.tabs.find(t => t.path === tab.path)
    if (!existing) {
      tabStore.tabs.push({
        id: tab.id,
        path: tab.path,
        name: tab.name,
        isDirty: false,
        type: tab.type === 'web' ? 'web' : 'note'
      })
    }
  }
  if (data.activeTabId && tabStore.tabs.some(t => t.id === data.activeTabId)) {
    tabStore.activeTabId = data.activeTabId
  }
}

let saveSessionTimer: ReturnType<typeof setTimeout> | null = null

function saveSession() {
  if (saveSessionTimer) clearTimeout(saveSessionTimer)
  saveSessionTimer = setTimeout(() => {
    const data = {
      tabs: tabStore.tabs.map(t => ({ id: t.id, path: t.path, name: t.name, type: t.type })),
      activeTabId: tabStore.activeTabId
    }
    window.api.session.save(data)
  }, 500)
}

watch(() => [tabStore.tabs.length, tabStore.activeTabId, tabStore.tabs.map(t => t.path).join(',')], () => {
  saveSession()
})

async function handleWindowFocus() {
  await fileStore.loadTree()
  const tab = tabStore.activeTab
  if (tab && tab.type !== 'web' && !tab.isDirty) {
    const data = await window.api.fs.readNote(tab.path)
    if (data) {
      tabStore.noteCache[tab.path] = { ...data, body: '' }
      document.dispatchEvent(new Event('tab-refresh'))
    }
  }
}

onUnmounted(() => {
  document.removeEventListener('keydown', handleKeydown, { capture: true } as EventListenerOptions)
  document.removeEventListener('open-settings', handleOpenSettings)
  document.removeEventListener('open-daily', handleOpenDaily)
  document.removeEventListener('toggle-focus-mode', toggleFocusMode)
  document.removeEventListener('open-password-modal', handlePasswordRequest as EventListener)
  document.removeEventListener('open-material', handleOpenMaterial)
  document.removeEventListener('open-countdown', handleOpenCountdown)
  document.removeEventListener('open-trash', handleOpenTrash)
  window.removeEventListener('focus', handleWindowFocus)
  disposeMenuAction?.()
  disposeWebOpenInTab?.()
})
</script>

<style scoped>
.app-layout {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--bg-app);
  padding: 12px 12px 0;
}

.app-body {
  display: flex;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  padding: 0 0 12px 0;
  gap: 12px;
}

.main-area {
  flex: 1;
  display: flex;
  flex-direction: column;
  position: relative;
  overflow: hidden;
  border-radius: var(--radius-lg);
}

.editor-area {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--bg-surface);
  border: 1px solid var(--border-color-subtle);
  border-radius: var(--radius-lg);
}

.editor-area-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: var(--bg-editor);
  position: relative;
}

/* 应用内浏览器标签页：常驻 webview 的堆叠容器 */
.web-tab-stack {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
}

.web-tab-pane {
  flex: 1;
  min-height: 0;
  display: flex;
}

/* 空状态 */
.empty-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  margin: 8px;
  background: radial-gradient(ellipse at 50% 35%, var(--accent-light), transparent 48%), var(--bg-surface);
  border: 1px solid var(--border-color-subtle);
  border-radius: var(--radius-lg);
}

.empty-state-icon {
  color: var(--text-tertiary);
  opacity: 0.4;
  margin-bottom: 6px;
}

.empty-state-title {
  font-size: var(--fs-16);
  font-weight: 600;
  color: var(--text-secondary);
}

.empty-state-desc {
  font-size: var(--fs-13);
  color: var(--text-tertiary);
  margin-bottom: 8px;
}

.empty-state-actions {
  display: flex;
  gap: 10px;
  margin-top: 4px;
}

.empty-state-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 16px;
  font-size: var(--fs-13);
  border-radius: var(--radius-md);
  color: var(--text-secondary);
  background: var(--bg-secondary);
  border: 1px solid var(--border-color);
  transition: all 0.15s;
}

.empty-state-btn:hover {
  border-color: var(--accent);
  color: var(--text-primary);
}

.empty-state-btn.primary {
  background: var(--accent);
  color: var(--text-white);
  border-color: var(--accent);
}

.empty-state-btn.primary:hover {
  background: var(--accent-hover);
  color: var(--text-white);
}

/* 专注模式 */
.focus-mode {
  padding: 0;
}

.focus-mode .app-body {
  padding: 0;
  gap: 0;
}

.focus-mode .editor-area {
  border-radius: 0;
  padding-top: var(--titlebar-height);
}

.focus-mode .main-area {
  margin: 0;
}

.focus-exit-btn {
  position: fixed;
  top: 20px;
  right: 20px;
  z-index: var(--z-context-popup);
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--bg-primary);
  border: 1px solid var(--border-color);
  color: var(--text-tertiary);
  box-shadow: var(--shadow-md);
  transition: all 0.15s;
  opacity: 0.5;
}

.focus-exit-btn:hover {
  opacity: 1;
  color: var(--text-primary);
  box-shadow: var(--shadow-lg);
}

@media (max-width: 700px) {
  .app-layout {
    padding: 6px 6px 0;
  }

  .app-body {
    gap: 6px;
    padding-bottom: 6px;
  }
}
</style>
