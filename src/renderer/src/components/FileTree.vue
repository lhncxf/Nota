<template>
  <div class="file-tree">
    <div v-for="node in nodes" :key="node.path" class="tree-item">
      <div
        class="tree-row"
        :data-path="node.path"
        :class="{
          active: isSelected(node.path),
          'drag-over': dragOverPath === node.path && node.type === 'folder' && dragSourcePath !== node.path,
          'drag-source': dragSourcePath === node.path
        }"
        :style="{ paddingLeft: `${depth * 16 + 8}px` }"
        draggable="true"
        @click="handleClick(node)"
        @contextmenu.prevent="handleContext($event, node)"
        @dragstart="handleDragStart($event, node)"
        @dragover="handleDragOver($event, node)"
        @dragleave="handleDragLeave"
        @drop="handleDrop($event, node)"
      >
        <template v-if="node.type === 'folder'">
          <Icon icon="lucide:book" width="16" height="16" class="folder-icon" :class="{ expanded: isExpanded(node.path) }" />
        </template>
        <Icon v-else icon="lucide:file-type" width="16" height="16" class="file-icon" />
        <span v-if="renamingNode?.path !== node.path" class="tree-name">{{ node.name }}</span>
        <input
          v-else
          ref="renameInputRef"
          v-model="renameValue"
          class="tree-rename-input"
          @keydown.enter="confirmRename(node)"
          @keydown.escape="cancelRename"
          @blur="confirmRename(node)"
        />
        <Icon v-if="lockStore.isDirectlyLocked(node.path)" icon="lucide:lock" width="12" height="12" class="lock-icon" />
        <Icon v-if="node.type === 'file' && settingsStore.isFavorite(node.path)" icon="lucide:star" width="12" height="12" class="favorite-icon" />
      </div>
      <div v-if="node.type === 'folder' && isExpanded(node.path)" class="tree-children">
        <FileTree
          :nodes="node.children || []"
          :depth="depth + 1"
          @select="(p: string, n: string) => $emit('select', p, n)"
          @new-note-in="(p: string) => $emit('new-note-in', p)"
        />
      </div>
    </div>

    <Teleport to="body">
      <div v-if="contextMenu.visible" class="context-menu-overlay" @click="closeContext" @contextmenu.prevent="closeContext">
        <div class="context-menu" :style="menuPosition">
          <template v-if="contextMenu.node?.type === 'folder'">
            <button class="context-item" @click="createNoteIn">
              <Icon icon="lucide:file-plus" width="14" height="14" />
              新建笔记
            </button>
            <button class="context-item" @click="createFolderIn">
              <Icon icon="lucide:book-plus" width="14" height="14" />
              新建笔记本
            </button>
            <div class="context-divider"></div>
          </template>
          <button class="context-item" @click="handleCopy">
            <Icon icon="lucide:copy" width="14" height="14" />
            复制
          </button>
          <button class="context-item" @click="startRename">
            <Icon icon="lucide:pencil" width="14" height="14" />
            重命名
          </button>
          <div class="context-divider"></div>
          <button class="context-item" @click="handleToggleLock">
            <Icon v-if="lockStore.isDirectlyLocked(contextMenu.node?.path || '')" icon="lucide:lock" width="14" height="14" />
            <Icon v-else icon="lucide:lock-open-variant-outline" width="14" height="14" />
            {{ lockStore.isDirectlyLocked(contextMenu.node?.path || '') ? '解锁' : '锁定' }}
          </button>
          <div class="context-divider"></div>
          <template v-if="contextMenu.node?.type === 'file'">
            <button class="context-item" @click="handleToggleFavorite">
              <Icon :icon="settingsStore.isFavorite(contextMenu.node?.path || '') ? 'lucide:star-off' : 'lucide:star'" width="14" height="14" />
              {{ settingsStore.isFavorite(contextMenu.node?.path || '') ? '取消收藏' : '收藏' }}
            </button>
            <div class="context-divider"></div>
          </template>
          <button class="context-item" @click="openInFinder">
            <Icon icon="lucide:folder" width="14" height="14" />
            在 Finder 中打开
          </button>
          <div class="context-divider"></div>
          <button class="context-item danger" @click="handleDelete">
              <Icon icon="lucide:trash-2" width="14" height="14" />
              删除
            </button>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, nextTick } from 'vue'
