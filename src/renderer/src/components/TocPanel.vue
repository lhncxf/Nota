<template>
  <div class="toc-panel">
    <div class="toc-header">
      <span class="toc-title">
        <Icon icon="lucide:list-tree" width="14" height="14" />
        大纲
      </span>
      <button class="toc-close" title="关闭" @click="emit('close')">
        <Icon icon="lucide:x" width="13" height="13" />
      </button>
    </div>
    <div class="toc-list">
      <div
        v-for="(item, i) in tocStore.items"
        :key="i"
        class="toc-item"
        :style="{ paddingLeft: (item.depth - 1) * 13 + 14 + 'px' }"
        :title="item.text"
        @click="emit('jump', item.line)"
      >
        {{ item.text }}
      </div>
      <div v-if="tocStore.items.length === 0" class="toc-empty">当前笔记没有标题</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { useTocStore } from '@/stores/toc'

const emit = defineEmits<{
  jump: [line: number]
  close: []
}>()

const tocStore = useTocStore()
</script>

<style scoped>
.toc-panel {
  position: absolute;
  top: 44px;
  right: 14px;
  z-index: var(--z-context-popup, 60);
  width: 260px;
  max-height: 60vh;
  display: flex;
  flex-direction: column;
  background: var(--bg-primary);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-lg);
  overflow: hidden;
}

.toc-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 9px 10px 9px 14px;
  border-bottom: 1px solid var(--border-color-subtle);
  flex-shrink: 0;
}

.toc-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: var(--fs-13);
  font-weight: 600;
  color: var(--text-secondary);
}

.toc-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: var(--radius-sm);
  color: var(--text-tertiary);
  transition: all 0.15s;
}

.toc-close:hover {
  color: var(--text-primary);
  background: var(--bg-hover);
}

.toc-list {
  overflow-y: auto;
  padding: 6px 0;
}

.toc-item {
  padding: 4px 14px;
  font-size: var(--fs-13);
  color: var(--text-secondary);
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  border-left: 2px solid transparent;
  transition: all 0.12s;
}

.toc-item:hover {
  color: var(--accent);
  background: var(--bg-hover);
  border-left-color: var(--accent);
}

.toc-empty {
  padding: 18px 14px;
  font-size: var(--fs-13);
  color: var(--text-tertiary);
  text-align: center;
}
</style>
