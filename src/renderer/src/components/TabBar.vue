<template>
  <div class="tab-bar" :class="{ 'sidebar-collapsed': sidebarCollapsed }">
    <div ref="scrollRef" class="tabs-scroll">
      <button class="tab-expand-btn" @click="$emit('toggle-sidebar')" :title="sidebarCollapsed ? '展开侧边栏 (⌘\\)' : '收起侧边栏 (⌘\\)'" :aria-label="sidebarCollapsed ? '展开侧边栏' : '收起侧边栏'">
        <Icon :icon="sidebarCollapsed ? 'lucide:panel-left-open' : 'lucide:panel-left-close'" width="15" height="15" />
      </button>
      <div
        v-for="(tab, i) in tabStore.tabs"
        :key="tab.id"
        :data-tab-id="tab.id"
        class="tab"
        :class="{
          active: tab.id === tabStore.activeTabId,
          'drag-over': dragIndex === i
        }"
        draggable="true"
        @click="handleTabClick(tab)"
        @contextmenu.prevent="showContext($event, tab)"
        @dragstart="handleDragStart($event, tab.id)"
        @dragover.prevent="handleDragOver($event, i)"
        @dragleave="handleDragLeave()"
        @drop="handleDrop(i)"
      >
        <Icon v-if="tab.type === 'web'" icon="lucide:globe" width="11" height="11" class="tab-web-icon" />
        <span class="tab-name">{{ tab.name }}</span>
        <span v-if="tab.isDirty" class="tab-dirty">●</span>
        <button class="tab-close" @click.stop="handleClose(tab)">
          <Icon icon="lucide:x" width="12" height="12" />
        </button>
      </div>
    </div>

    <Teleport to="body">
      <div v-if="ctx.visible" class="tab-ctx-overlay" @click="ctx.visible = false" @contextmenu.prevent="ctx.visible = false">
        <div class="tab-ctx" :style="ctxStyle">
          <button class="tab-ctx-item" @click="handleRefresh">
            <Icon icon="lucide:refresh-cw" width="14" height="14" />
            刷新
          </button>
          <div class="tab-ctx-divider"></div>
          <button class="tab-ctx-item" @click="handleCloseTab">
            <Icon icon="lucide:x" width="14" height="14" />
            关闭标签
          </button>
          <button class="tab-ctx-item" @click="handleCloseOthers">
            关闭其他标签
          </button>
          <button class="tab-ctx-item" @click="handleCloseRight">
            关闭右侧标签
          </button>
          <div class="tab-ctx-divider"></div>
          <button class="tab-ctx-item" @click="handleCloseAll">
            全部关闭
          </button>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue'
import { Icon } from '@iconify/vue'
import { useTabStore } from '@/stores/tabs'
import { useFileStore } from '@/stores/files'
import { confirm as confirmDialog } from '@/utils/dialog'
import { showToast } from '@/utils/toast'

const props = defineProps<{
  sidebarCollapsed?: boolean
}>()

defineEmits<{
  'toggle-sidebar': []
}>()

const tabStore = useTabStore()
const fileStore = useFileStore()

const scrollRef = ref<HTMLDivElement | null>(null)
const dragIndex = ref<number | null>(null)
let dragId = ''

function handleDragStart(e: DragEvent, tabId: string) {
  dragId = tabId
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', tabId)
  }
}

function handleDragOver(_e: DragEvent, idx: number) {
  dragIndex.value = idx
}

function handleDragLeave() {
  dragIndex.value = null
}

function handleDrop(idx: number) {
  dragIndex.value = null
  if (dragId) {
    const toId = tabStore.tabs[idx]?.id
    if (toId) tabStore.moveTab(dragId, toId)
    dragId = ''
  }
}

function handleTabClick(tab: { id: string; path: string }) {
  tabStore.activeTabId = tab.id
}