import { Icon } from '@iconify/vue'
import type { FileNode } from '@/types'
import { useFileStore } from '@/stores/files'
import { useTabStore } from '@/stores/tabs'
import { useLockStore } from '@/stores/lock'
import { useSettingsStore } from '@/stores/settings'
import { showToast } from '@/utils/toast'
import { confirm as confirmDialog } from '@/utils/dialog'
import { requestPasswordModal } from '@/composables/usePasswordModal'

defineProps<{
  nodes: FileNode[]
  depth: number
}>()

const emit = defineEmits<{
  select: [path: string, name: string]
  'new-note-in': [folderPath: string]
}>()

const fileStore = useFileStore()
const tabStore = useTabStore()
const lockStore = useLockStore()
const settingsStore = useSettingsStore()

const contextMenu = ref<{ visible: boolean; x: number; y: number; node: FileNode | null }>({
  visible: false,
  x: 0,
  y: 0,
  node: null
})

const menuPosition = computed(() => {
  const maxRight = window.innerWidth - 180
  const maxBottom = window.innerHeight - 280
  return {
    left: `${Math.min(contextMenu.value.x, maxRight)}px`,
    top: `${Math.min(contextMenu.value.y, maxBottom)}px`
  }
})

const renamingNode = ref<FileNode | null>(null)
const renameValue = ref('')
const renameInputRef = ref<HTMLInputElement | null>(null)
let renamingGuard = false

const dragSourcePath = ref<string | null>(null)
const dragOverPath = ref<string | null>(null)

function isExpanded(path: string): boolean {
  return fileStore.isExpanded(path)
}

function isSelected(path: string): boolean {
  return tabStore.activeTab?.path === path
}

function handleClick(node: FileNode) {
  if (node.type === 'folder') {
    fileStore.toggleFolder(node.path)
  } else {
    tabStore.openTab(node.path, node.name)
  }
}

function handleContext(e: MouseEvent, node: FileNode) {
  contextMenu.value = { visible: true, x: e.clientX, y: e.clientY, node }
}

function closeContext() {
  contextMenu.value.visible = false
}

function startRename() {
  const node = contextMenu.value.node
  if (!node) return
  closeContext()
  renamingNode.value = node
  renameValue.value = node.name
  nextTick(() => {
    const input = renameInputRef.value
    if (input) {
      input.focus()
      input.select()
    }
  })
}

async function confirmRename(node: FileNode) {
  if (renamingGuard) return
  renamingGuard = true
  if (!renamingNode.value || !renameValue.value.trim()) {
    cancelRename()
    renamingGuard = false
    return
  }
  const newName = renameValue.value.trim()
  if (newName !== node.name) {
    const newPath = await fileStore.renameItem(node.path, newName)
    if (newPath && newPath !== node.path) {
      tabStore.updateTabsPath(node.path, newPath)
      lockStore.updateLocksPath(node.path, newPath)
      settingsStore.updateFavoritesPath(node.path, newPath)
    }
  }
  renamingNode.value = null
  renameValue.value = ''
  renamingGuard = false
  if (newName !== node.name) showToast('已重命名', 'success')
}

function cancelRename() {
  renamingNode.value = null
  renameValue.value = ''
}

async function createNoteIn() {
  const node = contextMenu.value.node
  if (!node || node.type !== 'folder') return
  closeContext()
  emit('new-note-in', node.path)
}

async function createFolderIn() {
  const node = contextMenu.value.node
  if (!node || node.type !== 'folder') return
  closeContext()

  const name = `新建笔记本 ${Date.now()}`
  await fileStore.createFolder(node.path, name)
  fileStore.toggleFolder(node.path)
}

async function handleCopy() {
  const node = contextMenu.value.node
  if (!node) return
  closeContext()

  const parentDir = node.path.includes('/') ? node.path.substring(0, node.path.lastIndexOf('/')) : ''
  await fileStore.copyItem(node.path, parentDir)
}

