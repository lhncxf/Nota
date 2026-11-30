<template>
  <div v-if="fieldList.length > 0 || adding" class="props-bar">
    <span class="props-label">
      <Icon icon="lucide:list-plus" width="13" height="13" />
      属性
    </span>
    <div class="props-items">
      <div
        v-for="field in fieldList"
        :key="field.key"
        class="prop-chip"
        :class="{ editing: editingKey === field.key }"
      >
        <template v-if="editingKey !== field.key">
          <span class="prop-key" @click="startEdit(field.key)">{{ field.key }}</span>
          <span class="prop-sep">:</span>
          <span class="prop-value" @click="startEdit(field.key)">{{ displayValue(field.value) }}</span>
          <button class="prop-remove" title="删除属性" @click.stop="removeField(field.key)">
            <Icon icon="lucide:x" width="11" height="11" />
          </button>
        </template>
        <template v-else>
          <input
            v-model="editKeyText"
            class="prop-input prop-input-key"
            @keydown.enter.prevent="commitEdit"
            @keydown.escape="cancelEdit"
          />
          <input
            v-model="editValueText"
            class="prop-input"
            placeholder="数组用逗号分隔"
            @keydown.enter.prevent="commitEdit"
            @keydown.escape="cancelEdit"
          />
        </template>
      </div>
      <div v-if="adding" class="prop-chip editing">
        <input
          ref="newKeyInputRef"
          v-model="newKeyText"
          class="prop-input prop-input-key"
          placeholder="名称"
          @keydown.enter.prevent="commitAdd"
          @keydown.escape="adding = false"
        />
        <input
          v-model="newValueText"
          class="prop-input"
          placeholder="值,数组用逗号分隔"
          @keydown.enter.prevent="commitAdd"
          @keydown.escape="adding = false"
        />
      </div>
    </div>
    <button v-if="!adding" class="props-add" title="添加属性" @click="startAdd">
      <Icon icon="lucide:plus" width="12" height="12" />
    </button>
  </div>
  <div v-else class="props-bar props-bar-empty">
    <button class="props-add-inline" @click="startAdd">
      <Icon icon="lucide:plus" width="11" height="11" />
      属性
    </button>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, nextTick } from 'vue'
import { Icon } from '@iconify/vue'
import { usePropStore } from '@/stores/properties'

const propStore = usePropStore()

const adding = ref(false)
const newKeyText = ref('')
const newValueText = ref('')
const newKeyInputRef = ref<HTMLInputElement | null>(null)

const editingKey = ref<string | null>(null)
const editKeyText = ref('')
const editValueText = ref('')

const fieldList = computed(() =>
  Object.entries(propStore.fields).map(([key, value]) => ({ key, value }))
)

function displayValue(value: unknown): string {
  if (Array.isArray(value)) return value.join(', ')
  return String(value ?? '')
}

/** 逗号(中英文)分隔还原数组;对应位置原元素是数字则保留数字类型 */
function splitList(text: string, previous?: unknown[]): unknown[] {
  return text
    .split(/[,，]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s, i) => {
      const prev = previous?.[i]
      return typeof prev === 'number' && s !== '' && !Number.isNaN(Number(s)) ? Number(s) : s
    })
}

/** 把输入文本还原为字段值:数组字段(或含逗号)按逗号拆回数组,标量保留原数字类型 */
function parseValue(raw: string, previous: unknown): unknown {
  const text = raw.trim()
  if (Array.isArray(previous) || text.includes(',') || text.includes('，')) {
    return splitList(text, Array.isArray(previous) ? previous : undefined)
  }
  if (typeof previous === 'number' && text !== '' && !Number.isNaN(Number(text))) {
    return Number(text)
  }
  return text
}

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
  if (newKey !== original) {
    propStore.remove(original)
  }
  propStore.set(newKey, parseValue(editValueText.value, previous))
  editingKey.value = null
}

function cancelEdit() {
  editingKey.value = null
}

function removeField(key: string) {
  propStore.remove(key)
}
</script>

<style scoped>
.props-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 5px 16px;
  border-bottom: 1px solid var(--border-color-subtle);
  background: var(--bg-editor);
  min-height: 34px;
}

.props-bar-empty {
  border-bottom: 1px solid transparent;
}

.props-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: var(--fs-12);
  color: var(--text-tertiary);
  flex-shrink: 0;
}

.props-items {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.prop-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: var(--radius-sm);
  background: var(--bg-tertiary);
  border: 1px solid var(--border-color-subtle);
  font-size: var(--fs-12);
  line-height: 1.7;
  cursor: text;
  transition: border-color 0.15s;
}

.prop-chip:hover {
  border-color: var(--accent);
}

.prop-chip.editing {
  cursor: default;
  background: var(--bg-primary);
  border-color: var(--accent);
  padding: 1px 6px;
}

.prop-key {
  color: var(--text-secondary);
  font-weight: 600;
}

.prop-sep {
  color: var(--text-tertiary);
}

.prop-value {
  color: var(--text-primary);
  max-width: 260px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.prop-remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  color: var(--text-tertiary);
  flex-shrink: 0;
  transition: all 0.15s;
}

.prop-remove:hover {
  color: var(--text-white);
  background: var(--callout-danger-border);
}

.prop-input {
  border: none;
  outline: none;
  background: transparent;
  color: var(--text-primary);
  font-size: var(--fs-12);
  font-family: inherit;
  padding: 0;
  min-width: 60px;
  width: 100px;
}

.prop-input-key {
  font-weight: 600;
  color: var(--text-secondary);
}

.prop-input::placeholder {
  color: var(--text-tertiary);
}

.prop-chip.editing .prop-input:not(.prop-input-key) {
  width: 160px;
}

.props-add,
.props-add-inline {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  color: var(--text-tertiary);
  border-radius: var(--radius-sm);
  transition: all 0.15s;
}

.props-add {
  width: 20px;
  height: 20px;
  border: 1px dashed var(--border-color);
  flex-shrink: 0;
}

.props-add:hover {
  color: var(--accent);
  border-color: var(--accent);
}

.props-add-inline {
  font-size: var(--fs-12);
  padding: 1px 8px;
  border: 1px dashed var(--border-color);
}

.props-add-inline:hover {
  color: var(--accent);
  border-color: var(--accent);
}
</style>
