<template>
  <div class="modal-overlay modal-overlay--top" style="--modal-z:200" @click.self="searchStore.closeSearch()">
    <div class="modal-panel modal-panel--scroll search-dialog">
      <div class="search-header">
        <div class="search-input-wrapper">
          <Icon icon="lucide:search" width="16" height="16" class="search-input-icon" />
          <input
            ref="inputRef"
            v-model="searchStore.query"
            placeholder="搜索笔记..."
            class="input search-input"
            @input="handleSearch"
            @keydown.escape="searchStore.closeSearch()"
            @keydown.down.prevent="selectNext"
            @keydown.up.prevent="selectPrev"
            @keydown.enter="openSelected"
          />
        </div>
        <button class="search-close" @click="searchStore.closeSearch()">
          <Icon icon="lucide:x" width="14" height="14" />
        </button>
      </div>

      <div v-if="searchStore.loading" class="search-loading">搜索中...</div>

      <div v-else-if="searchStore.hasResults" class="search-results">
        <div class="results-summary">共找到 {{ searchStore.results.length }} 个笔记，{{ totalMatches }} 处匹配</div>
        <template v-for="result in searchStore.results" :key="result.path">
          <div class="file-header" :class="{ collapsed: collapsedFiles.has(result.path) }" @click="toggleCollapse(result.path)">
            <Icon :icon="collapsedFiles.has(result.path) ? 'lucide:chevron-right' : 'lucide:chevron-down'" width="14" height="14" class="collapse-icon" />
            <span class="file-name">{{ result.name }}</span>
            <span class="file-match-count">{{ result.matches.filter(m => m.line !== 0).length }} 处匹配</span>
            <span class="file-path">{{ result.path }}</span>
          </div>
          <template v-if="!collapsedFiles.has(result.path)">
            <div
              v-for="match in result.matches"
              :key="result.path + '-' + match.line + '-' + match.column"
              class="match-row"
              :class="{ selected: selectedIndex === flatIndex(result.path, match) }"
              @click="navigateToMatch(result.path, match)"
              @mouseenter="selectedIndex = flatIndex(result.path, match)"
            >
              <span class="match-line-badge" :class="{ 'match-line-prop': match.line === 0 }">{{ match.line === 0 ? '文件名' : 'L' + match.line }}</span>
              <span class="match-text" :class="{ 'match-text-code': match.isCode }" v-html="highlight(match.line === 0 ? result.name : match.text)"></span>
            </div>
          </template>
        </template>
      </div>

      <div v-else-if="searchStore.query" class="search-empty">未找到结果</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, reactive, watch, onMounted, nextTick } from 'vue'
import { Icon } from '@iconify/vue'
import { useSearchStore } from '@/stores/search'
import { useTabStore } from '@/stores/tabs'

const searchStore = useSearchStore()
const tabStore = useTabStore()
const inputRef = ref<HTMLInputElement | null>(null)
const selectedIndex = ref(0)
const collapsedFiles = reactive(new Set<string>())

const flatEntries = computed(() => {
  const entries: { filePath: string; match: { line: number; text: string; column: number }; fileName: string }[] = []
  for (const result of searchStore.results) {
    for (const match of result.matches) {
      entries.push({ filePath: result.path, match, fileName: result.name })
    }
  }
  return entries
})

function flatIndex(filePath: string, match: { line: number; column: number }) {
  return flatEntries.value.findIndex(e => e.filePath === filePath && e.match.line === match.line && e.match.column === match.column)
}

const totalMatches = computed(() =>
  searchStore.results.reduce((sum, r) => sum + r.matches.filter(m => m.line !== 0).length, 0)
)

let debounceTimer: ReturnType<typeof setTimeout> | null = null

watch(() => searchStore.query, () => { selectedIndex.value = 0 })

function handleSearch() {
  if (debounceTimer) clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => searchStore.search(), 300)
}

function toggleCollapse(filePath: string) {
  if (collapsedFiles.has(filePath)) {
    collapsedFiles.delete(filePath)
  } else {
    collapsedFiles.add(filePath)
  }
}

function selectNext() {
  const len = flatEntries.value.length
  if (len === 0) return
  selectedIndex.value = (selectedIndex.value + 1) % len
  scrollToSelected()
}

function selectPrev() {
  const len = flatEntries.value.length
  if (len === 0) return
  selectedIndex.value = (selectedIndex.value - 1 + len) % len
  scrollToSelected()
}