watch(() => tabStore.activeTabId, (id) => {
  if (!id) return
  nextTick(() => {
    if (scrollRef.value) {
      const el = scrollRef.value.querySelector(`[data-tab-id="${id}"]`) as HTMLElement | null
      el?.scrollIntoView({ behavior: 'smooth', inline: 'nearest' })
    }
  })
  const tab = tabStore.tabs.find(t => t.id === id)
  if (tab && tab.type !== 'web') {
    fileStore.expandToPath(tab.path)
    fileStore.highlightPath = tab.path
  }
}, { immediate: true })

const ctx = ref<{ visible: boolean; x: number; y: number; tabId: string }>({
  visible: false,
  x: 0,
  y: 0,
  tabId: ''
})

const ctxStyle = computed(() => ({
  left: `${Math.min(ctx.value.x, window.innerWidth - 160)}px`,
  top: `${Math.min(ctx.value.y, window.innerHeight - 200)}px`
}))

function showContext(e: MouseEvent, tab: { id: string }) {
  ctx.value = { visible: true, x: e.clientX, y: e.clientY, tabId: tab.id }
}

async function confirmDirty(tabs: { isDirty: boolean }[]): Promise<boolean> {
  const dirty = tabs.filter((t) => t.isDirty)
  if (dirty.length === 0) return true
  return confirmDialog(`有 ${dirty.length} 个未保存的笔记，确定关闭吗？`)
}

async function handleClose(tab: { id: string; isDirty: boolean }) {
  if (tab.isDirty) {
    if (!await confirmDialog('笔记尚未保存，确定关闭吗？')) return
  }
  tabStore.closeTab(tab.id, true)
}

async function handleRefresh() {
  ctx.value.visible = false
  const tab = tabStore.tabs.find((t) => t.id === ctx.value.tabId)
  if (tab?.type === 'web') {
    // 网页标签：直接重载对应 webview
    document.dispatchEvent(new CustomEvent('web-tab-reload', { detail: tab.id }))
    showToast('已刷新', 'success')
    return
  }
  await fileStore.loadTree()
  document.dispatchEvent(new CustomEvent('tab-refresh'))
  showToast('已刷新', 'success')
}

async function handleCloseTab() {
  ctx.value.visible = false
  const tab = tabStore.tabs.find((t) => t.id === ctx.value.tabId)
  if (tab) await handleClose(tab)
  showToast('已关闭', 'success')
}

async function handleCloseOthers() {
  ctx.value.visible = false
  const keep = tabStore.tabs.find((t) => t.id === ctx.value.tabId)
  if (!keep) return
  const others = tabStore.tabs.filter((t) => t.id !== keep.id)
  if (!await confirmDirty(others)) return
  tabStore.closeOtherTabs(keep.id)
  showToast('已关闭其他标签', 'success')
}

async function handleCloseRight() {
  ctx.value.visible = false
  const idx = tabStore.tabs.findIndex((t) => t.id === ctx.value.tabId)
  if (idx === -1) return
  const rightTabs = tabStore.tabs.slice(idx + 1)
  if (!await confirmDirty(rightTabs)) return
  tabStore.closeTabsToRight(ctx.value.tabId)
  showToast('已关闭右侧标签', 'success')
}

async function handleCloseAll() {
  ctx.value.visible = false
  if (!await confirmDirty(tabStore.tabs)) return
  tabStore.closeAllTabs()
  showToast('已关闭所有标签', 'success')
}
</script>

<style scoped>
.tab-bar {
  display: flex;
  flex-shrink: 0;
  z-index: 1;
  -webkit-app-region: drag;
  align-items: flex-end;
}

.tab-bar.sidebar-collapsed {
  padding-left: 70px;
}

.tab-expand-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  flex-shrink: 0;
  color: var(--text-tertiary);
  border-radius: var(--radius-md) var(--radius-md) 0 0;
  background: var(--accent-light);
  transition: all 0.15s;
  -webkit-app-region: no-drag;
}

