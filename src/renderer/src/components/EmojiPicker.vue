<template>
  <Teleport to="body">
    <div class="emoji-picker-backdrop" @mousedown="close"></div>
    <div ref="panelRef" class="emoji-picker" :style="panelStyle" @mousedown.stop>
      <div class="emoji-picker-header">
        <Icon icon="lucide:search" width="13" height="13" class="emoji-search-icon" />
        <input
          ref="searchRef"
          v-model="query"
          class="emoji-search-input"
          type="text"
          placeholder="搜索短代码，如 seedling"
          @keydown.escape="close"
          @keydown.enter="onEnter"
        />
        <button class="emoji-close-btn" title="关闭" @click="close">
          <Icon icon="lucide:x" width="13" height="13" />
        </button>
      </div>

      <div class="emoji-tabs">
        <button
          v-if="recentEntries.length > 0"
          class="emoji-tab"
          :class="{ active: activeKey === RECENTS_KEY }"
          title="最近使用"
          @click="switchTab(RECENTS_KEY)"
        >
          🕒
        </button>
        <button
          v-for="g in EMOJI_GROUPS"
          :key="g.key"
          class="emoji-tab"
          :class="{ active: activeKey === g.key }"
          :title="g.label"
          @click="switchTab(g.key)"
        >
          {{ g.emojis[0]?.emoji }}
        </button>
      </div>

      <div class="emoji-grid-wrap">
        <div v-if="searching" class="emoji-grid-section-label">
          匹配「{{ query }}」· {{ filtered.length }} 个
        </div>
        <div v-else-if="activeKey === RECENTS_KEY" class="emoji-grid-section-label">最近使用</div>
        <div v-else class="emoji-grid-section-label">{{ activeGroupLabel }}</div>
        <div class="emoji-grid">
          <button
            v-for="e in visibleEntries"
            :key="e.code"
            class="emoji-cell"
            :title="`:${e.code}:`"
            @click="pick(e)"
          >
            {{ e.emoji }}
          </button>
        </div>
        <div v-if="visibleEntries.length === 0" class="emoji-empty">没有匹配的 emoji</div>
      </div>

      <div class="emoji-picker-footer">点击以 :短代码: 形式插入，光标移入可改回源码</div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, computed, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { Icon } from '@iconify/vue'
import { EMOJI_GROUPS, EMOJI_MAP, type EmojiEntry } from '@/utils/markdown/emoji-data'

const RECENTS_KEY = '__recents__'
const RECENTS_MAX = 24
/** 模块级最近使用记录：应用会话内跨开关保留 */
let recents: string[] = []

const props = defineProps<{
  /** 锚点元素（工具栏按钮），面板显示在其下方 */
  anchor: HTMLElement
}>()

const emit = defineEmits<{
  select: [code: string]
  close: []
}>()

const panelRef = ref<HTMLElement | null>(null)
const searchRef = ref<HTMLInputElement | null>(null)
const query = ref('')
const activeKey = ref(EMOJI_GROUPS[0]?.key ?? '')
const panelStyle = ref<Record<string, string>>({})

const searching = computed(() => query.value.trim().length > 0)

const recentEntries = computed<EmojiEntry[]>(() =>
  recents
    .map((code) => {
      const emoji = EMOJI_MAP[code]
      return emoji ? { code, emoji } : null
    })
    .filter((e): e is EmojiEntry => e !== null)
)

const activeGroupLabel = computed(
  () => EMOJI_GROUPS.find((g) => g.key === activeKey.value)?.label ?? ''
)

const visibleEntries = computed<EmojiEntry[]>(() => {
  if (searching.value) return filtered.value
  if (activeKey.value === RECENTS_KEY) return recentEntries.value
  return EMOJI_GROUPS.find((g) => g.key === activeKey.value)?.emojis ?? []
})

/** 全量短代码搜索（含各分类） */
const allEntries = computed<EmojiEntry[]>(() => {
  const list: EmojiEntry[] = []
  for (const g of EMOJI_GROUPS) list.push(...g.emojis)
  return list
})

const filtered = computed<EmojiEntry[]>(() => {
  const q = query.value.trim().toLowerCase().replace(/^:|:$/g, '')
  if (!q) return []
  return allEntries.value.filter((e) => e.code.includes(q))
})

