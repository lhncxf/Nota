<template>
  <aside v-show="!collapsed" class="sidebar" @click="fileActionsOpen = false">
    <div class="sidebar-atmosphere"></div>
    <!-- 交通灯独立行：纯窗口拖拽区，不放内容（内容从下一行起占满宽度） -->
    <div class="sidebar-titlebar"></div>
    <div class="sidebar-header" :class="{ 'no-drag': sidebarHeaderNoDrag }" @mousedown="handleHeaderMouseDown">
      <div class="sidebar-header-left">
        <span class="sidebar-brand-mark"><Icon icon="lucide:book-open-check" width="15" height="15" /></span>
        <span class="sidebar-brand-name">Nota</span>
      </div>
      <div class="sidebar-header-right">
        <button class="sidebar-header-btn" @click.stop="openDaily" title="每日笔记 (⌘D)">
          <Icon icon="lucide:calendar" width="15" height="15" />
        </button>
        <button class="sidebar-header-btn" @click.stop="openCountdown" title="倒数日">
          <Icon icon="lucide:hourglass" width="15" height="15" />
        </button>
        <button class="sidebar-header-btn" @click.stop="openMaterial" title="素材库">
          <Icon icon="lucide:image" width="15" height="15" />
        </button>
        <button class="sidebar-header-btn" @click.stop="openTrash" title="回收站">
          <Icon icon="lucide:trash-2" width="15" height="15" />
        </button>
        <button class="sidebar-header-btn" @click.stop="openSettings" title="设置 (⌘P)">
          <Icon icon="lucide:settings" width="15" height="15" />
        </button>
        <button class="sidebar-header-btn" @click.stop="emit('collapse')" title="收起侧栏 (⌘\)">
          <Icon icon="lucide:panel-left-close" width="15" height="15" />
        </button>
      </div>
    </div>
    <div class="sidebar-content">
      <!-- 收藏区域 -->
      <div class="favorites-section" :class="{ 'section-expanded': favoritesExpanded }">
        <div class="section-header" @click="favoritesExpanded = !favoritesExpanded">
          <Icon icon="lucide:star" width="13" height="13" class="section-header-icon" />
          <span class="section-title">收藏</span>
          <span v-if="settingsStore.favorites.length > 0" class="section-count">{{ settingsStore.favorites.length }}</span>
          <Icon :icon="favoritesExpanded ? 'lucide:chevron-down' : 'lucide:chevron-right'" width="13" height="13" class="section-chevron" />
        </div>
        <div v-show="favoritesExpanded" class="section-body">
          <div v-if="settingsStore.favorites.length === 0" class="pane-empty">暂无收藏</div>
          <div v-else>
            <div v-for="path in settingsStore.favorites" :key="path" class="favorites-item" :class="{ active: tabStore.activeTab?.path === path }" @click="tabStore.openTab(path)" @contextmenu.prevent="handleFavContext($event, path)">
              <Icon icon="lucide:file-type" width="14" height="14" class="favorites-item-icon" />
              <span class="favorites-item-name">{{ getFileName(path) }}</span>
              <button class="favorites-item-remove" @click.stop="settingsStore.toggleFavorite(path)" title="取消收藏">
                <Icon icon="lucide:x" width="12" height="12" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- 标签区域（无标签时保留入口 + 引导文案，不再整块隐藏） -->
      <div class="favorites-section" :class="{ 'section-expanded': tagsExpanded }">
        <div class="section-header" @click="toggleTagsSection">
          <Icon icon="lucide:tags" width="13" height="13" class="section-header-icon" />
          <span class="section-title">标签</span>
          <span class="section-count">{{ tags.length }}</span>
          <Icon :icon="tagsExpanded ? 'lucide:chevron-down' : 'lucide:chevron-right'" width="13" height="13" class="section-chevron" />
        </div>
        <div v-show="tagsExpanded" class="section-body">
          <template v-if="tags.length > 0">
            <div class="tags-cloud">
              <button
                v-for="g in tags"
                :key="g.tag"
                class="tag-chip"
                :class="{ active: selectedTag === g.tag }"
                @click="selectTag(g.tag)"
              >
                {{ g.tag }}<span class="tag-chip-count">{{ g.count }}</span>
              </button>
            </div>
            <div v-if="selectedTag" class="tag-notes">
              <div
                v-for="note in selectedTagNotes"
                :key="note.path"
                class="favorites-item"
                :class="{ active: tabStore.activeTab?.path === note.path }"
                @click="tabStore.openTab(note.path)"
              >
                <Icon icon="lucide:file-type" width="14" height="14" class="favorites-item-icon" />
                <span class="favorites-item-name">{{ note.name }}</span>
              </div>
            </div>
          </template>
          <div v-else class="tags-empty">在笔记属性里添加「标签」字段，全库标签会自动收集到这里。</div>
        </div>
      </div>

      <!-- 文件树区域：常驻不折叠；根行承载标题，hover 浮现操作（空库时常驻显示） -->
      <div class="filetree-section">
        <div class="filetree-root" :class="{ 'always-show': treeEmpty }">
          <Icon icon="lucide:folder-tree" width="13" height="13" class="section-header-icon" />
          <span class="section-title">文件库</span>
          <span v-if="treeEmpty" class="filetree-root-hint">还没有笔记，点右侧 + 开始</span>
          <div class="filetree-root-actions">
            <button class="section-action-btn" @click.stop="createNewNote" title="新建笔记 (⌘N)">
              <Icon icon="lucide:file-plus" width="14" height="14" />
            </button>
            <button class="section-action-btn" @click.stop="createNewFolder" title="新建文件夹">
              <Icon icon="lucide:book-plus" width="14" height="14" />
            </button>
            <div class="file-actions-wrap">
              <button class="section-action-btn" :class="{ active: fileActionsOpen }" aria-label="更多文件操作" title="展开 / 收起全部" @click.stop="fileActionsOpen = !fileActionsOpen">
                <Icon icon="lucide:more-horizontal" width="15" height="15" />
              </button>
              <div v-if="fileActionsOpen" class="file-actions-menu" @click.stop>
                <button @click="fileStore.expandAll(); fileActionsOpen = false"><Icon icon="lucide:unfold-vertical" width="14" height="14" />展开所有文件夹</button>
                <button @click="fileStore.collapseAll(); fileActionsOpen = false"><Icon icon="lucide:fold-vertical" width="14" height="14" />收起所有文件夹</button>
              </div>
            </div>
          </div>
        </div>
        <div class="section-body" :class="{ 'drag-over-root': isDragOverRoot }" @dragover="handleRootDragOver" @dragenter="handleRootDragEnter" @dragleave="handleRootDragLeave" @drop="handleRootDrop">
          <FileTree :nodes="fileStore.filteredTree" :depth="0" @select="handleSelect" @new-note-in="(path: string) => emit('newNoteIn', path)" />
        </div>
      </div>

    </div>
  </aside>