async function handleToggleLock() {
  const node = contextMenu.value.node
  if (!node) return
  closeContext()

  const isLocked = lockStore.isDirectlyLocked(node.path)

  if (isLocked) {
    try {
      const openPw = await requestPasswordModal('verify')
      const valid = await lockStore.verifyPassword(openPw)
      if (valid) {
        await lockStore.unlockItem(node.path)
        showToast('已解锁', 'success')
      } else {
        showToast('密码错误', 'error')
      }
    } catch { /* cancelled */ }
  } else {
    const hasPw = await lockStore.hasPassword()
    if (!hasPw) {
      try {
        const newPw = await requestPasswordModal('set')
        await lockStore.setPassword(newPw)
        await lockStore.lockItem(node.path)
        showToast('已锁定', 'success')
      } catch { /* cancelled */ }
    } else {
      try {
        const openPw = await requestPasswordModal('verify')
        const valid = await lockStore.verifyPassword(openPw)
        if (valid) {
          await lockStore.lockItem(node.path)
          showToast('已锁定', 'success')
        } else {
          showToast('密码错误', 'error')
        }
      } catch { /* cancelled */ }
    }
  }
}

function handleToggleFavorite() {
  const node = contextMenu.value.node
  if (!node || node.type !== 'file') return
  closeContext()
  const isFav = settingsStore.isFavorite(node.path)
  settingsStore.toggleFavorite(node.path)
  showToast(isFav ? '已取消收藏' : '已收藏', 'success')
}

async function handleDelete() {
  const node = contextMenu.value.node
  if (!node) return
  closeContext()

  const confirmed = await confirmDialog(
    node.type === 'folder'
      ? `确定删除文件夹「${node.name}」及其所有内容？`
      : `确定删除笔记「${node.name}」？`
  )
  if (!confirmed) return

  await fileStore.deleteItem(node.path)
  tabStore.removeTabsByPath(node.path)
  const removed = settingsStore.favorites.filter(p => !p.startsWith(node.path))
  if (removed.length !== settingsStore.favorites.length) {
    settingsStore.favorites.splice(0, settingsStore.favorites.length, ...removed)
    settingsStore.save({ favorites: [...removed] } as Partial<import('@/types').AppSettings>)
  }
}

async function openInFinder() {
  const node = contextMenu.value.node
  if (!node) return
  closeContext()
  try {
    await window.api.shell.openInFinder(node.path)
  } catch {
    showToast('打开 Finder 失败', 'error')
  }
}

function handleDragStart(e: DragEvent, node: FileNode) {
  dragSourcePath.value = node.path
  e.dataTransfer!.effectAllowed = 'move'
  e.dataTransfer!.setData('text/plain', node.path)
}

function handleDragOver(e: DragEvent, node: FileNode) {
  if (node.type !== 'folder' || node.path === dragSourcePath.value) return
  if (dragSourcePath.value && node.path.startsWith(dragSourcePath.value + '/')) return
  e.preventDefault()
  e.dataTransfer!.dropEffect = 'move'
  dragOverPath.value = node.path
}

function handleDragLeave() {
  dragOverPath.value = null
}

async function handleDrop(e: DragEvent, node: FileNode) {
  e.preventDefault()
  dragOverPath.value = null

  const srcPath = e.dataTransfer!.getData('text/plain')
  if (!srcPath || node.type !== 'folder') return
  if (srcPath === node.path) return
  if (node.path.startsWith(srcPath + '/')) return

  const actualNewPath = await fileStore.moveItem(srcPath, node.path)
  if (actualNewPath !== null) {
    tabStore.updateTabsPath(srcPath, actualNewPath)
    settingsStore.updateFavoritesPath(srcPath, actualNewPath)
    fileStore.toggleFolder(node.path)
  }

  dragSourcePath.value = null
}
</script>

<style scoped>
/* ═══════════════════════════════════════════════════════════
   文件树 — 现代重构
   ═══════════════════════════════════════════════════════════ */

/* === 树行 === */
.tree-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  margin: 1px 4px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  user-select: none;
  font-size: var(--fs-13);
  color: var(--text-primary);
  position: relative;
  transition: background 0.12s ease, color 0.12s ease;
}

