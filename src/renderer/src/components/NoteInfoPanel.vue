<template>
  <div class="note-info-panel">
    <div class="nip-header">
      <div class="nip-tabs">
        <button :class="{ active: panel === 'outline' }" @click="panel = 'outline'">
          <Icon icon="lucide:list-tree" width="12" height="12" />大纲
        </button>
        <button :class="{ active: panel === 'props' }" @click="panel = 'props'">
          <Icon icon="lucide:tags" width="12" height="12" />属性
        </button>
        <button :class="{ active: panel === 'backlinks' }" @click="openBacklinks">
          <Icon icon="lucide:milestone" width="12" height="12" />反链
        </button>
      </div>
      <button class="nip-close" title="关闭" @click="emit('close')">
        <Icon icon="lucide:x" width="13" height="13" />
      </button>
    </div>

    <div class="nip-body">
      <!-- 大纲 -->
      <div v-if="panel === 'outline'" class="nip-list">
        <div
          v-for="(item, i) in tocStore.items"
          :key="i"
          class="nip-toc-item"
          :style="{ paddingLeft: (item.depth - 1) * 13 + 14 + 'px' }"
          :title="item.text"
          @click="emit('jump', item.line)"
        >
          {{ item.text }}
        </div>
        <div v-if="tocStore.items.length === 0" class="nip-empty">当前笔记没有标题</div>
      </div>

      <!-- 属性（与属性条共享 propStore，改动自动写回当前笔记） -->
      <div v-else-if="panel === 'props'" class="nip-props">
        <div v-for="f in fieldList" :key="f.key" class="nip-prop-row">
          <template v-if="editingKey !== f.key">
            <span class="nip-prop-key">{{ f.key }}</span>
            <span class="nip-prop-value" :title="displayValue(f.value)">{{ displayValue(f.value) || '—' }}</span>
            <button class="nip-prop-btn" title="编辑" @click="startEdit(f.key)"><Icon icon="lucide:pencil" width="12" height="12" /></button>
            <button class="nip-prop-btn" title="删除" @click="removeField(f.key)"><Icon icon="lucide:trash-2" width="12" height="12" /></button>
          </template>
          <template v-else>
            <input v-model="editKeyText" class="nip-prop-input nip-prop-input-key" @keydown.enter="commitEdit" @keydown.esc="cancelEdit" />
            <input v-model="editValueText" class="nip-prop-input" @keydown.enter="commitEdit" @keydown.esc="cancelEdit" />
            <button class="nip-prop-btn nip-prop-btn-ok" title="确定" @click="commitEdit"><Icon icon="lucide:check" width="12" height="12" /></button>
            <button class="nip-prop-btn" title="取消" @click="cancelEdit"><Icon icon="lucide:x" width="12" height="12" /></button>
          </template>
        </div>
        <div v-if="adding" class="nip-prop-row">
          <input ref="newKeyInputRef" v-model="newKeyText" class="nip-prop-input nip-prop-input-key" placeholder="字段名" @keydown.enter="commitAdd" @keydown.esc="cancelAdd" />
          <input v-model="newValueText" class="nip-prop-input" placeholder="值（逗号分隔为数组）" @keydown.enter="commitAdd" @keydown.esc="cancelAdd" />
          <button class="nip-prop-btn nip-prop-btn-ok" title="确定" @click="commitAdd"><Icon icon="lucide:check" width="12" height="12" /></button>
          <button class="nip-prop-btn" title="取消" @click="cancelAdd"><Icon icon="lucide:x" width="12" height="12" /></button>
        </div>
        <button v-else class="nip-prop-add-btn" @click="startAdd">
          <Icon icon="lucide:plus" width="12" height="12" />添加属性
        </button>
      </div>

      <!-- 反链 -->
      <div v-else class="nip-list">
        <button v-for="b in backlinkStore.items" :key="b.path" class="nip-backlink" :title="b.path" @click="openBacklink(b)">
          <span class="nip-backlink-name"><Icon icon="lucide:file-text" width="12" height="12" />{{ b.name }}</span>
          <span v-if="b.context" class="nip-backlink-context">{{ b.context }}</span>
        </button>
        <div v-if="backlinkStore.loading" class="nip-empty">正在扫描反向链接…</div>
        <div v-else-if="backlinkStore.items.length === 0" class="nip-empty">
          还没有笔记链接到当前笔记。
          <span class="nip-empty-hint">在其他笔记里用 [文本](相对路径.md) 链接它，这里就会出现记录。</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, nextTick, watch } from 'vue'
import { Icon } from '@iconify/vue'
import { useTocStore } from '@/stores/toc'
import { usePropStore } from '@/stores/properties'
import { useBacklinkStore } from '@/stores/backlinks'
import { useTabStore } from '@/stores/tabs'
import { displayValue, parseValue } from '@/utils/prop-value'
import type { BacklinkItem } from '@/stores/backlinks'

const emit = defineEmits<{
  jump: [line: number]
  close: []
}>()

const tocStore = useTocStore()
const propStore = usePropStore()
const backlinkStore = useBacklinkStore()
const tabStore = useTabStore()

const panel = ref<'outline' | 'props' | 'backlinks'>('outline')

const fieldList = computed(() =>
  Object.entries(propStore.fields).map(([key, value]) => ({ key, value }))
)

/* ── 属性编辑（改动经 propStore → Editor.vue 深度 watcher → 防抖保存写回当前笔记） ── */
const adding = ref(false)
const newKeyText = ref('')
const newValueText = ref('')
const newKeyInputRef = ref<HTMLInputElement | null>(null)
const editingKey = ref<string | null>(null)
const editKeyText = ref('')
const editValueText = ref('')