function scrollToSelected() {
  nextTick(() => {
    const el = document.querySelector('.match-row.selected') as HTMLElement | null
    if (el) el.scrollIntoView({ block: 'nearest' })
  })
}

function openSelected() {
  const entry = flatEntries.value[selectedIndex.value]
  if (!entry) return
  navigateToMatch(entry.filePath, entry.match)
}

function navigateToMatch(filePath: string, match: { line: number; column: number }) {
  if (match.line === 0) {
    tabStore.openTab(filePath)
    searchStore.closeSearch()
    return
  }
  searchStore.navigateTo = {
    path: filePath,
    line: match.line,
    column: match.column,
    query: searchStore.query.trim()
  }
  tabStore.openTab(filePath)
  searchStore.closeSearch()
}

function highlight(text: string): string {
  const q = searchStore.query.trim()
  if (!q) return escapeHtml(text)
  const escaped = escapeHtml(text)
  const qe = escapeHtml(q)
  const re = new RegExp(`(${qe.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi')
  return escaped.replace(re, '<mark class="search-hl">$1</mark>')
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

onMounted(async () => {
  await nextTick()
  inputRef.value?.focus()
})
</script>

<style scoped>


.search-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border-color);
}

.search-icon {
  color: var(--text-tertiary);
  flex-shrink: 0;
}

.search-input {
  flex: 1;
  border: none;
  background: none;
  outline: none;
  color: var(--text-primary);
  font-size: var(--fs-14);
}

.search-input::placeholder {
  color: var(--text-tertiary);
}

.search-close {
  color: var(--text-tertiary);
  display: flex;
  align-items: center;
}

.search-close:hover {
  color: var(--text-primary);
}

.search-loading,
.search-empty {
  padding: 24px;
  text-align: center;
  color: var(--text-tertiary);
  font-size: var(--fs-14);
}

.search-results {
  flex: 1;
  overflow-y: auto;
  max-height: 460px;
}

.results-summary {
  padding: 8px 16px;
  font-size: var(--fs-12);
  color: var(--text-tertiary);
  border-bottom: 1px solid var(--border-color);
}

.file-header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 16px 8px 8px;
  cursor: pointer;
  background: var(--bg-secondary);
  border-bottom: 1px solid var(--border-color);
  user-select: none;
  transition: background 0.1s;
}

.file-header:hover {
  background: var(--bg-hover);
}

.file-name {
  font-size: var(--fs-14);
  font-weight: 600;
  color: var(--text-primary);
}

.file-match-count {
  font-size: var(--fs-12);
  color: var(--text-tertiary);
  margin-left: 4px;
}

.file-path {
  font-size: var(--fs-10);
  color: var(--text-tertiary);
  margin-left: auto;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 40%;
}

.collapse-icon {
  color: var(--text-tertiary);
  flex-shrink: 0;
}

.match-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 4px 16px 4px 32px;
  cursor: pointer;
  font-size: var(--fs-12);
  color: var(--text-secondary);
  border-bottom: 1px solid var(--border-color);
  transition: background 0.1s;
}

.match-row:hover,
.match-row.selected {
  background: var(--bg-hover);
}

.match-line-badge {
  color: var(--text-tertiary);
  font-family: var(--font-code);
  font-size: var(--fs-10);
  min-width: 36px;
  flex-shrink: 0;
}

.match-line-prop {
  font-family: var(--font-body);
  background: var(--accent-light);
  color: var(--accent);
  padding: 0 4px;
  border-radius: calc(var(--radius-xs) - 1px);
  font-size: var(--fs-10);
  font-weight: 500;
  min-width: auto;
}

.match-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.match-text-code {
  font-family: var(--font-code);
}

.search-hl {
  background: var(--accent-light) !important;
  color: var(--accent) !important;
  border-radius: var(--radius-xs);
  padding: 0 1px;
  font-weight: 500;
}

.search-dialog { width:min(720px,calc(100vw - 40px));min-width:0;max-height:min(72vh,700px);border-radius:14px; }
.search-header { padding:15px 18px; }
.search-input { font-size:14px; }
.search-results { max-height:min(58vh,560px); }
.results-summary { padding:10px 18px;color:var(--text-tertiary);background:var(--bg-surface); }
.file-header { padding:10px 18px; }
.match-row { padding:7px 18px 7px 42px; }
@media (max-width:600px) { .search-dialog { width:calc(100vw - 24px); } }
</style>
