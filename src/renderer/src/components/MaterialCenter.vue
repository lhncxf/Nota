<template>
  <div class="modal-overlay" style="--modal-z:200" @click.self="$emit('close')">
    <div class="modal-panel modal-panel--scroll material-dialog">
      <div class="material-header">
        <div class="material-header-left">
          <Icon icon="lucide:image" width="16" height="16" />
          <span class="material-title">免费素材库</span>
        </div>
        <button class="material-close" @click="$emit('close')">
          <Icon icon="lucide:x" width="14" height="14" />
        </button>
      </div>

      <div class="material-toolbar">
        <div class="toolbar-row">
          <div class="source-tabs">
            <button
              v-for="s in sources"
              :key="s.key"
              class="source-tab"
              :class="{ active: currentSource === s.key }"
              @click="switchSource(s.key)"
            >{{ s.label }}</button>
          </div>
          <div v-if="currentSource !== 'unsplash'" class="type-tabs">
            <button
              class="type-tab"
              :class="{ active: mediaType === 'photo' }"
              @click="switchMediaType('photo')"
            >
              <Icon icon="lucide:image" width="14" height="14" />
            </button>
            <button
              class="type-tab"
              :class="{ active: mediaType === 'video' }"
              @click="switchMediaType('video')"
            >
              <Icon icon="lucide:video" width="14" height="14" />
            </button>
          </div>
        </div>
        <div class="search-row">
            <div class="search-input-wrapper">
              <Icon icon="lucide:search" width="14" height="14" class="search-input-icon" />
              <input
                ref="inputRef"
                v-model="query"
                :placeholder="mediaType === 'video' ? '搜索视频素材...' : '搜索图片素材...'"
                class="input search-input"
                @keydown.enter="handleSearch"
              />
            </div>
          </div>
      </div>

      <div class="material-body" @scroll="handleScroll">
        <div v-if="loading && items.length === 0" class="material-empty">搜索中...</div>
        <div v-else-if="searched && items.length === 0 && missingApiKey" class="material-empty material-empty--action">
          未配置 API Key，请在设置中添加 {{ currentSource === 'unsplash' ? 'Unsplash' : currentSource === 'pexels' ? 'Pexels' : 'Pixabay' }} 密钥
          <button class="material-settings-link" @click="openSettings">前往设置</button>
        </div>
        <div v-else-if="searched && items.length === 0" class="material-empty">未找到相关素材</div>
        <div v-else-if="!searched" class="material-empty">输入关键词搜索免费素材</div>
        <div v-else class="material-grid">
          <div
            v-for="item in items"
            :key="item.id"
            class="material-card"
            @mouseenter="previewItem = item"
            @mouseleave="previewItem = null"
          >
            <div class="card-image-wrap">
              <img
                v-if="item.thumbnail"
                :src="item.thumbnail"
                :alt="item.description"
                loading="lazy"
                class="card-image"
                @click="handlePreview(item)"
              />
              <div v-else class="card-placeholder" @click="handlePreview(item)">
                <Icon icon="lucide:video" width="32" height="32" />
                <span class="card-placeholder-text">{{ item.description }}</span>
              </div>
              <div v-if="item.type === 'video'" class="card-video-badge">
                <Icon icon="lucide:play" width="16" height="16" />
              </div>
              <div class="card-overlay">
                <div class="card-actions">
                  <button class="card-icon-btn" @click="copyMarkdown(item)" title="复制 Markdown">
                    <Icon icon="lucide:copy" width="14" height="14" />
                  </button>
                   <button class="card-icon-btn" :disabled="downloading" @click="downloadAndCopy(item)" title="下载并复制">
                    <Icon icon="lucide:download" width="14" height="14" />
                  </button>
                  <button class="card-icon-btn" @click="openInBrowser(item)" title="浏览器打开">
                    <Icon icon="lucide:external-link" width="14" height="14" />
                  </button>
                </div>
              </div>
            </div>
            <div class="card-info">
              <span class="card-author">{{ item.author }}</span>
              <span class="card-source-badge">{{ item.source }}</span>
            </div>
          </div>
        </div>
        <div v-if="loading && items.length > 0" class="material-loading-more">加载中...</div>
        <div v-if="!loading && items.length > 0 && !hasMore" class="material-loading-more">没有更多了</div>
      </div>

      <div class="preview-bar" :class="{ 'has-content': previewItem }">
        <template v-if="previewItem">
          <img v-if="previewItem.thumbnail" :src="previewItem.thumbnail" class="preview-image" />
          <div v-else class="preview-image preview-video-icon">
            <Icon icon="lucide:video" width="24" height="24" />
          </div>
          <div class="preview-info">
            <div class="preview-desc">{{ previewItem.description || '无描述' }}</div>
            <div class="preview-meta">
              <span>{{ previewItem.author }}</span>
              <span>{{ previewItem.type === 'video' ? '视频' : `${previewItem.width} × ${previewItem.height}` }}</span>
            </div>
          </div>
        <button class="preview-action-btn" @click="copyMarkdown(previewItem)">
          <Icon icon="lucide:copy" width="14" height="14" />
          复制
        </button>
        <div v-if="downloading" class="download-progress-wrap">
          <div class="download-progress-bar">
            <div class="download-progress-fill" :style="{ width: Math.round(downloadProgress * 100) + '%' }"></div>
          </div>
          <span class="download-progress-text">{{ Math.round(downloadProgress * 100) }}%</span>
        </div>
        <button v-else class="preview-action-btn" @click="downloadAndCopy(previewItem)">
          <Icon icon="lucide:download" width="14" height="14" />
          下载并复制
        </button>
        <button class="preview-action-btn secondary" @click="openInBrowser(previewItem)">
          <Icon icon="lucide:external-link" width="14" height="14" />
          打开
        </button>
        </template>
        <span v-else class="preview-placeholder">悬停素材查看详情</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, nextTick } from 'vue'