</template>

<script setup lang="ts">
import { ref, computed, nextTick, watch, onMounted } from 'vue'
import { Icon } from '@iconify/vue'
import { useFileStore } from '@/stores/files'
import { useTabStore } from '@/stores/tabs'
import { useSettingsStore } from '@/stores/settings'
import FileTree from '@/components/FileTree.vue'

const props = defineProps<{
  collapsed: boolean
}>()

const emit = defineEmits<{
  'new-note': []
  'new-note-in': [folderPath: string]
  collapse: []
}>()

const fileStore = useFileStore()
const tabStore = useTabStore()
const settingsStore = useSettingsStore()

const isDragOverRoot = ref(false)
const favoritesExpanded = ref(false)
/** 空库时根行操作按钮常驻显示（否则 hover 才出现，空态不可发现） */
const treeEmpty = computed(() => fileStore.filteredTree.length === 0)
const fileActionsOpen = ref(false)
const sidebarHeaderNoDrag = ref(false)

watch(() => settingsStore.favorites.length, (count) => {
  favoritesExpanded.value = count > 0
}, { immediate: true })

/** 标签区:扫描全库 frontmatter 的 tags(数组或单值),点击标签筛选笔记 */
const tags = ref<{ tag: string; count: number; notes: { path: string; name: string }[] }[]>([])
const tagsExpanded = ref(false)
const selectedTag = ref<string | null>(null)
const selectedTagNotes = computed(
  () => tags.value.find(t => t.tag === selectedTag.value)?.notes || []
)

async function loadTags() {
  try {
    tags.value = await window.api.search.tags()
  } catch {
    /* 静默,下次展开重试 */
  }
}
loadTags()

function toggleTagsSection() {
  tagsExpanded.value = !tagsExpanded.value
  if (tagsExpanded.value) loadTags()
}