.tree-row:hover {
  background: var(--bg-hover);
}

.tree-row:active {
  background: var(--bg-active);
}

/* 选中态 — 左侧强调条 + 柔和底色 */
.tree-row.active {
  background: var(--accent-light);
  color: var(--text-primary);
  font-weight: 500;
}

.tree-row.active::before {
  content: '';
  position: absolute;
  left: 0;
  top: 3px;
  bottom: 3px;
  width: 3px;
  background: var(--accent);
  border-radius: 0 3px 3px 0;
}

/* 拖拽悬停态 */
.tree-row.drag-over {
  background: var(--accent-light);
  outline: 2px dashed var(--accent);
  outline-offset: -2px;
}

.tree-row.drag-source {
  opacity: 0.35;
}

/* === 图标 === */
.folder-icon {
  transition: color 0.15s ease, transform 0.15s ease;
  color: var(--text-tertiary);
  flex-shrink: 0;
  opacity: 0.7;
}

.tree-row:hover .folder-icon {
  opacity: 0.9;
}

.folder-icon.expanded {
  color: var(--accent);
  opacity: 0.85;
}

.file-icon {
  color: var(--text-tertiary);
  flex-shrink: 0;
  opacity: 0.6;
  transition: opacity 0.15s ease;
}

.tree-row:hover .file-icon {
  opacity: 0.85;
}

.tree-row.active .file-icon,
.tree-row.active .folder-icon {
  color: var(--accent);
  opacity: 0.8;
}

/* === 文件名 === */
.tree-name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* === 行内重命名 === */
.tree-rename-input {
  flex: 1;
  min-width: 0;
  padding: 2px 6px;
  border: 1.5px solid var(--accent);
  border-radius: var(--radius-sm);
  background: var(--bg-primary);
  color: var(--text-primary);
  font-size: var(--fs-13);
  outline: none;
  box-shadow: 0 0 0 3px var(--accent-light);
}

/* === 锁图标 === */
.lock-icon {
  color: var(--text-tertiary);
  flex-shrink: 0;
  opacity: 0.5;
}

.tree-row.active .lock-icon {
  color: var(--accent);
  opacity: 0.7;
}

.tree-row { min-height:29px;padding:5px 9px;margin:1px 3px;border-radius:7px;font-size:12px; }
.tree-row.active { background:var(--accent-light);color:var(--accent); }
.tree-row.active::before { display:none; }
.folder-icon,.file-icon { opacity:.72; }
.tree-row:hover .folder-icon,.tree-row:hover .file-icon { opacity:1; }
.tree-name { font-size:12px; }

/* === 收藏星标 === */
.favorite-icon {
  color: var(--color-yellow);
  flex-shrink: 0;
  opacity: 0.8;
  transition: opacity 0.15s ease;
}

.tree-row:hover .favorite-icon {
  opacity: 1;
}

.tree-row.active .favorite-icon {
  opacity: 1;
}

/* === 右键菜单 === */
.context-menu-overlay {
  position: fixed;
  inset: 0;
  z-index: 999;
}

.context-menu {
  position: fixed;
  min-width: 170px;
  background: var(--bg-primary);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-lg);
  padding: 6px;
  z-index: 1000;
  backdrop-filter: blur(12px);
  animation: contextSlideIn 0.15s cubic-bezier(0.16, 1, 0.3, 1);
}

@keyframes contextSlideIn {
  from {
    opacity: 0;
    transform: scale(0.95) translateY(-4px);
  }
  to {
    opacity: 1;
    transform: scale(1) translateY(0);
  }
}

.context-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 7px 10px;
  font-size: var(--fs-13);
  color: var(--text-primary);
  border-radius: var(--radius-sm);
  transition: background 0.1s ease;
}

.context-item:hover {
  background: var(--bg-hover);
}

.context-item:active {
  background: var(--bg-active);
}

.context-item.danger {
  color: var(--danger);
}

.context-item.danger:hover {
  background: var(--danger-light);
}

.context-divider {
  height: 1px;
  background: var(--border-color-subtle);
  margin: 4px 8px;
}
</style>