import { Icon } from '@iconify/vue'
import { showToast } from '@/utils/toast'

interface MaterialItem {
  id: string
  source: 'unsplash' | 'pexels' | 'pixabay'
  type: 'photo' | 'video'
  thumbnail: string
  preview: string
  full: string
  downloadUrl: string
  pageUrl: string
  description: string
  author: string
  width: number
  height: number
}

const emit = defineEmits<{ close: [] }>()

const sources = [
  { key: 'unsplash' as const, label: 'Unsplash' },
  { key: 'pexels' as const, label: 'Pexels' },
  { key: 'pixabay' as const, label: 'Pixabay' }
]

const currentSource = ref<'unsplash' | 'pexels' | 'pixabay'>('unsplash')
const mediaType = ref<'photo' | 'video'>('photo')
const query = ref('')
const items = ref<MaterialItem[]>([])
const loading = ref(false)
const downloading = ref(false)
const downloadProgress = ref(0)
const searched = ref(false)
const missingApiKey = ref(false)
const page = ref(1)
const hasMore = ref(false)
const previewItem = ref<MaterialItem | null>(null)
const inputRef = ref<HTMLInputElement | null>(null)
const perPage = 30

function switchSource(source: 'unsplash' | 'pexels' | 'pixabay') {
  if (currentSource.value === source) return
  currentSource.value = source
  if (source === 'unsplash') mediaType.value = 'photo'
  items.value = []
  searched.value = false
  missingApiKey.value = false
  page.value = 1
  hasMore.value = false
  if (query.value.trim()) {
    handleSearch()
  }
}

function switchMediaType(type: 'photo' | 'video') {
  if (mediaType.value === type) return
  mediaType.value = type
  items.value = []
  searched.value = false
  missingApiKey.value = false
  page.value = 1
  hasMore.value = false
  if (query.value.trim()) {
    handleSearch()
  }
}

function openSettings() {
  document.dispatchEvent(new Event('open-settings'))
  emit('close')
}

async function handleSearch() {
  if (!query.value.trim()) return
  items.value = []
  page.value = 1
  searched.value = true
  await loadPage()
}

async function loadPage() {
  if (loading.value) return
  loading.value = true
  try {
    const result = await window.api.material.search(currentSource.value, mediaType.value, query.value.trim(), page.value, perPage)
    if (page.value === 1) {
      items.value = result.items
      missingApiKey.value = result.missingApiKey || false
    } else {
      items.value.push(...result.items)
    }
    hasMore.value = items.value.length < result.total
  } catch {
    showToast('搜索失败，请检查网络', 'error')
  } finally {
    loading.value = false
  }
}

function handleScroll(e: Event) {
  const el = e.target as HTMLElement
  if (el.scrollTop + el.clientHeight >= el.scrollHeight - 100) {
    if (hasMore.value && !loading.value) {
      page.value++
      loadPage()
    }
  }
}