function selectTag(tag: string) {
  selectedTag.value = selectedTag.value === tag ? null : tag
}

function openDaily() {
  document.dispatchEvent(new Event('open-daily'))
}

function openCountdown() {
  document.dispatchEvent(new Event('open-countdown'))
}

function openMaterial() {
  document.dispatchEvent(new Event('open-material'))
}

function openTrash() {
  document.dispatchEvent(new Event('open-trash'))
}

function openSettings() {
  document.dispatchEvent(new Event('open-settings'))
}

function handleHeaderMouseDown(e: MouseEvent) {
  // 如果点击的是按钮，不触发拖拽
  if ((e.target as HTMLElement).closest('.sidebar-header-btn')) {
    sidebarHeaderNoDrag.value = true
  } else {
    sidebarHeaderNoDrag.value = false
  }
}

let rootDragCounter = 0

function handleRootDragOver(e: DragEvent) {
  const target = e.target as HTMLElement
  if (target.closest('.tree-row')) return
  e.preventDefault()
  e.dataTransfer!.dropEffect = 'move'
  isDragOverRoot.value = true
}

function handleRootDragEnter(e: DragEvent) {
  const target = e.target as HTMLElement
  if (target.closest('.tree-row')) return
  rootDragCounter++
  isDragOverRoot.value = true
}

function handleRootDragLeave() {
  rootDragCounter--
  if (rootDragCounter <= 0) {
    rootDragCounter = 0
    isDragOverRoot.value = false
  }
}

async function handleRootDrop(e: DragEvent) {
  e.preventDefault()
  rootDragCounter = 0
  isDragOverRoot.value = false
  const srcPath = e.dataTransfer?.getData('text/plain')
  if (!srcPath) return
  const target = e.target as HTMLElement
  if (target.closest('.tree-row')) return
  if (!srcPath.includes('/')) return
  const actualNewPath = await fileStore.moveItem(srcPath, '')
  if (actualNewPath !== null) {
    tabStore.updateTabsPath(srcPath, actualNewPath)
    settingsStore.updateFavoritesPath(srcPath, actualNewPath)
  }
}

function getFileName(filePath: string): string {
  return filePath.split('/').pop()?.replace(/\.md$/i, '') || filePath
}

function handleFavContext(e: MouseEvent, _path: string) {
  e.preventDefault()
}

function createNewNote() {
  emit('new-note')
}

async function createNewFolder() {
  const name = `新建笔记本 ${Date.now()}`
  await fileStore.createFolder('', name)
}

function handleSelect(path: string, name: string) {
  tabStore.openTab(path, name)
}

watch(() => fileStore.highlightPath, async (path) => {
  if (!path) return
  await nextTick()
  await nextTick()
  const escaped = path.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  const el = document.querySelector(`[data-path="${escaped}"]`)
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }
  fileStore.highlightPath = null
})
</script>

<style scoped>
/* ═══════════════════════════════════════════════════════════
   侧边栏 — Mono 现代简约
   ═══════════════════════════════════════════════════════════ */

/* === 侧边栏外壳 === */
.sidebar {
  width: var(--sidebar-width);
  height: 100%;
  min-height: 0;
  background: var(--bg-editor);
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  overflow: hidden;
  border-radius: var(--radius-md);
  position: relative;
  transition: width 0.25s cubic-bezier(0.4, 0, 0.2, 1),
              opacity 0.25s cubic-bezier(0.4, 0, 0.2, 1);
}

/* === 微妙的顶部氛围 === */
.sidebar-atmosphere {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 100px;
  pointer-events: none;
  z-index: 0;
  overflow: hidden;
  border-radius: var(--radius-md) var(--radius-md) 0 0;
  opacity: 0.5;
}

.sidebar-atmosphere::before {
  content: '';
  position: absolute;
  width: 160px;
  height: 70px;
  top: -16px;
  left: -24px;
  background: radial-gradient(ellipse 100% 100% at 50% 50%, var(--accent-light) 0%, transparent 70%);
  border-radius: 50%;
  filter: blur(2px);
}

.sidebar-atmosphere::after {
  content: '';
  position: absolute;
  width: 120px;
  height: 50px;
  top: 14px;
  right: -16px;
  background: radial-gradient(ellipse 100% 100% at 50% 50%, var(--accent-light) 0%, transparent 70%);
  border-radius: 50%;
  filter: blur(2px);
}