async function startAdd() {
  adding.value = true
  newKeyText.value = ''
  newValueText.value = ''
  await nextTick()
  newKeyInputRef.value?.focus()
}

function commitAdd() {
  const key = newKeyText.value.trim()
  if (!key) return
  propStore.set(key, parseValue(newValueText.value, undefined))
  adding.value = false
}

function cancelAdd() {
  adding.value = false
}

function startEdit(key: string) {
  editingKey.value = key
  editKeyText.value = key
  editValueText.value = displayValue(propStore.fields[key])
}

function commitEdit() {
  const original = editingKey.value
  if (!original) return
  const previous = propStore.fields[original]
  const newKey = editKeyText.value.trim()
  if (!newKey) {
    cancelEdit()
    return
  }
  if (newKey !== original) propStore.remove(original)
  propStore.set(newKey, parseValue(editValueText.value, previous))
  editingKey.value = null
}

function cancelEdit() {
  editingKey.value = null
}

function removeField(key: string) {
  propStore.remove(key)
}

/* ── 反链 ── */

function openBacklinks() {
  panel.value = 'backlinks'
  rescan()
}

function rescan() {
  if (propStore.notePath) backlinkStore.scan(propStore.notePath)
}

function openBacklink(b: BacklinkItem) {
  tabStore.openTab(b.path, b.name)
}

/** 切换笔记或重新打开面板时刷新反链（打开面板即 scan 一次，保持结果新鲜） */
watch(() => propStore.notePath, () => {
  if (panel.value === 'backlinks') rescan()
})
</script>

<style scoped>
.note-info-panel {
  position: absolute;
  top: 44px;
  right: 14px;
  z-index: var(--z-context-popup, 60);
  width: 280px;
  max-height: 62vh;
  display: flex;
  flex-direction: column;
  background: var(--bg-primary);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-lg);
  overflow: hidden;
}

.nip-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 8px 7px 10px;
  border-bottom: 1px solid var(--border-color-subtle);
  flex-shrink: 0;
}

.nip-tabs {
  display: flex;
  gap: 2px;
}

.nip-tabs button {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border-radius: var(--radius-sm);
  color: var(--text-tertiary);
  font-size: var(--fs-12);
  transition: background .12s, color .12s;
}

.nip-tabs button:hover { color: var(--text-primary); background: var(--bg-hover); }
.nip-tabs button.active { color: var(--accent); background: var(--accent-light); font-weight: 600; }

.nip-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: var(--radius-sm);
  color: var(--text-tertiary);
  transition: all 0.15s;
}

.nip-close:hover { color: var(--text-primary); background: var(--bg-hover); }

.nip-body { overflow-y: auto; min-height: 0; }

/* 大纲 */
.nip-list { padding: 6px 0; }
.nip-toc-item {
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
.nip-toc-item:hover { color: var(--accent); background: var(--bg-hover); border-left-color: var(--accent); }

/* 反链 */
.nip-backlink {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 3px;
  padding: 7px 14px;
  text-align: left;
  border-left: 2px solid transparent;
  transition: background .12s, border-color .12s;
}
.nip-backlink:hover { background: var(--bg-hover); border-left-color: var(--accent); }
.nip-backlink-name { display: flex; align-items: center; gap: 6px; color: var(--text-primary); font-size: var(--fs-12); font-weight: 500; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nip-backlink-name svg { flex: none; color: var(--text-tertiary); }
.nip-backlink-context { color: var(--text-tertiary); font-size: 10px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* 属性 */
.nip-props { padding: 8px 10px 10px; display: flex; flex-direction: column; gap: 4px; }
.nip-prop-row { display: flex; align-items: center; gap: 4px; }
.nip-prop-key { flex: none; max-width: 84px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text-tertiary); font: 10px var(--font-code); }
.nip-prop-value { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text-primary); font-size: var(--fs-12); }
.nip-prop-input { flex: 1; min-width: 0; height: 24px; padding: 0 7px; border: 1px solid var(--border-color); border-radius: var(--radius-sm); outline: none; background: var(--bg-surface); color: var(--text-primary); font-size: var(--fs-12); transition: border-color .15s; }
.nip-prop-input:focus { border-color: var(--accent); }
.nip-prop-input-key { flex: 0 0 76px; font: 11px var(--font-code); }
.nip-prop-btn { width: 22px; height: 22px; display: grid; place-items: center; flex: none; border-radius: var(--radius-sm); color: var(--text-tertiary); transition: background .12s, color .12s; }
.nip-prop-btn:hover { background: var(--bg-hover); color: var(--text-primary); }
.nip-prop-btn-ok:hover { color: var(--accent); }
.nip-prop-add-btn { display: inline-flex; align-items: center; gap: 5px; align-self: flex-start; margin-top: 2px; padding: 4px 10px; border: 1px dashed var(--border-color); border-radius: var(--radius-sm); color: var(--text-tertiary); font-size: var(--fs-12); transition: color .12s, border-color .12s, background .12s; }
.nip-prop-add-btn:hover { color: var(--accent); border-color: var(--accent); background: var(--bg-hover); }

/* 空态 */
.nip-empty { padding: 18px 14px; color: var(--text-tertiary); font-size: var(--fs-12); text-align: center; line-height: 1.8; }
.nip-empty-hint { display: block; font-size: 10px; color: var(--text-tertiary); opacity: .8; }
</style>