function handlePreview(item: MaterialItem) {
  previewItem.value = item
}

async function copyMarkdown(item: MaterialItem) {
  const desc = item.description || item.author || (item.type === 'video' ? 'video' : 'image')
  const md = item.type === 'video' ? `[${desc}](${item.full})` : `![${desc}](${item.full})`
  try {
    await navigator.clipboard.writeText(md)
    showToast(item.type === 'video' ? '已复制视频链接' : '已复制 Markdown 图片语法', 'success')
  } catch {
    showToast('复制失败', 'error')
  }
}

async function openInBrowser(item: MaterialItem) {
  await window.api.shell.openInWindow(item.pageUrl || item.full)
}

async function downloadAndCopy(item: MaterialItem) {
  if (downloading.value) return
  downloading.value = true
  downloadProgress.value = 0
  const cleanup = window.api.material.onProgress((pct: number) => {
    downloadProgress.value = pct
  })
  try {
    const rawId = item.id.replace(/^(unsplash|pexels|pixabay)(-v-|-)/, '')
    const path = await window.api.material.download(item.source, item.type, item.downloadUrl, rawId)
    if (path) {
      const desc = item.description || item.author || (item.type === 'video' ? 'video' : 'image')
      const md = item.type === 'video' ? `[${desc}](${path})` : `![${desc}](${path})`
      await navigator.clipboard.writeText(md)
      showToast('已下载并复制', 'success')
    } else {
      showToast('下载失败', 'error')
    }
  } catch {
    showToast('下载失败', 'error')
  } finally {
    cleanup()
    downloading.value = false
    downloadProgress.value = 0
  }
}

onMounted(async () => {
  await nextTick()
  inputRef.value?.focus()
})
</script>

<style scoped>
.material-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 18px;
  border-bottom: 1px solid var(--border-color);
  flex-shrink: 0;
}

.material-header-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.material-title {
  font-size: var(--fs-14);
  font-weight: 600;
}

.material-close {
  color: var(--text-tertiary);
  display: flex;
  align-items: center;
}

.material-close:hover {
  color: var(--text-primary);
}

.material-toolbar {
  padding: 12px 18px;
  border-bottom: 1px solid var(--border-color);
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex-shrink: 0;
}

.toolbar-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.source-tabs {
  display: flex;
  gap: 2px;
  background: var(--bg-secondary);
  border-radius: var(--radius-md);
  padding: 2px;
}

.source-tab {
  padding: 5px 14px;
  font-size: var(--fs-12);
  border-radius: calc(var(--radius-md) - 2px);
  color: var(--text-secondary);
  transition: all 0.15s;
}

.source-tab:hover {
  color: var(--text-primary);
}

.source-tab.active {
  background: var(--bg-primary);
  color: var(--text-primary);
  font-weight: 500;
  box-shadow: var(--shadow-sm);
}

.type-tabs {
  display: flex;
  gap: 2px;
  background: var(--bg-secondary);
  border-radius: var(--radius-md);
  padding: 2px;
}

.type-tab {
  width: 28px;
  height: 26px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: calc(var(--radius-md) - 2px);
  color: var(--text-secondary);
  transition: all 0.15s;
}

.type-tab:hover {
  color: var(--text-primary);
}

.type-tab.active {
  background: var(--bg-primary);
  color: var(--accent);
  box-shadow: var(--shadow-sm);
}

.search-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  background: var(--bg-secondary);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
}

.search-row:focus-within {
  border-color: var(--accent);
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

.material-body {
  flex: 1;
  overflow-y: auto;
  min-height: 300px;
  max-height: 50vh;
  padding: 12px;
}

.material-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 200px;
  color: var(--text-tertiary);
  font-size: var(--fs-14);
  gap: 8px;
}

.material-settings-link {
  color: var(--accent);
  font-weight: 500;
  text-decoration: none;
  border: none;
  background: none;
  cursor: pointer;
  font-size: var(--fs-14);
}

.material-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
}

.material-card {
  border-radius: var(--radius-md);
  overflow: hidden;
  background: var(--bg-secondary);
  transition: box-shadow 0.15s;
}

.material-card:hover {
  box-shadow: var(--shadow-md);
}

.card-image-wrap {
  position: relative;
  aspect-ratio: 4 / 3;
  overflow: hidden;
  cursor: pointer;
}

.card-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.2s;
}

video.card-image {
  pointer-events: none;
}