/* === 头部区域 === */
.sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: var(--titlebar-height);
  padding: 0 10px;
  flex-shrink: 0;
  -webkit-app-region: drag;
  user-select: none;
  position: relative;
  z-index: 1;
}

.sidebar-header::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 10px;
  right: 10px;
  height: 1px;
  background: linear-gradient(
    90deg,
    transparent,
    var(--border-color-subtle) 20%,
    var(--border-color-subtle) 80%,
    transparent
  );
}

.sidebar-header.no-drag {
  -webkit-app-region: no-drag;
}

.sidebar-header-left {
  display: flex;
  align-items: center;
  gap: 6px;
}

.sidebar-header-right {
  display: flex;
  align-items: center;
  gap: 1px;
  position: relative;
}

.sidebar-header-btn {
  width: 26px;
  height: 26px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-sm);
  color: var(--text-tertiary);
  transition: all 0.15s cubic-bezier(0.4, 0, 0.2, 1);
  -webkit-app-region: no-drag;
}

.sidebar-header-btn:hover {
  background: var(--bg-hover);
  color: var(--text-secondary);
}

.sidebar-header-btn:active {
  transform: scale(0.92);
}

/* === 内容区域 === */
.sidebar-content {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: 6px 6px 6px;
  gap: 2px;
  position: relative;
  z-index: 1;
}

/* === 区域通用 === */
.tags-section,
.favorites-section,
.filetree-section,
.toc-section,
.props-section,
.backlinks-section {
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  min-height: 0;
}

.section-expanded {
  flex: 1;
}

/* === 区域头部 === */
.section-header {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 7px 10px;
  font-size: var(--fs-11);
  font-weight: 600;
  color: var(--text-tertiary);
  letter-spacing: 0.02em;
  cursor: pointer;
  user-select: none;
  border-radius: var(--radius-sm);
  margin: 0 2px;
  position: relative;
  transition: color 0.2s ease, background 0.2s ease;
}

.section-header:hover {
  color: var(--text-primary);
  background: var(--bg-hover);
}

.section-header:active {
  background: var(--bg-active);
}

.section-title {
  flex-shrink: 0;
}

.section-header-icon {
  flex-shrink: 0;
  opacity: 0.65;
  transition: opacity 0.2s ease, color 0.2s ease;
}

.section-header:hover .section-header-icon {
  opacity: 0.9;
}

.favorites-section .section-header-icon {
  color: var(--color-yellow);
  opacity: 0.8;
}

.tags-section .section-header-icon {
  color: var(--accent);
  opacity: 0.75;
}

.filetree-section .section-header-icon {
  color: var(--text-tertiary);
}

/* === 区域徽章 === */
.section-count {
  font-size: 10px;
  font-weight: 500;
  color: var(--text-tertiary);
  background: var(--bg-tertiary);
  padding: 1px 7px;
  border-radius: var(--radius-full);
  flex-shrink: 0;
  line-height: 1.5;
  min-width: 18px;
  text-align: center;
}

/* === 区域操作按钮 === */
.section-actions {
  display: flex;
  align-items: center;
  gap: 1px;
  margin-left: 2px;
}

.section-action-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  color: var(--text-tertiary);
  border-radius: var(--radius-sm);
  transition: all 0.15s ease;
}

.section-action-btn:hover {
  color: var(--text-primary);
  background: var(--bg-hover);
}

.section-action-btn:active {
  transform: scale(0.9);
}

.section-action-btn.muted {
  opacity: 0.25;
  pointer-events: none;
}

.section-clear-btn {
  display: flex;
  align-items: center;
  padding: 2px;
  color: var(--text-tertiary);
  border-radius: var(--radius-xs);
  transition: all 0.15s ease;
}

.section-clear-btn:hover {
  color: var(--danger);
  background: var(--danger-light);
}

.section-chevron {
  margin-left: auto;
  color: var(--text-tertiary);
  opacity: 0.5;
  transition: transform 0.2s ease, opacity 0.2s ease;
  flex-shrink: 0;
}

.section-header:hover .section-chevron {
  opacity: 0.8;
}

/* === 区域内容体 === */
.section-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  overflow-x: hidden;
}

