<template>
  <div class="modal-overlay" style="--modal-z:200" @click.self="$emit('close')">
    <div class="modal-panel modal-panel--scroll trash-dialog">
      <div class="trash-header">
        <div class="trash-header-left">
          <Icon icon="lucide:trash-2" width="16" height="16" />
          <span class="trash-title">回收站</span>
          <span v-if="items.length" class="trash-count">{{ items.length }} 项</span>
        </div>
        <div class="trash-header-right">
          <button v-if="items.length" class="trash-action danger" @click="handleClear">清空</button>
          <button class="trash-action" @click="$emit('close')">
            <Icon icon="lucide:x" width="14" height="14" />
          </button>
        </div>
      </div>

      <div class="trash-body">
        <div v-if="loading" class="trash-empty">加载中...</div>
        <div v-else-if="items.length === 0" class="trash-empty">回收站为空</div>
        <div v-else class="trash-list">
          <div v-for="item in items" :key="item.name" class="trash-item">
            <Icon :icon="item.isFolder ? 'lucide:folder' : 'lucide:file-text'" width="16" height="16" class="trash-item-icon" />
            <div class="trash-item-info">
              <div class="trash-item-name">{{ displayName(item) }}</div>
              <div class="trash-item-meta">{{ formatTime(item.deletedAt) }} · {{ item.originalPath }}</div>
            </div>
            <div class="trash-item-actions">
              <button class="trash-item-btn" @click="handleRestore(item)">恢复</button>
              <button class="trash-item-btn danger" @click="handleDelete(item)">删除</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { Icon } from '@iconify/vue'
import { confirm as confirmDialog } from '@/utils/dialog'
import { showToast } from '@/utils/toast'

interface TrashItem {
  name: string
  originalPath: string
  deletedAt: number
  isFolder: boolean
}

const emit = defineEmits<{ close: []; restored: [] }>()

const items = ref<TrashItem[]>([])
const loading = ref(true)

function displayName(item: TrashItem): string {
  const idx = item.originalPath.lastIndexOf('/')
  return idx >= 0 ? item.originalPath.slice(idx + 1) : item.originalPath
}

function formatTime(ts: number): string {
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

async function loadItems() {
  loading.value = true
  try {
    items.value = await window.api.trash.list()
  } catch {
    items.value = []
  } finally {
    loading.value = false
  }
}

async function handleRestore(item: TrashItem) {
  const ok = await window.api.trash.restore(item.name)
  if (ok) {
    showToast('已恢复', 'success')
    emit('restored')
    await loadItems()
  } else {
    showToast('恢复失败，原位置可能已存在同名文件', 'error')
  }
}

async function handleDelete(item: TrashItem) {
  const confirmed = await confirmDialog('确认彻底删除？此操作不可撤销。')
  if (!confirmed) return
  await window.api.trash.delete(item.name)
  showToast('已彻底删除', 'success')
  await loadItems()
}

async function handleClear() {
  const confirmed = await confirmDialog('确认清空回收站？所有文件将被彻底删除，此操作不可撤销。')
  if (!confirmed) return
  await window.api.trash.clear()
  showToast('回收站已清空', 'success')
  await loadItems()
}

onMounted(loadItems)
</script>

<style scoped>
.trash-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 18px;
  border-bottom: 1px solid var(--border-color);
  flex-shrink: 0;
}

.trash-header-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.trash-title {
  font-size: var(--fs-14);
  font-weight: 600;
}

.trash-count {
  font-size: var(--fs-12);
  color: var(--text-tertiary);
}

.trash-header-right {
  display: flex;
  align-items: center;
  gap: 6px;
}

.trash-action {
  padding: 4px 10px;
  font-size: var(--fs-12);
  border-radius: var(--radius-sm);
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  gap: 4px;
}

.trash-action:hover {
  background: var(--bg-hover);
}

.trash-action.danger {
  color: var(--danger);
}

.trash-action.danger:hover {
  background: var(--danger-light);
}

.trash-body {
  flex: 1;
  overflow-y: auto;
  padding: 12px 0;
}

.trash-empty {
  padding: 32px;
  text-align: center;
  font-size: var(--fs-14);
  color: var(--text-tertiary);
}

.trash-list {
  display: flex;
  flex-direction: column;
}

.trash-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 18px;
  transition: background 0.1s;
}

.trash-item:hover {
  background: var(--bg-hover);
}

.trash-item-icon {
  flex-shrink: 0;
  color: var(--text-tertiary);
}

.trash-item-info {
  flex: 1;
  min-width: 0;
}

.trash-item-name {
  font-size: var(--fs-14);
  font-weight: 500;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.trash-item-meta {
  font-size: var(--fs-12);
  color: var(--text-tertiary);
  margin-top: 1px;
}

.trash-item-actions {
  display: flex;
  gap: 4px;
}

.trash-item-btn {
  padding: 3px 8px;
  font-size: var(--fs-12);
  border-radius: var(--radius-sm);
  color: var(--text-secondary);
}

.trash-item-btn:hover {
  background: var(--accent-light);
  color: var(--accent);
}

.trash-item-btn.danger:hover {
  background: var(--danger-light);
  color: var(--danger);
}

.trash-dialog { width:min(760px,calc(100vw - 40px));max-height:min(760px,82vh); }
.trash-header { padding:18px 22px; }
.trash-body { padding:8px 16px 16px; }
.trash-item { display:flex;align-items:center;gap:13px;padding:13px 10px;border-bottom:1px solid var(--border-color-subtle); }
.trash-item:hover { background:var(--bg-hover);border-radius:9px; }
.trash-item-icon { width:34px;height:34px;display:grid;place-items:center;padding:9px;border:1px solid var(--border-color);border-radius:9px;color:var(--accent); }
.trash-item-name { font-size:12px; }
.trash-item-meta { margin-top:4px;font-size:10px; }
@media (max-width:600px) { .trash-dialog { width:calc(100vw - 24px); } }
</style>
