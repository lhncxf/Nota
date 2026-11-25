<template>
  <div class="modal-overlay modal-overlay--top" style="--modal-z:200" @click.self="close">
    <div class="modal-panel modal-panel--scroll quick-open-dialog">
      <div class="quick-open-header">
        <div class="quick-open-input-wrapper">
          <Icon icon="lucide:file-text" width="16" height="16" class="quick-open-input-icon" />
          <input
            ref="inputRef"
            v-model="query"
            placeholder="输入文件名快速打开..."
            class="input quick-open-input"
            @keydown.escape="close"
            @keydown.enter="openSelected"
            @keydown.up.prevent="selectedIndex = Math.max(0, selectedIndex - 1)"
            @keydown.down.prevent="selectedIndex = Math.min(filtered.length - 1, selectedIndex + 1)"
          />
        </div>
      </div>
      <div v-if="filtered.length" class="quick-open-results">
        <div
          v-for="(file, i) in filtered"
          :key="file.path"
          class="quick-open-item"
          :class="{ active: i === selectedIndex }"
          @click="openFile(file)"
          @mouseenter="selectedIndex = i"
        >
          <Icon icon="lucide:file-text" width="14" height="14" />
          <span class="item-name">{{ file.name }}</span>
          <span class="item-path">{{ file.path.replace(/\.md$/, '').replace(/\/[^/]*$/, '') }}</span>
        </div>
      </div>
      <div v-else-if="query" class="quick-open-empty">无匹配文件</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, nextTick } from 'vue'
import { Icon } from '@iconify/vue'
import { useFileStore } from '@/stores/files'
import { useTabStore } from '@/stores/tabs'
import type { FileNode } from '@/types'

const emit = defineEmits<{ close: [] }>()

const fileStore = useFileStore()
const tabStore = useTabStore()
const inputRef = ref<HTMLInputElement | null>(null)
const query = ref('')
const selectedIndex = ref(0)

const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return fileStore.allFiles.slice(0, 50)
  return fileStore.allFiles.filter((f) => {
    const name = f.name.toLowerCase()
    const path = f.path.toLowerCase()
    if (name.includes(q) || path.includes(q)) return true
    let qi = 0
    for (const ch of path) {
      if (ch === q[qi]) qi++
      if (qi === q.length) return true
    }
    return false
  }).slice(0, 50)
})

function openFile(file: FileNode) {
  tabStore.openTab(file.path, file.name)
  close()
}

function openSelected() {
  if (filtered.value[selectedIndex.value]) {
    openFile(filtered.value[selectedIndex.value])
  }
}

function close() {
  emit('close')
}

onMounted(async () => {
  await nextTick()
  inputRef.value?.focus()
})
</script>

<style scoped>


.quick-open-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border-color);
}

.quick-open-icon {
  color: var(--text-tertiary);
  flex-shrink: 0;
}

.quick-open-input {
  flex: 1;
  border: none;
  background: none;
  outline: none;
  color: var(--text-primary);
  font-size: var(--fs-14);
}

.quick-open-input::placeholder {
  color: var(--text-tertiary);
}

.quick-open-results {
  overflow-y: auto;
  max-height: 340px;
}

.quick-open-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  cursor: pointer;
  font-size: var(--fs-14);
  color: var(--text-primary);
  transition: background 0.1s;
}

.quick-open-item.active {
  background: var(--bg-hover);
}

.item-name {
  flex-shrink: 0;
}

.item-path {
  color: var(--text-tertiary);
  font-size: var(--fs-12);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.quick-open-empty {
  padding: 24px;
  text-align: center;
  color: var(--text-tertiary);
  font-size: var(--fs-14);
}

.quick-open-dialog { width:min(620px,calc(100vw - 32px));max-height:min(58vh,500px);border-radius:14px; }
.quick-open-header { padding:14px 17px; }
.quick-open-item { min-height:42px;padding:9px 17px;border-bottom:1px solid var(--border-color-subtle); }
.quick-open-item.active { background:var(--accent-light);color:var(--accent); }
.item-name { overflow:hidden;text-overflow:ellipsis;white-space:nowrap; }
@media (max-width:600px) { .quick-open-dialog { width:calc(100vw - 20px); } }
</style>