/* === 文件区根行（常驻不折叠；操作 hover 浮现） === */
.filetree-section { flex: 1; }
.filetree-root {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 9px 10px;
  font-size: 11px;
  color: var(--text-secondary);
  user-select: none;
}
.filetree-root-hint { color: var(--text-tertiary); font-size: 10px; }
.filetree-root-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 1px;
  opacity: 0;
  transition: opacity .15s;
}
.filetree-root:hover .filetree-root-actions,
.filetree-root:focus-within .filetree-root-actions,
.filetree-root.always-show .filetree-root-actions { opacity: 1; }

/* === 标签区域 === */
.active-tags-row {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 2px 8px 6px;
}

.active-tag-chip {
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 2px 8px;
  font-size: var(--fs-11);
  color: var(--accent);
  background: var(--accent-light);
  border-radius: var(--radius-full);
  cursor: pointer;
  font-weight: 500;
  transition: all 0.15s ease;
}

.active-tag-chip:hover {
  background: color-mix(in srgb, var(--accent) 20%, transparent);
  transform: scale(1.03);
}

.active-tag-chip-x {
  flex-shrink: 0;
  opacity: 0.5;
  transition: opacity 0.15s;
}

.active-tag-chip:hover .active-tag-chip-x {
  opacity: 0.8;
}

.tags-list {
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding: 0 4px 4px;
  overflow-y: auto;
}

.tag-item {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 5px 10px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  font-size: var(--fs-12);
  color: var(--text-secondary);
  transition: all 0.15s ease;
  position: relative;
}

.tag-item:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.tag-item.active {
  background: var(--accent-light);
  color: var(--accent);
  font-weight: 500;
}

.tag-item.active::before {
  content: '';
  position: absolute;
  left: 0;
  top: 4px;
  bottom: 4px;
  width: 3px;
  background: var(--accent);
  border-radius: 0 3px 3px 0;
}

.tag-item-icon {
  flex-shrink: 0;
  opacity: 0.4;
  transition: opacity 0.15s;
}

.tag-item:hover .tag-item-icon {
  opacity: 0.65;
}

.tag-item.active .tag-item-icon {
  opacity: 0.7;
}

.tag-item-name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tag-item-count {
  font-size: var(--fs-10);
  color: var(--text-tertiary);
  flex-shrink: 0;
  font-weight: 500;
}

.tags-search-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 2px 10px 6px;
}

.tags-search-icon {
  flex-shrink: 0;
  color: var(--text-tertiary);
  opacity: 0.6;
}

.tags-search-input {
  flex: 1;
  border: none;
  background: none;
  font-size: var(--fs-12);
  color: var(--text-primary);
  outline: none;
  min-width: 0;
}

.tags-search-input::placeholder {
  color: var(--text-tertiary);
}

.tags-search-clear {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  color: var(--text-tertiary);
  padding: 2px;
  border-radius: var(--radius-xs);
  transition: all 0.15s ease;
}

.tags-search-clear:hover {
  color: var(--danger);
  background: var(--danger-light);
}

/* === 收藏区域 === */
.favorites-item {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 5px 10px;
  margin: 1px 4px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  font-size: var(--fs-12);
  color: var(--text-secondary);
  transition: all 0.15s ease;
  position: relative;
}

.favorites-item:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.favorites-item.active {
  background: var(--accent-light);
  color: var(--text-primary);
  font-weight: 500;
}

.favorites-item.active::before {
  content: '';
  position: absolute;
  left: 0;
  top: 4px;
  bottom: 4px;
  width: 3px;
  background: var(--accent);
  border-radius: 0 3px 3px 0;
}

.favorites-item-icon {
  color: var(--text-tertiary);
  flex-shrink: 0;
  opacity: 0.5;
  transition: opacity 0.15s;
}

/* 标签区 */
.tags-cloud {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 8px 12px 2px;
}

.tags-empty {
  padding: 10px 14px 4px;
  color: var(--text-tertiary);
  font-size: 11px;
  line-height: 1.7;
}

.tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 1px 9px;
  border-radius: 999px;
  font-size: var(--fs-12);
  color: var(--text-secondary);
  background: var(--bg-tertiary);
  border: 1px solid var(--border-color-subtle);
  transition: all 0.15s;
}

.tag-chip:hover {
  border-color: var(--accent);
  color: var(--accent);
}

.tag-chip.active {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--text-white);
}

.tag-chip-count {
  font-size: 10px;
  opacity: 0.6;
}

.tag-notes {
  padding: 6px 8px 4px;
}

.favorites-item:hover .favorites-item-icon {
  opacity: 0.75;
}