function switchTab(key: string) {
  activeKey.value = key
  query.value = ''
}

function pick(e: EmojiEntry) {
  recents = [e.code, ...recents.filter((c) => c !== e.code)].slice(0, RECENTS_MAX)
  emit('select', e.code)
}

/** 搜索框回车：插入第一个匹配项 */
function onEnter() {
  if (searching.value && filtered.value.length > 0) pick(filtered.value[0])
}

function close() {
  emit('close')
}

/** 依据锚点定位面板：默认在锚点下方，越界时贴边/上翻 */
function position() {
  const rect = props.anchor.getBoundingClientRect()
  const W = 352
  const H = 400
  let left = Math.min(Math.max(8, rect.left), window.innerWidth - W - 8)
  let top = rect.bottom + 6
  if (top + H > window.innerHeight - 8) {
    const above = rect.top - H - 6
    top = above > 8 ? above : Math.max(8, window.innerHeight - H - 8)
  }
  panelStyle.value = { left: `${Math.round(left)}px`, top: `${Math.round(top)}px` }
}

function onResize() {
  position()
}

onMounted(async () => {
  position()
  await nextTick()
  searchRef.value?.focus()
  window.addEventListener('resize', onResize)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
})
</script>

<style scoped>
.emoji-picker-backdrop {
  position: fixed;
  inset: 0;
  z-index: 299;
}

.emoji-picker {
  position: fixed;
  z-index: 300;
  width: 352px;
  display: flex;
  flex-direction: column;
  background: var(--bg-surface);
  border: 1px solid var(--border-color);
  border-radius: 12px;
  box-shadow: var(--shadow-lg);
  overflow: hidden;
}

.emoji-picker-header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 10px 8px;
}

.emoji-search-icon {
  flex: none;
  color: var(--text-tertiary);
  margin-left: 4px;
}

.emoji-search-input {
  flex: 1;
  min-width: 0;
  height: 28px;
  padding: 0 10px;
  border: 1px solid var(--border-color-subtle);
  border-radius: 7px;
  background: var(--bg-tertiary);
  color: var(--text-primary);
  font-size: var(--fs-13, 13px);
  font-family: var(--font-ui);
  outline: none;
  transition: border-color 0.15s;
}

.emoji-search-input:focus {
  border-color: var(--accent);
}

.emoji-search-input::placeholder {
  color: var(--text-tertiary);
}

.emoji-close-btn {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--text-tertiary);
  cursor: pointer;
}

.emoji-close-btn:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.emoji-tabs {
  display: flex;
  gap: 2px;
  padding: 0 10px 8px;
  border-bottom: 1px solid var(--border-color-subtle);
  overflow-x: auto;
}

.emoji-tab {
  flex: none;
  width: 30px;
  height: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  line-height: 1;
  border: none;
  border-radius: 7px;
  background: transparent;
  cursor: pointer;
  filter: grayscale(1);
  opacity: 0.55;
  transition: all 0.12s;
}

.emoji-tab:hover {
  background: var(--bg-hover);
  filter: none;
  opacity: 1;
}

.emoji-tab.active {
  background: var(--accent-light);
  filter: none;
  opacity: 1;
}

.emoji-grid-wrap {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 8px 10px;
}

.emoji-grid-section-label {
  font-size: 11px;
  color: var(--text-tertiary);
  padding: 2px 2px 8px;
}

.emoji-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(34px, 1fr));
}

.emoji-cell {
  display: flex;
  align-items: center;
  justify-content: center;
  aspect-ratio: 1;
  font-size: 20px;
  line-height: 1;
  font-family: var(--font-body);
  border: none;
  border-radius: 7px;
  background: transparent;
  cursor: pointer;
  transition: background 0.1s;
}

.emoji-cell:hover {
  background: var(--bg-hover);
}

.emoji-empty {
  padding: 24px 0;
  text-align: center;
  font-size: var(--fs-13, 13px);
  color: var(--text-tertiary);
}

.emoji-picker-footer {
  flex: none;
  padding: 7px 12px;
  border-top: 1px solid var(--border-color-subtle);
  font-size: 11px;
  color: var(--text-tertiary);
  background: var(--bg-secondary);
}
</style>