.card-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  background: var(--bg-tertiary);
  color: var(--text-tertiary);
  cursor: pointer;
}

.card-placeholder-text {
  font-size: var(--fs-12);
  text-align: center;
  padding: 0 8px;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.material-card:hover .card-image {
  transform: scale(1.05);
}

.card-video-badge {
  position: absolute;
  bottom: 6px;
  left: 6px;
  color: var(--bg-primary);
  filter: drop-shadow(0 1px 2px var(--shadow-color-md));
  pointer-events: none;
}

.card-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(to bottom, color-mix(in srgb, var(--bg-primary) 65%, transparent) 0%, transparent 40%);
  opacity: 0;
  transition: opacity 0.15s;
}

.material-card:hover .card-overlay {
  opacity: 1;
}

.card-actions {
  position: absolute;
  top: 6px;
  right: 6px;
  display: flex;
  gap: 4px;
}

.card-icon-btn {
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: color-mix(in srgb, var(--bg-primary) 90%, transparent);
  border-radius: var(--radius-sm);
  color: var(--text-primary);
  transition: transform 0.1s;
}

.card-icon-btn:hover {
  transform: scale(1.1);
  background: var(--bg-primary);
}

.card-icon-btn:disabled {
  opacity: 0.5;
  cursor: wait;
  transform: none;
}

.card-info {
  padding: 6px 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}

.card-author {
  font-size: var(--fs-12);
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
}

.card-source-badge {
  font-size: var(--fs-10);
  padding: 1px 5px;
  background: var(--accent-light);
  color: var(--accent);
  border-radius: var(--radius-xs);
  font-weight: 500;
  flex-shrink: 0;
  text-transform: capitalize;
}

.material-loading-more {
  text-align: center;
  padding: 12px;
  color: var(--text-tertiary);
  font-size: var(--fs-12);
}

.preview-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 18px;
  border-top: 1px solid var(--border-color);
  background: var(--bg-secondary);
  flex-shrink: 0;
  min-height: 62px;
}

.preview-placeholder {
  color: var(--text-tertiary);
  font-size: var(--fs-12);
  width: 100%;
  text-align: center;
}

.preview-image {
  width: 56px;
  height: 42px;
  object-fit: cover;
  border-radius: var(--radius-sm);
  flex-shrink: 0;
}

.preview-info {
  flex: 1;
  min-width: 0;
}

.preview-desc {
  font-size: var(--fs-12);
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.preview-meta {
  font-size: var(--fs-12);
  color: var(--text-tertiary);
  display: flex;
  gap: 12px;
  margin-top: 2px;
}

.preview-action-btn {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 5px 12px;
  background: var(--accent);
  color: var(--text-on-accent);
  border-radius: var(--radius-md);
  font-size: var(--fs-12);
  font-weight: 500;
  flex-shrink: 0;
  transition: background 0.15s;
}

.preview-action-btn:hover {
  background: var(--accent-hover);
}

.preview-action-btn:disabled {
  opacity: 0.6;
  cursor: wait;
}

.preview-action-btn:disabled:hover {
  background: var(--accent);
}

.preview-action-btn.secondary {
  background: var(--bg-tertiary);
  color: var(--text-primary);
}

.preview-action-btn.secondary:hover {
  background: var(--bg-active);
}

.download-progress-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.download-progress-bar {
  width: 80px;
  height: 6px;
  background: var(--bg-tertiary);
  border-radius: var(--radius-xs);
  overflow: hidden;
}

.download-progress-fill {
  height: 100%;
  background: var(--accent);
  border-radius: var(--radius-xs);
  transition: width 0.15s ease;
}

.download-progress-text {
  font-size: var(--fs-12);
  color: var(--text-secondary);
  min-width: 32px;
  text-align: right;
}

.material-dialog { width:min(920px,calc(100vw - 48px));height:min(780px,84vh); }
.material-header { padding:17px 22px; }
.material-toolbar { padding:14px 22px; }
.material-body { max-height:none;min-height:0;padding:16px 22px; }
.material-grid { grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:12px; }
.material-card { border-radius:11px;border:1px solid var(--border-color-subtle);overflow:hidden; }
.card-image-wrap { border-radius:0; }
.preview-bar { border-top:1px solid var(--border-color);background:var(--bg-surface); }
@media (max-width:650px) { .material-dialog { width:calc(100vw - 24px);height:90vh; } }
</style>