.tab-expand-btn:hover {
  color: var(--accent);
  background: var(--bg-hover);
}

.tab {
  -webkit-app-region: no-drag;
}

.tabs-scroll {
  display: flex;
  align-items: flex-end;
  overflow-x: auto;
  overflow-y: hidden;
  flex: 1;
  gap: 6px;
  height: 100%;
}

.tabs-scroll::-webkit-scrollbar {
  height: 0;
}

.tab {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 14px;
  font-size: var(--fs-12);
  color: var(--text-secondary);
  cursor: pointer;
  user-select: none;
  white-space: nowrap;
  flex-shrink: 0;
  transition: all 0.15s ease;
  border-radius: var(--radius-md) var(--radius-md) 0 0;
  background: var(--accent-light);
  -webkit-app-region: no-drag;
}

.tab:hover {
  color: var(--text-primary);
}

.tab.drag-over {
  box-shadow: inset 0 0 0 2px var(--accent);
}

.tab.active {
  background: var(--bg-editor);
  color: var(--accent);
  position: relative;
  box-shadow: var(--shadow-lg);
}

.tab.active::before {
  content: '';
  position: absolute;
  left: -8px;
  bottom: 0;
  width: 8px;
  height: 8px;
  background: radial-gradient(circle at left top, transparent 8px, var(--bg-editor) 8px);
  pointer-events: none;
}

.tab.active::after {
  content: '';
  position: absolute;
  right: -8px;
  bottom: 0;
  width: 8px;
  height: 8px;
  background: radial-gradient(circle at right top, transparent 8px, var(--bg-editor) 8px);
  pointer-events: none;
}

.tab-name {
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tab-web-icon {
  flex: none;
  color: var(--text-tertiary);
}

.tab.active .tab-web-icon {
  color: var(--accent);
}

.tab-dirty {
  font-size: var(--fs-8);
  color: var(--accent);
}

.tab.active .tab-dirty {
  color: var(--accent);
}

.tab-close {
  width: 18px;
  height: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-xs);
  color: var(--text-tertiary);
  opacity: 0.55;
  transition: all 0.1s;
}

.tab:hover .tab-close,
.tab.active .tab-close {
  opacity: 0.7;
}

.tab.active:hover .tab-close {
  opacity: 1;
}

.tab-close:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.tab-ctx-overlay {
  position: fixed;
  inset: 0;
  z-index: 999;
}

.tab-ctx {
  position: fixed;
  min-width: 140px;
  background: var(--bg-primary);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-lg);
  padding: 4px;
  z-index: 1000;
}

.tab-ctx-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 6px 10px;
  font-size: var(--fs-14);
  color: var(--text-primary);
  border-radius: var(--radius-md);
  text-align: left;
  transition: background 0.1s;
}

.tab-ctx-item:hover {
  background: var(--bg-hover);
}

.tab-ctx-divider {
  height: 1px;
  background: var(--border-color);
  margin: 4px 0;
}

.tab-bar { height:46px;padding:0 14px 0 8px;align-items:center;background:var(--bg-surface);border-bottom:1px solid var(--border-color-subtle); }
.tab-bar.sidebar-collapsed { padding-left:70px; }
.tabs-scroll { align-items:center;gap:3px;height:34px; }
.tab-expand-btn { width:30px;height:30px;border-radius:8px;background:transparent; }
.tab { height:30px;padding:0 11px;border:1px solid transparent;border-radius:8px;background:transparent; }
.tab:hover { background:var(--bg-hover); }
.tab.active { background:var(--bg-secondary);border-color:var(--border-color-subtle);box-shadow:var(--shadow-sm);color:var(--text-primary); }
.tab.active::before,.tab.active::after { display:none; }
.tab-close { opacity:0; }
.tab:hover .tab-close,.tab.active .tab-close { opacity:.65; }
.tab-close:hover { opacity:1!important; }
</style>