.favorites-item.active .favorites-item-icon {
  color: var(--color-yellow);
  opacity: 1;
}

.favorites-item-name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.favorites-item-remove {
  display: flex;
  align-items: center;
  opacity: 0;
  color: var(--text-tertiary);
  border-radius: var(--radius-xs);
  transition: all 0.15s ease;
  flex-shrink: 0;
  padding: 2px;
}

.favorites-item:hover .favorites-item-remove {
  opacity: 0.6;
}

.favorites-item-remove:hover {
  opacity: 1;
  color: var(--danger);
  background: var(--danger-light);
}

/* === 文件树容器 === */
.section-body.drag-over-root {
  background: var(--accent-light);
  outline: 2px dashed var(--accent);
  outline-offset: -2px;
  border-radius: var(--radius-sm);
}

/* === 目录区域 === */
.toc-row {
  padding: 5px 10px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  font-size: var(--fs-12);
  color: var(--text-secondary);
  transition: all 0.15s ease;
  position: relative;
}

.toc-row:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
  transform: translateX(2px);
}

.toc-row:active {
  background: var(--bg-active);
}

.toc-text {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* === 属性区域 === */
.prop-tags {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  padding: 4px 8px;
  margin-bottom: 6px;
}

.prop-tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 8px;
  background: var(--accent-light);
  color: var(--accent);
  font-size: var(--fs-11);
  font-weight: 500;
  border-radius: var(--radius-full);
  transition: background 0.15s;
}

.prop-tag-chip:hover {
  background: color-mix(in srgb, var(--accent) 20%, transparent);
}

.prop-tag-remove {
  display: inline-flex;
  align-items: center;
  color: var(--accent);
  opacity: 0.5;
  transition: opacity 0.15s;
}

.prop-tag-remove:hover {
  opacity: 1;
}

.prop-tag-input {
  flex: 1;
  min-width: 60px;
  border: none;
  background: none;
  outline: none;
  color: var(--text-secondary);
  font-size: var(--fs-12);
  padding: 1px 2px;
}

.prop-tag-input::placeholder {
  color: var(--text-tertiary);
}

.prop-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 10px;
  font-size: var(--fs-12);
  border-radius: var(--radius-sm);
  margin: 0 4px;
  transition: background 0.15s;
}

.prop-row:hover {
  background: var(--bg-hover);
}

.prop-key {
  color: var(--text-tertiary);
  font-weight: 500;
  min-width: 50px;
  flex-shrink: 0;
  font-size: var(--fs-11);
  letter-spacing: 0.02em;
}

.prop-value {
  flex: 1;
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
  border-radius: var(--radius-xs);
  padding: 2px 6px;
  margin: 0 -6px;
  transition: all 0.15s;
}

.prop-value:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.prop-edit-input {
  flex: 1;
  border: 1.5px solid var(--accent);
  background: var(--bg-primary);
  border-radius: var(--radius-sm);
  padding: 3px 8px;
  font-size: var(--fs-12);
  color: var(--text-primary);
  outline: none;
  min-width: 0;
  box-shadow: 0 0 0 3px var(--accent-light);
}

.prop-remove-btn {
  display: inline-flex;
  align-items: center;
  color: var(--text-tertiary);
  opacity: 0;
  transition: all 0.15s ease;
  flex-shrink: 0;
  padding: 2px;
  border-radius: var(--radius-xs);
}

.prop-row:hover .prop-remove-btn {
  opacity: 0.6;
}

.prop-remove-btn:hover {
  opacity: 1;
  color: var(--danger);
  background: var(--danger-light);
}

.prop-add-btn {
  display: flex;
  align-items: center;
  gap: 5px;
  width: 100%;
  padding: 6px 10px;
  margin-top: 4px;
  font-size: var(--fs-12);
  color: var(--text-tertiary);
  transition: all 0.15s ease;
  border-radius: var(--radius-sm);
}

.prop-add-btn:hover {
  background: var(--bg-hover);
  color: var(--text-secondary);
}

.prop-add-form {
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.prop-add-input {
  border: 1.5px solid var(--border-color);
  background: var(--bg-primary);
  border-radius: var(--radius-sm);
  padding: 5px 8px;
  font-size: var(--fs-12);
  color: var(--text-primary);
  outline: none;
  transition: border-color 0.15s, box-shadow 0.15s;
}

.prop-add-input:focus {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-light);
}

.prop-add-actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}

.prop-add-confirm {
  padding: 4px 12px;
  border-radius: var(--radius-sm);
  font-size: var(--fs-12);
  font-weight: 500;
  background: var(--accent);
  color: var(--text-white);
  transition: all 0.15s ease;
}

.prop-add-confirm:hover {
  background: var(--accent-hover);
  box-shadow: 0 2px 8px var(--accent-light);
}

.prop-add-cancel {
  padding: 4px 12px;
  border-radius: var(--radius-sm);
  font-size: var(--fs-12);
  color: var(--text-secondary);
  transition: all 0.15s ease;
}

.prop-add-cancel:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

/* === 反链区域 === */
.backlink-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: all 0.15s ease;
}

.backlink-row:hover {
  background: var(--bg-hover);
  transform: translateX(2px);
}

.backlink-row-icon {
  flex-shrink: 0;
  margin-top: 2px;
  opacity: 0.4;
  transition: opacity 0.15s ease;
}

.backlink-row:hover .backlink-row-icon {
  opacity: 0.75;
}

.backlink-row-content {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.backlink-name {
  font-size: var(--fs-12);
  color: var(--text-primary);
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.backlink-context {
  font-size: var(--fs-11);
  color: var(--text-tertiary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  line-height: 1.4;
}

/* === 空状态 & 加载 === */
.pane-empty {
  padding: 16px;
  text-align: center;
  color: var(--text-tertiary);
  font-size: var(--fs-12);
  opacity: 0.7;
}

.sidebar { background:var(--bg-sidebar); border:1px solid var(--border-color-subtle); border-radius:var(--radius-lg); }
.sidebar-atmosphere { display:none; }
.sidebar-titlebar { height:var(--titlebar-height); flex:none; -webkit-app-region:drag; }
.sidebar-header { height:48px; padding:0 7px 0 10px; border-bottom:1px solid var(--border-color-subtle); -webkit-app-region:drag; }
.sidebar-header::after { display:none; }
.sidebar-header-left { display:flex;align-items:center;gap:7px;min-width:0;flex:1; }
.sidebar-brand-mark { width:25px;height:25px;display:grid;place-items:center;flex:none;border-radius:8px;background:var(--accent-light);color:var(--accent); }
.sidebar-brand-name { color:var(--text-primary);font-size:13px;font-weight:650;letter-spacing:-.03em; }
.sidebar-header-right { gap:1px; }
.sidebar-header-btn { width:23px;height:26px;color:var(--text-tertiary); }
.sidebar-header-btn:hover { background:var(--bg-hover);color:var(--accent); }
.sidebar-content { gap:8px;padding:12px 9px; }
.favorites-section,.filetree-section { border-radius:10px; }
.section-header { padding:9px 10px;font-size:11px;color:var(--text-secondary); }
.section-header:hover { background:var(--bg-hover);color:var(--text-primary); }
.section-header-icon { color:var(--text-tertiary); }
.favorites-section .section-header-icon { color:var(--warning); }
.filetree-section .section-header-icon { color:var(--accent); }
.section-actions { gap:1px; }
.section-action-btn { width:24px;height:24px;border-radius:6px;color:var(--text-tertiary); }
.section-action-btn:hover { color:var(--accent);background:var(--bg-hover); }
.file-actions-wrap { position:relative; }
.section-action-btn.active { color:var(--accent);background:var(--accent-light); }
.file-actions-menu { position:absolute;top:calc(100% + 5px);right:0;z-index:50;min-width:178px;padding:5px;border:1px solid var(--border-color);border-radius:10px;background:var(--bg-surface);box-shadow:var(--shadow-lg); }
.file-actions-menu button { display:flex;align-items:center;gap:9px;width:100%;padding:8px 9px;border-radius:7px;text-align:left;color:var(--text-secondary);font-size:11px;white-space:nowrap; }
.file-actions-menu button:hover { color:var(--text-primary);background:var(--bg-hover); }
.favorites-item { margin:2px 3px;padding:7px 9px;border:1px solid transparent;border-radius:8px; }
.favorites-item:hover { background:var(--bg-hover); }
.favorites-item.active { background:var(--accent-light);color:var(--accent); }
.favorites-item.active::before { display:none; }
.section-body { scrollbar-gutter:stable; }

.pane-loading {
  padding: 16px;
  text-align: center;
  color: var(--text-tertiary);
  font-size: var(--fs-12);
  opacity: 0.7;
}
</style>
