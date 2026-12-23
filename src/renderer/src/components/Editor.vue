<template>
  <div class="editor-container" @paste.capture="onEditorPaste" @dragover="onEditorDragOver" @drop="onEditorDrop">
    <div v-if="isCurrentLocked" class="lock-overlay">
      <div class="lock-overlay-content">
        <Icon icon="lucide:lock" width="48" height="48" class="lock-overlay-icon" />
        <p class="lock-overlay-text">此笔记已锁定</p>
        <button class="lock-overlay-btn" @click="unlockCurrent">解锁</button>
      </div>
    </div>
    <template v-else>
      <div class="editor-body">
        <div class="editor-main" ref="editorMainRef">
          <div class="editor-main-body" :class="editorMainBodyClass">
            <div v-show="!isReadingMode" class="editor-content" :style="editorContentStyle">
              <EditorToolbar :editor-ref="sourceEditorRef" />
              <SourceEditor ref="sourceEditorRef" v-model="sourceText" :editor-theme="settingsStore.activeEditorTheme()" :typewriterMode="!!focusMode" :live="settingsStore.editorMode === 'live'" :note-path="tabStore.activeTab?.path || ''" @scroll="onEditorScroll" @cursor="onCursorChange" @live-open="handleLiveOpen" />
            </div>
            <div v-if="splitPreviewVisible" class="editor-divider" :class="dividerClass" :style="{ order: 1 }" @mousedown="startDrag"></div>
            <div v-if="previewVisible" class="preview-panel" :class="{ reading: isReadingMode }" ref="previewPanelRef" @click="handlePreviewClick" @scroll="onPreviewScroll" :style="previewPanelStyle">
              <div class="preview-content prose-preview" v-html="previewHtml"></div>
            </div>
          </div>
          <div class="editor-status-bar">
            <span class="status-item" v-if="cursorLine > 0">{{ cursorLine }}:{{ cursorCol }}</span>
            <span class="status-sep" v-if="cursorLine > 0 && wordCount > 0">·</span>
            <span class="status-item" v-if="wordCount > 0">{{ wordCount }} 字</span>
            <span class="status-sep" v-if="wordCount > 0 && fileSize">·</span>
            <span class="status-item" v-if="fileSize">{{ fileSize }}</span>
          </div>
        </div>

        <!-- 预览切换按钮 -->
        <div class="fab-container">
          <div class="fab-items">
            <button class="fab-btn" :class="{ active: tocOpen }" @click="tocOpen = !tocOpen" title="笔记信息（大纲 / 属性 / 反链）">
              <Icon icon="lucide:panel-right" width="17" height="17" />
            </button>
            <button class="fab-btn" :class="{ active: isReadingMode }" @click="settingsStore.toggleReadingMode()" :title="isReadingMode ? '切换到编辑模式 (⌘E)' : '切换到阅读模式 (⌘E)'">
              <Icon icon="lucide:book-open" width="17" height="17" />
            </button>
            <button v-show="!isReadingMode" class="fab-btn" :class="{ active: showPreview }" @click="showPreview = !showPreview" :title="showPreview ? '隐藏预览' : '显示预览'">
              <Icon :icon="showPreview ? 'lucide:eye' : 'lucide:eye-off'" width="17" height="17" />
            </button>
          </div>
        </div>
        <NoteInfoPanel v-if="tocOpen" @jump="jumpToLine" @close="tocOpen = false" />
      </div>
    </template>
    <div v-if="epubPreviewOpen" class="epub-overlay">
      <div class="epub-modal">
        <div class="epub-modal-header">
          <div class="epub-header-top">
            <span class="epub-modal-title">{{ epubMeta?.title || 'EPUB 预览' }}</span>
            <button class="epub-modal-close" @click="closeEpubPreview">
              <Icon icon="lucide:x" width="16" height="16" />
            </button>
          </div>
          <div class="epub-header-bottom">
            <span v-if="epubMeta?.author" class="epub-modal-author">{{ epubMeta.author }}</span>
            <div class="epub-modal-header-actions">
              <button class="epub-font-btn" @click="epubFontDown" title="缩小字体">A⁻</button>
              <button class="epub-font-btn" @click="epubFontUp" title="放大字体">A⁺</button>
              <button class="epub-toc-btn" @click="epubPrev" title="上一页">
                <Icon icon="lucide:chevron-left" width="14" height="14" />
              </button>
              <button class="epub-toc-btn" @click="epubNext" title="下一页">
                <Icon icon="lucide:chevron-right" width="14" height="14" />
              </button>
              <button class="epub-toc-btn" :class="{ active: epubSearchOpen }" @click="toggleEpubSearch">搜索</button>
              <button class="epub-toc-btn" @click="toggleEpubToc">目录</button>
            </div>
          </div>
        </div>
        <div v-if="epubSearchOpen" class="epub-search-bar">
          <input ref="epubSearchInputRef" v-model="epubSearchQuery" class="epub-search-input" placeholder="搜索电子书内容..." @keydown.enter="epubSearch" @keydown.escape="epubSearchOpen = false" />
          <button class="epub-toc-btn" @click="epubSearch" :disabled="!epubSearchQuery.trim() || epubSearching">搜索</button>
        </div>
        <div class="epub-modal-content">
          <div v-if="epubTocOpen" class="epub-toc-panel">
            <div v-for="item in epubTocItems" :key="item.href" class="epub-toc-item" @click="epubGoto(item.href); epubTocOpen = false">{{ item.label }}</div>
            <div v-if="epubTocItems.length === 0" class="epub-toc-empty">无目录信息</div>
          </div>
          <div v-if="epubSearchOpen && epubSearchResults.length > 0" class="epub-toc-panel">
            <div v-for="(r, i) in epubSearchResults" :key="i" class="epub-search-item" @click="epubGotoSearchResult(r.cfi)">
              <div class="epub-search-excerpt" v-html="r.excerpt"></div>
            </div>
          </div>
          <div v-if="epubSearchOpen && epubSearchDone && epubSearchResults.length === 0" class="epub-toc-panel">
            <div class="epub-toc-empty">未找到匹配内容</div>
          </div>
          <div class="epub-reader-wrap">
            <div v-if="epubLoading" class="epub-loading">
              <div class="epub-loading-spinner"></div>
              <span>加载中...</span>
            </div>
            <div v-if="epubRestoredHint" class="epub-restored-hint">已恢复上次阅读位置</div>
            <div ref="epubPreviewRef" class="epub-modal-body"></div>
          </div>
        </div>
        <div class="epub-modal-footer">
          <span v-if="epubRestoredHint" class="epub-progress epub-restored-text">已恢复上次阅读位置</span>
          <span v-if="epubProgress" class="epub-progress">{{ epubProgress }}</span>
        </div>
      </div>
    </div>
    <div v-if="mediaPreviewOpen" class="epub-overlay" @click.self="mediaPreviewOpen = false">
      <div class="epub-modal">
        <div class="epub-modal-header">
          <div class="epub-header-top">
            <span class="epub-modal-title">PDF 预览</span>
            <button class="epub-modal-close" @click="mediaPreviewOpen = false">
              <Icon icon="lucide:x" width="16" height="16" />
            </button>
          </div>
          <div class="epub-header-bottom">
            <div class="pdf-bookmark-row">
              <span class="pdf-page-label">手动书签，填写页码</span>
              <input v-model="pdfPage" class="pdf-page-input" type="number" min="1" placeholder="页码" @change="onPdfPageChange" />
              <span class="pdf-page-label">，下次打开即从此页开始阅读</span>
            </div>
          </div>
        </div>
        <div class="media-preview-body">
          <iframe :src="mediaPreviewSrc" class="media-preview-iframe" />
        </div>
      </div>
    </div>
    <div v-if="imgViewerOpen" class="img-viewer-overlay" @click.self="closeImgViewer" @wheel.prevent="onImgWheel" @keydown.escape="closeImgViewer" tabindex="0" ref="imgViewerOverlayRef">
      <div class="img-viewer-body" @mousedown="onImgMouseDown" @mousemove="onImgMouseMove" @mouseup="onImgMouseUp" @mouseleave="onImgMouseUp">
        <img
          :src="imgViewerList[imgViewerIndex]"
          :style="{ transform: `translate(${imgViewerPan.x}px, ${imgViewerPan.y}px) scale(${imgViewerZoom})`, cursor: imgViewerZoom > 1 ? 'grab' : 'zoom-in' }"
          class="img-viewer-img"
          draggable="false"
        />
      </div>
      <div class="img-viewer-toolbar">
        <button class="img-viewer-btn" @click="imgPrev" :disabled="imgViewerIndex <= 0" title="上一张">
          <Icon icon="lucide:chevron-left" width="18" height="18" />
        </button>
        <span class="img-viewer-title">{{ imgViewerIndex + 1 }} / {{ imgViewerList.length }}</span>
        <button class="img-viewer-btn" @click="imgNext" :disabled="imgViewerIndex >= imgViewerList.length - 1" title="下一张">
          <Icon icon="lucide:chevron-right" width="18" height="18" />
        </button>
        <span class="img-viewer-sep"></span>
        <button class="img-viewer-btn" @click="imgZoomOut" title="缩小">
          <Icon icon="lucide:zoom-out" width="18" height="18" />
        </button>
        <span class="img-viewer-zoom-label">{{ Math.round(imgViewerZoom * 100) }}%</span>
        <button class="img-viewer-btn" @click="imgZoomIn" title="放大">
          <Icon icon="lucide:zoom-in" width="18" height="18" />
        </button>
        <button class="img-viewer-btn" @click="imgZoomReset" title="重置">
          <Icon icon="lucide:search" width="18" height="18" />
        </button>
        <span class="img-viewer-sep"></span>
        <button class="img-viewer-btn" @click="closeImgViewer" title="关闭">
          <Icon icon="lucide:x" width="18" height="18" />
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick, toRaw } from 'vue'
import { Icon } from '@iconify/vue'
import SourceEditor from '@/components/SourceEditor.vue'
import EditorToolbar from '@/components/EditorToolbar.vue'
import NoteInfoPanel from '@/components/NoteInfoPanel.vue'
import { useTabStore } from '@/stores/tabs'
import { usePropStore } from '@/stores/properties'
import { useTocStore } from '@/stores/toc'
import { useSettingsStore } from '@/stores/settings'
import { useLockStore } from '@/stores/lock'
import { useSearchStore } from '@/stores/search'
import { showToast } from '@/utils/toast'
import { requestPasswordModal } from '@/composables/usePasswordModal'
import ePub from 'epubjs'
import 'highlight.js/styles/github.css'
import 'katex/dist/katex.min.css'
import { renderMarkdownHtml, renderPreviewMermaid } from '@/utils/markdown/render'
import { mdAssetsToRelativePaths, getExt, resolveRelativeSrc } from '@/utils/markdown/media'

defineProps<{ focusMode?: boolean }>()

const tabStore = useTabStore()
const propStore = usePropStore()
const tocStore = useTocStore()
const settingsStore = useSettingsStore()
const lockStore = useLockStore()
const searchStore = useSearchStore()

// 固定为左右结构，不可改变
const layoutOrientation = computed(() => 'horizontal')
const layoutReversed = computed(() => false)

const editorMainBodyClass = computed(() =>
  layoutOrientation.value === 'vertical' ? 'layout-v' : 'layout-h'
)
const dividerClass = computed(() =>
  layoutOrientation.value === 'vertical' ? 'divider-v' : 'divider-h'
)
const editorContentStyle = computed(() => {
  const flex = splitPreviewVisible.value ? editorRatio.value : 1
  const order = layoutReversed.value ? 2 : 0
  return { flex, order }
})
const previewPanelStyle = computed(() => {
  // 阅读模式：整页占满，不参与分栏比例
  if (isReadingMode.value) return { flex: 1, order: 2 }
  const flex = 1 - editorRatio.value
  const order = layoutReversed.value ? 0 : 2
  return { flex, order }
})

const isCurrentLocked = computed(() => {
  const tab = tabStore.activeTab
  if (!tab) return false
  return lockStore.isLocked(tab.path)
})

async function unlockCurrent() {
  const tab = tabStore.activeTab
  if (!tab) return
  try {
      const pwd = await requestPasswordModal('verify')
    if (!pwd) return
    const ok = await lockStore.verifyPassword(pwd)
    if (ok) {
      const lockPath = lockStore.findLockPath(tab.path)
      if (lockPath) await lockStore.unlockItem(lockPath)
      showToast('已解锁', 'success')
      await loadNote()
    } else {
      showToast('密码错误', 'error')
    }
  } catch { /* cancelled */ }
}

const showPreview = ref(false)

// 全局阅读模式（settings.json 持久化，所有标签页共用）：
// 阅读模式 = 整页只读渲染（编辑器与工具栏隐藏）；编辑模式 = 常规编辑视图
const isReadingMode = computed(() => settingsStore.readingMode)
// 预览面板可见：阅读模式整页显示，或编辑模式下手动开启分栏
const previewVisible = computed(() => isReadingMode.value || showPreview.value)
// 仅编辑模式下的左右分栏（含可拖拽分隔条）
const splitPreviewVisible = computed(() => showPreview.value && !isReadingMode.value)

const cursorLine = ref(0)
const cursorCol = ref(0)
const sourceText = ref('')
const currentFrontmatter = ref<Record<string, unknown>>({})
const sourceEditorRef = ref<InstanceType<typeof SourceEditor> | null>(null)
const editorMainRef = ref<HTMLElement | null>(null)

const previewPanelRef = ref<HTMLElement | null>(null)

// 分栏最小比例：允许拖到 0，即任一侧可占满整个编辑区宽度
const MIN_RATIO = 0
const editorRatio = ref(0.5)
const pendingScroll = ref<{ line: number; column: number; query: string; path: string } | null>(null)
let syncingScroll = false

function onEditorScroll(pct: number) {
  if (syncingScroll || !previewPanelRef.value) return
  syncingScroll = true
  const el = previewPanelRef.value
  el.scrollTop = pct * (el.scrollHeight - el.clientHeight)
  // 保存当前标签页的滚动位置
  const tab = tabStore.activeTab
  if (tab && previewVisible.value) {
    const previewPct = el.scrollHeight <= el.clientHeight ? 0 : el.scrollTop / (el.scrollHeight - el.clientHeight)
    tabStore.saveScrollPosition(tab.path, pct, previewPct)
  } else if (tab) {
    tabStore.saveScrollPosition(tab.path, pct, 0)
  }
  requestAnimationFrame(() => { syncingScroll = false })
}

function onCursorChange(line: number, col: number) {
  cursorLine.value = line
  cursorCol.value = col
}

function onPreviewScroll() {
  if (syncingScroll || !previewPanelRef.value || !sourceEditorRef.value) return
  syncingScroll = true
  const el = previewPanelRef.value
  const pct = el.scrollHeight <= el.clientHeight ? 0 : el.scrollTop / (el.scrollHeight - el.clientHeight)
  // 阅读模式下编辑器隐藏，无需双向同步滚动
  if (!isReadingMode.value) {
    sourceEditorRef.value.setScrollPercent(pct)
  }
  // 保存当前标签页的滚动位置
  const tab = tabStore.activeTab
  if (tab) {
    const editorPct = sourceEditorRef.value.getScrollPercent()
    tabStore.saveScrollPosition(tab.path, editorPct, pct)
  }
  requestAnimationFrame(() => { syncingScroll = false })
}

function startDrag(e: MouseEvent) {
  e.preventDefault()
  if (!editorMainRef.value) return
  const isVertical = layoutOrientation.value === 'vertical'
  const startCoord = isVertical ? e.clientY : e.clientX
  const startRatio = editorRatio.value
  const containerSize = isVertical
    ? editorMainRef.value.clientHeight - 5
    : editorMainRef.value.clientWidth - 5

  function onMouseMove(ev: MouseEvent) {
    if (!containerSize) return
    const rawDelta = (isVertical ? ev.clientY : ev.clientX) - startCoord
    const delta = layoutReversed.value ? -rawDelta : rawDelta
    const newRatio = startRatio + delta / containerSize
    editorRatio.value = Math.max(MIN_RATIO, Math.min(1 - MIN_RATIO, newRatio))
  }

  function onMouseUp() {
    document.removeEventListener('mousemove', onMouseMove)
    document.removeEventListener('mouseup', onMouseUp)
    document.body.style.cursor = ''
    document.body.style.userSelect = ''
  }

  document.body.style.cursor = isVertical ? 'row-resize' : 'col-resize'
  document.body.style.userSelect = 'none'
  document.addEventListener('mousemove', onMouseMove)
  document.addEventListener('mouseup', onMouseUp)
}

const previewHtml = ref('')

let previewTimer: ReturnType<typeof setTimeout> | null = null

function updatePreview() {
  if (previewTimer) clearTimeout(previewTimer)
  previewTimer = setTimeout(async () => {
    const body = sourceText.value
    if (!body) {
      previewHtml.value = ''
      return
    }
    try {
      const notePath = tabStore.activeTab?.path || ''
      previewHtml.value = await renderMarkdownHtml(body, notePath)
      await nextTick()
      if (previewPanelRef.value) {
        renderPreviewMermaid(previewPanelRef.value, settingsStore.activeEditorTheme())
      }
    } catch {
      previewHtml.value = ''
    }
  }, 150)
}

let fileSeq = 0

function fileExtFromFile(file: File): string {
  if (file.name && file.name.includes('.')) {
    return file.name.split('.').pop()!.toLowerCase()
  }
  const map: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg', 'application/pdf': 'pdf', 'application/epub+zip': 'epub' }
  return map[file.type] || file.type.split('/').pop() || 'bin'
}

async function handleDroppedFiles(files: File[]) {
  for (const file of files) {
    const ext = fileExtFromFile(file)
    const baseName = file.name ? file.name.replace(/\.[^.]+$/, '') : 'file'
    const fileName = `${baseName}-${Date.now()}-${++fileSeq}.${ext}`
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => {
          const r = reader.result as string
          const i = r.indexOf(',')
          resolve(i >= 0 ? r.slice(i + 1) : r)
        }
        reader.onerror = reject
        reader.readAsDataURL(file)
      })
      const savedPath = await window.api.fs.saveImage(base64, fileName)
      const tab = tabStore.activeTab
      const noteDir = tab?.path.includes('/') ? tab.path.substring(0, tab.path.lastIndexOf('/')) : ''
      const depth = noteDir ? noteDir.split('/').length : 0
      const relativePath = depth > 0 ? '../'.repeat(depth) + savedPath : savedPath
      const isImage = file.type.startsWith('image/')
      const md = isImage ? `![](${relativePath})` : `[${file.name || fileName}](${relativePath})`
      sourceEditorRef.value?.insertAtCursor(md)
    } catch (e) {
      console.error('插入文件失败:', e)
      showToast('插入文件失败', 'error')
    }
  }
}

function onEditorPaste(e: ClipboardEvent) {
  const files = Array.from(e.clipboardData?.files || [])
  if (files.length === 0) {
    const text = (e.clipboardData?.getData('text/plain') || '').trim()
    if (isBareURL(text)) {
      e.preventDefault()
      e.stopPropagation()
      fetchTitleAndInsert(text)
    }
    return
  }
  e.preventDefault()
  e.stopPropagation()
  handleDroppedFiles(files)
}

function isBareURL(text: string): boolean {
  return /^https?:\/\/\S+$/.test(text)
}

async function fetchTitleAndInsert(url: string) {
  try {
    const title = await window.api.web.fetchTitle(url)
    const md = title ? `[${title}](${url})` : `[${url}](${url})`
    sourceEditorRef.value?.insertAtCursor(md)
  } catch {
    sourceEditorRef.value?.insertAtCursor(`[${url}](${url})`)
  }
}

function onEditorDragOver(e: DragEvent) {
  if (e.dataTransfer?.types.includes('Files')) {
    e.preventDefault()
  }
}

function onEditorDrop(e: DragEvent) {
  if (!e.dataTransfer) return
  const files = Array.from(e.dataTransfer.files || [])
  if (files.length === 0) return
  e.preventDefault()
  handleDroppedFiles(files)
}

let saveTimer: ReturnType<typeof setTimeout> | null = null
let saveTimerPath: string | null = null
let isLoadingNote = false

function parseNoteContent(raw: string): { frontmatter: Record<string, unknown>; body: string } {
  const trimmed = raw.trimStart()
  if (!trimmed.startsWith('---')) return { frontmatter: {}, body: raw }
  const rest = trimmed.slice(3)
  const end = rest.indexOf('\n---')
  if (end === -1) return { frontmatter: {}, body: raw }
  const yamlStr = rest.slice(0, end)
  const body = rest.slice(end + 4).replace(/^\n+/, '')
  const fm: Record<string, unknown> = {}
  for (const line of yamlStr.split('\n')) {
    const colonIdx = line.indexOf(':')
    if (colonIdx === -1) continue
    const k = line.slice(0, colonIdx).trim()
    let v: unknown = line.slice(colonIdx + 1).trim()
    if (v === '') v = null
    else if (v === 'true') v = true
    else if (v === 'false') v = false
    else if (typeof v === 'string' && v.startsWith('[') && v.endsWith(']')) {
      v = v.slice(1, -1).split(',').map((s: string) => s.trim()).filter(Boolean)
    } else if (typeof v === 'string' && /^"-?.*"$/.test(v)) {
      v = v.slice(1, -1)
    } else if (/^-?\d+$/.test(v as string)) {
      v = parseInt(v as string, 10)
    } else if (/^-?\d+\.\d+$/.test(v as string)) {
      v = parseFloat(v as string)
    }
    fm[k] = v
  }
  return { frontmatter: fm, body }
}

const fileSize = ref('')

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}

async function loadFileSize() {
  const tab = tabStore.activeTab
  if (!tab) return
  const info = await window.api.fs.stat(tab.path)
  fileSize.value = info ? formatFileSize(info.size) : ''
}

const wordCount = computed(() => {
  const text = sourceText.value
  if (!text.trim()) return 0
  const chinese = (text.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) || []).length
  const english = text.replace(/[\u4e00-\u9fff\u3400-\u4dbf]/g, ' ').split(/\s+/).filter(w => w.length > 0).length
  return chinese + english
})

const PREVIEWABLE_MEDIA = ['pdf', 'epub']

async function resolveToVaultRelative(href: string): Promise<string> {
  const tab = tabStore.activeTab
  if (!tab) return href
  if (href.startsWith('/') || href.startsWith('http')) return href
  if (href.startsWith('assets/') || href.startsWith('assets\\')) return href
  const noteDir = tab.path.includes('/') ? tab.path.substring(0, tab.path.lastIndexOf('/')) : ''
  if (!noteDir) return href
  const parts = noteDir.split('/')
  const upMatches = href.match(/^(\.\.\/)+/)
  const upCount = upMatches ? upMatches[0].length / 3 : 0
  const cleanHref = href.replace(/^(\.\.\/)+/, '')
  const baseParts = parts.slice(0, parts.length - upCount)
  return [...baseParts, ...cleanHref.split('/')].join('/')
}

async function resolveToAbsolute(vaultRelativePath: string): Promise<string> {
  const vaultPath = await window.api.fs.getVaultPath()
  return vaultPath + '/' + vaultRelativePath
}

async function handlePreviewClick(e: MouseEvent) {
  const target = e.target as HTMLElement

  const copyBtn = target.closest('.code-block-copy') as HTMLElement | null
  if (copyBtn) {
    const wrapper = copyBtn.closest('.code-block-wrapper')
    const codeEl = wrapper?.querySelector('code')
    if (codeEl) {
      const text = Array.from(codeEl.querySelectorAll('.hljs-cl'))
        .map(el => el.textContent || '')
        .join('\n') || codeEl.textContent || ''
      navigator.clipboard.writeText(text)
      copyBtn.classList.add('copied')
      copyBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>'
      setTimeout(() => {
        copyBtn.classList.remove('copied')
        copyBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>'
      }, 1500)
    }
    return
  }

  const imgEl = target.closest('img') as HTMLImageElement | null
  if (imgEl) {
    const src = imgEl.getAttribute('src')
    if (src) {
      const allImgs = collectPreviewImages()
      const index = allImgs.indexOf(src)
      openImgViewer(allImgs, index >= 0 ? index : 0)
    }
    return
  }

  const linkEl = target.closest('a') as HTMLAnchorElement | null
  if (!linkEl) return
  let href = linkEl.getAttribute('href') || ''
  if (!href) return

  if (href.startsWith('#')) {
    e.preventDefault()
    try { href = decodeURIComponent(href) } catch {}
    const id = href.slice(1)
    const el = previewPanelRef.value?.querySelector(`#${id}`)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
    return
  }

  e.preventDefault()
  e.stopPropagation()

  openVaultLink(href)
}

/** 打开一个笔记内链接 —— 阅读预览点击与编辑器 ⌘+点击 共用的分发逻辑 */
async function openVaultLink(rawHref: string) {
  let href = rawHref
  try { href = decodeURIComponent(href) } catch {}

  if (href.startsWith('http://') || href.startsWith('https://')) {
    // 外部网页在应用内标签页打开（与笔记标签并列，target=_blank 由主进程统一转发）
    tabStore.openWebTab(href)
    return
  }

  const vaultRelative = await resolveToVaultRelative(href)
  const ext = getExt(vaultRelative)

  if (ext === 'md') {
    const data = await window.api.fs.readNote(vaultRelative)
    if (data) {
      tabStore.openTab(vaultRelative)
    } else {
      showToast('笔记不存在: ' + vaultRelative, 'error')
    }
    return
  }

  if (PREVIEWABLE_MEDIA.includes(ext)) {
    if (ext === 'epub') {
      openEpubPreview(vaultRelative)
    } else {
      let decodedPath = vaultRelative
      try { decodedPath = decodeURIComponent(vaultRelative) } catch {}
      openPdfPreview(decodedPath)
    }
    return
  }

  const absolutePath = await resolveToAbsolute(vaultRelative)
  window.api.shell.openInFinder(absolutePath)
}

/** 实时预览模式下的 ⌘/Ctrl+点击:图片进查看器,链接按 openVaultLink 分发 */
function handleLiveOpen(target: { kind: 'link' | 'image'; href: string; text: string }) {
  if (target.kind === 'image') {
    const src = resolveRelativeSrc(target.href, tabStore.activeTab?.path || '')
    if (src) openImgViewer([src], 0)
    return
  }
  void openVaultLink(target.href)
}

const epubPreviewOpen = ref(false)
const epubPreviewRef = ref<HTMLElement | null>(null)
const epubTocOpen = ref(false)
const epubTocItems = ref<{ label: string; href: string }[]>([])
const epubLoading = ref(false)
const epubMeta = ref<{ title?: string; author?: string } | null>(null)
const epubFontSize = ref(100)
const epubProgress = ref('')
let epubRendition: any = null
let epubBook: any = null
let epubReady = false
const epubBookPath = ref('')
const epubRestoredHint = ref(false)
const epubSearchOpen = ref(false)
const epubSearchQuery = ref('')
const epubSearchResults = ref<{ cfi: string; excerpt: string }[]>([])
const epubSearching = ref(false)
const epubSearchDone = ref(false)
const epubSearchInputRef = ref<HTMLInputElement | null>(null)
const epubActiveSearchQuery = ref('')

async function openEpubPreview(vaultRelativePath: string) {
  epubPreviewOpen.value = true
  epubTocOpen.value = false
  epubSearchOpen.value = false
  epubSearchQuery.value = ''
  epubSearchResults.value = []
  epubSearchDone.value = false
  epubActiveSearchQuery.value = ''
  epubReady = false
  epubLoading.value = true
  epubMeta.value = null
  epubFontSize.value = 100
  epubProgress.value = ''
  epubRestoredHint.value = false
  await nextTick()
  if (!epubPreviewRef.value) return
  if (epubRendition) {
    epubRendition.destroy()
    epubRendition = null
  }
  try {
    let decodedPath = vaultRelativePath
    try { decodedPath = decodeURIComponent(vaultRelativePath) } catch {}
    epubBookPath.value = decodedPath

    const data = await window.api.fs.readAssetBuffer(decodedPath)
    if (!data) {
      showToast('无法读取 EPUB 文件', 'error')
      epubPreviewOpen.value = false
      return
    }
    epubBook = ePub(data instanceof ArrayBuffer ? data : new Uint8Array(data))
    const meta = await epubBook.loaded.metadata
    epubMeta.value = { title: meta.title, author: meta.creator }

    const savedState = await window.api.epub.loadState(decodedPath)
    if (savedState) {
      epubFontSize.value = savedState.fontSize || 100
    } else {
      epubFontSize.value = 100
    }

    epubRendition = epubBook.renderTo(epubPreviewRef.value, {
      width: '100%',
      height: '100%',
      flow: 'paginated'
    })
    epubRendition.on('relocated', updateEpubProgress)
    epubRendition.hooks.render.register(applyEpubHighlight)

    const isDark = settingsStore.theme === 'dark'
    const styles = getComputedStyle(document.documentElement)
    epubRendition.themes.register('nota', {
      body: { background: isDark ? styles.getPropertyValue('--bg-primary') : styles.getPropertyValue('--bg-primary'), color: isDark ? styles.getPropertyValue('--text-primary') : styles.getPropertyValue('--text-primary') },
      a: { color: styles.getPropertyValue('--accent') },
      img: { 'max-width': '100%', height: 'auto' },
      '.epub-search-mark': { background: styles.getPropertyValue('--accent-hover'), color: styles.getPropertyValue('--bg-primary'), padding: '0 2px', 'border-radius': '2px' }
    })
    epubRendition.themes.select('nota')
    applyEpubFontSize()

    if (savedState?.cfi) {
      await epubRendition.display(savedState.cfi)
      epubRestoredHint.value = true
      setTimeout(() => { epubRestoredHint.value = false }, 2500)
    } else {
      await epubRendition.display()
    }
    epubReady = true
    epubLoading.value = false

    const nav = await epubBook.loaded.navigation
    epubTocItems.value = flattenToc(nav.toc)
  } catch (err) {
    console.error('[EPUB] error:', err)
    showToast('EPUB 预览失败', 'error')
    epubPreviewOpen.value = false
  }
}

let epubPrevCfi: string | null = null
let epubNextCfi: string | null = null

function handleEpubKeydown(e: KeyboardEvent) {
  if (!epubReady) return
  if (e.key === 'ArrowLeft') { e.preventDefault(); epubPrev() }
  if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); epubNext() }
  if (e.key === 'Escape') {
    if (epubSearchOpen.value) { toggleEpubSearch(); return }
    closeEpubPreview()
  }
  if ((e.metaKey || e.ctrlKey) && e.key === 'f') {
    e.preventDefault()
    epubSearchOpen.value = true
    epubTocOpen.value = false
    nextTick(() => epubSearchInputRef.value?.focus())
  }
}

function updateEpubProgress(loc?: any) {
  try {
    const location = loc || epubRendition?.currentLocation()
    if (location?.start?.percentage != null) {
      epubProgress.value = `${Math.round(location.start.percentage * 100)}%`
    }
  } catch {}
}

async function saveEpubState() {
  if (!epubBookPath.value || !epubRendition) return
  try {
    const loc = epubRendition.currentLocation()
    const cfi = loc?.start?.cfi || ''
    const percentage = loc?.start?.percentage != null ? loc.start.percentage : 0
    await window.api.epub.saveState(epubBookPath.value, {
      cfi,
      percentage,
      flow: 'paginated',
      fontSize: epubFontSize.value,
      updatedAt: Date.now()
    })
  } catch {}
}

async function closeEpubPreview() {
  await saveEpubState()
  epubPreviewOpen.value = false
}

async function epubSearch() {
  const q = epubSearchQuery.value.trim()
  if (!q || !epubBook || epubSearching.value) return
  epubSearching.value = true
  epubSearchResults.value = []
  epubSearchDone.value = false
  try {
    const items: { cfi: string; excerpt: string }[] = []
    const spine = epubBook.spine
    for (let i = 0; i < spine.length; i++) {
      const section = spine.get(i)
      if (!section) continue
      try {
        await section.load()
        const matches = section.find(q)
        for (const m of matches) {
          items.push({ cfi: m.cfi, excerpt: highlightMatch(m.excerpt, q) })
        }
        if (items.length >= 100) break
      } catch { continue }
    }
    epubSearchResults.value = items
  } catch (err) {
    console.error('[EPUB] search error:', err)
  }
  epubSearching.value = false
  epubSearchDone.value = true
}

function highlightMatch(text: string, query: string): string {
  if (!query) return text
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`(${escaped})`, 'gi')
  return text.replace(re, '<mark>$1</mark>')
}

async function epubGotoSearchResult(cfi: string) {
  if (epubReady && epubRendition) {
    epubActiveSearchQuery.value = epubSearchQuery.value.trim()
    await epubRendition.display(cfi)
    for (const c of epubRendition.getContents()) {
      applyEpubHighlight({ contents: c })
    }
  }
}

function toggleEpubToc() {
  epubTocOpen.value = !epubTocOpen.value
  epubSearchOpen.value = false
}

function toggleEpubSearch() {
  epubSearchOpen.value = !epubSearchOpen.value
  epubTocOpen.value = false
  if (!epubSearchOpen.value) {
    clearEpubSearchHighlight()
  } else {
    nextTick(() => epubSearchInputRef.value?.focus())
  }
}

function clearEpubSearchHighlight() {
  epubActiveSearchQuery.value = ''
  epubSearchResults.value = []
  epubSearchDone.value = false
  removeEpubHighlightsFromContents()
}

function removeEpubHighlightsFromContents() {
  if (!epubRendition) return
  try {
    const contents = epubRendition.getContents()
    for (const c of contents) {
      const doc = c.document
      if (!doc) continue
      const style = doc.getElementById('epub-search-highlight-style')
      if (style) style.remove()
      const marks = doc.querySelectorAll('.epub-search-mark')
      marks.forEach(mark => {
        const parent = mark.parentNode
        if (!parent) return
        parent.replaceChild(doc.createTextNode(mark.textContent || ''), mark)
      })
      doc.body.normalize()
    }
  } catch {}
}

function applyEpubHighlight(view: any) {
  try {
    const doc = view?.contents?.document as Document | undefined
    if (!doc?.body) return

    // 先清理旧的高亮标记（防止缓存残留）
    const oldStyle = doc.getElementById('epub-search-highlight-style')
    if (oldStyle) oldStyle.remove()
    const oldMarks = doc.querySelectorAll('.epub-search-mark')
    oldMarks.forEach(mark => {
      const parent = mark.parentNode
      if (!parent) return
      parent.replaceChild(doc.createTextNode(mark.textContent || ''), mark)
    })

    const q = epubActiveSearchQuery.value.trim()
    if (!q) { doc.body.normalize(); return }

    const style = doc.createElement('style')
    style.id = 'epub-search-highlight-style'
    const styles = getComputedStyle(document.documentElement)
    style.textContent = `.epub-search-mark{background:${styles.getPropertyValue('--accent-hover')};color:${styles.getPropertyValue('--bg-primary')};padding:0 2px;border-radius:2px}`
    doc.head.appendChild(style)

    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const re = new RegExp(escaped, 'gi')
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT)
    const textNodes: Text[] = []
    while (walker.nextNode()) textNodes.push(walker.currentNode as Text)

    for (const textNode of textNodes) {
      const parent = textNode.parentNode
      if (!parent || parent.nodeName === 'MARK') continue
      const text = textNode.textContent || ''
      re.lastIndex = 0
      const parts: Node[] = []
      let lastIdx = 0
      let match: RegExpExecArray | null
      while ((match = re.exec(text)) !== null) {
        if (match.index > lastIdx) {
          parts.push(doc.createTextNode(text.slice(lastIdx, match.index)))
        }
        const mark = doc.createElement('mark')
        mark.className = 'epub-search-mark'
        mark.textContent = match[0]
        parts.push(mark)
        lastIdx = re.lastIndex
      }
      if (parts.length > 0) {
        if (lastIdx < text.length) {
          parts.push(doc.createTextNode(text.slice(lastIdx)))
        }
        for (const part of parts) parent.insertBefore(part, textNode)
        parent.removeChild(textNode)
      }
    }
  } catch { /* ignore highlight errors */ }
}

function epubFontDown() {
  epubFontSize.value = Math.max(60, epubFontSize.value - 10)
  applyEpubFontSize()
}

function epubFontUp() {
  epubFontSize.value = Math.min(200, epubFontSize.value + 10)
  applyEpubFontSize()
}

function applyEpubFontSize() {
  if (!epubRendition) return
  epubRendition.themes.fontSize(`${epubFontSize.value}%`)
}

function flattenToc(items: any[], result: { label: string; href: string }[] = []): { label: string; href: string }[] {
  for (const item of items) {
    result.push({ label: item.label.trim(), href: item.href })
    if (item.subitems) flattenToc(item.subitems, result)
  }
  return result
}

function epubPrev() { if (epubReady && epubRendition) epubRendition.prev() }
function epubNext() { if (epubReady && epubRendition) epubRendition.next() }
function epubGoto(href: string) {
  if (epubReady && epubRendition) epubRendition.display(href)
}

watch([epubTocOpen, epubSearchOpen], () => {
  setTimeout(() => epubRendition?.resize(), 150)
})

watch(epubPreviewOpen, (open) => {
  if (!open) {
    if (epubRendition) {
      epubRendition.destroy()
      epubRendition = null
    }
    epubBook = null
  }
})

const mediaPreviewOpen = ref(false)
const mediaPreviewSrc = ref('')
const pdfPage = ref<number | null>(null)
let pdfVaultPath = ''

async function openPdfPreview(vaultPath: string) {
  pdfVaultPath = vaultPath
  const saved = await window.api.epub.loadState(vaultPath)
  pdfPage.value = saved?.percentage != null ? Math.round(saved.percentage) : null
  let src = 'nota-vault://' + vaultPath
  if (pdfPage.value) src += '#page=' + pdfPage.value
  mediaPreviewSrc.value = src
  mediaPreviewOpen.value = true
}

async function onPdfPageChange() {
  if (!pdfVaultPath) return
  const page = pdfPage.value
  if (!page || page < 1) return
  await window.api.epub.saveState(pdfVaultPath, {
    cfi: '',
    percentage: page,
    flow: 'paginated',
    fontSize: 100,
    updatedAt: Date.now()
  })
  let src = 'nota-vault://' + pdfVaultPath
  if (page > 1) src += '#page=' + page
  mediaPreviewSrc.value = src
}

const imgViewerOpen = ref(false)
const imgViewerList = ref<string[]>([])
const imgViewerIndex = ref(0)
const imgViewerZoom = ref(1)
const imgViewerPan = ref({ x: 0, y: 0 })
const imgViewerOverlayRef = ref<HTMLElement | null>(null)
let imgIsPanning = false
let imgPanStart = { x: 0, y: 0 }
let imgPanOffsetStart = { x: 0, y: 0 }

function openImgViewer(srcList: string[], index: number) {
  imgViewerList.value = srcList
  imgViewerIndex.value = index
  imgViewerZoom.value = 1
  imgViewerPan.value = { x: 0, y: 0 }
  imgViewerOpen.value = true
  nextTick(() => {
    imgViewerOverlayRef.value?.focus()
  })
}

function closeImgViewer() {
  imgViewerOpen.value = false
}

function imgZoomIn() {
  imgViewerZoom.value = Math.min(imgViewerZoom.value * 1.25, 10)
}

function imgZoomOut() {
  imgViewerZoom.value = Math.max(imgViewerZoom.value / 1.25, 0.1)
  if (imgViewerZoom.value <= 1) {
    imgViewerPan.value = { x: 0, y: 0 }
  }
}

function imgZoomReset() {
  imgViewerZoom.value = 1
  imgViewerPan.value = { x: 0, y: 0 }
}

function onImgWheel(e: WheelEvent) {
  if (e.deltaY < 0) {
    imgZoomIn()
  } else {
    imgZoomOut()
  }
}

function onImgMouseDown(e: MouseEvent) {
  if (imgViewerZoom.value <= 1) return
  imgIsPanning = true
  imgPanStart = { x: e.clientX, y: e.clientY }
  imgPanOffsetStart = { ...imgViewerPan.value }
}

function onImgMouseMove(e: MouseEvent) {
  if (!imgIsPanning) return
  imgViewerPan.value = {
    x: imgPanOffsetStart.x + (e.clientX - imgPanStart.x),
    y: imgPanOffsetStart.y + (e.clientY - imgPanStart.y)
  }
}

function onImgMouseUp() {
  imgIsPanning = false
}

function imgPrev() {
  if (imgViewerIndex.value > 0) {
    imgViewerIndex.value--
    imgViewerZoom.value = 1
    imgViewerPan.value = { x: 0, y: 0 }
  }
}

function imgNext() {
  if (imgViewerIndex.value < imgViewerList.value.length - 1) {
    imgViewerIndex.value++
    imgViewerZoom.value = 1
    imgViewerPan.value = { x: 0, y: 0 }
  }
}

function collectPreviewImages(): string[] {
  const panel = previewPanelRef.value
  if (!panel) return []
  const imgs = panel.querySelectorAll<HTMLImageElement>('.preview-content img')
  return Array.from(imgs).map(img => img.getAttribute('src') || '').filter(Boolean)
}

function handleImgViewerKeydown(e: KeyboardEvent) {
  if (!imgViewerOpen.value) return
  const tag = (e.target as HTMLElement).tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA') return
  if (e.key === 'Escape') {
    closeImgViewer()
  } else if (e.key === 'ArrowLeft') {
    imgPrev()
  } else if (e.key === 'ArrowRight') {
    imgNext()
  } else if (e.key === '+' || e.key === '=') {
    imgZoomIn()
  } else if (e.key === '-') {
    imgZoomOut()
  } else if (e.key === '0') {
    imgZoomReset()
  } else {
    return
  }
  e.preventDefault()
  e.stopPropagation()
}

async function loadNote() {
  const tab = tabStore.activeTab
  if (!tab) return
  isLoadingNote = true
  const data = await window.api.fs.readNote(tab.path)
  if (data) {
    sourceText.value = data.body
    currentFrontmatter.value = data.frontmatter || {}
    propStore.load(tab.path, data.frontmatter)
    tocStore.parse(data.body, tab.path)
    tabStore.noteCache[tab.path] = { ...data, body: data.body }
  } else {
    sourceText.value = ''
    currentFrontmatter.value = {}
    propStore.reset()
    tocStore.clear()
  }
  loadFileSize()
  updatePreview()
  await nextTick()
  isLoadingNote = false
  tryApplyScroll()
}

function tryApplyScroll() {
  if (!pendingScroll.value) return
  if (isLoadingNote) return
  const tab = tabStore.activeTab
  if (!tab || tab.path !== pendingScroll.value.path) return

  nextTick(() => {
    if (!pendingScroll.value) return
    if (isLoadingNote) return
    const t = tabStore.activeTab
    if (!t || t.path !== pendingScroll.value.path) return
    sourceEditorRef.value?.focusSearch(
      pendingScroll.value.query,
      pendingScroll.value.line,
      pendingScroll.value.column
    )
    pendingScroll.value = null
  })
}

async function saveNote(targetPath?: string | null, showSuccessToast = false) {
  const tab = targetPath
    ? tabStore.tabs.find(t => t.path === targetPath)
    : tabStore.activeTab
  if (!tab) return

  const cachedEntry = tabStore.noteCache[tab.path]
  if (!sourceText.value.trim() && cachedEntry && !showSuccessToast) {
    const cachedText = cachedEntry.body?.trim() || ''
    if (cachedText) return
  }

  const md = mdAssetsToRelativePaths(sourceText.value, tab.path)

  try {
    // toRaw 剥离 reactive 代理：嵌套数组(如 tags)是 Proxy 时无法通过 IPC 序列化
    const fm = { ...toRaw(currentFrontmatter.value) }
    await window.api.fs.writeNote(tab.path, md, fm)
    tabStore.noteCache[tab.path] = { frontmatter: fm, body: sourceText.value, path: tab.path }
    tabStore.markClean(tab.id)
    if (!targetPath || targetPath === tabStore.activeTab?.path) {
      loadFileSize()
    }
    if (showSuccessToast) showToast('已保存', 'success')
  } catch (e) {
    console.error('保存失败:', e)
    showToast('保存失败', 'error')
  }
}

function flushSave() {
  if (saveTimer) {
    clearTimeout(saveTimer)
    saveTimer = null
    const path = saveTimerPath
    saveTimerPath = null
    saveNote(path)
  }
}

watch(sourceText, (val) => {
  if (isLoadingNote) return
  const tab = tabStore.activeTab
  if (tab) {
    tocStore.parse(val, tab.path)
    tabStore.markDirty(tab.id)
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
      saveTimer = null
      saveTimerPath = null
      saveNote()
    }, 1000)
    saveTimerPath = tab.path
  }
  updatePreview()
})

// 属性面板修改 → 同步 currentFrontmatter,复用同一防抖保存(正文与属性单一写盘路径,避免互相覆盖)
watch(() => propStore.fields, () => {
  if (isLoadingNote) return
  const tab = tabStore.activeTab
  if (!tab) return
  if (propStore.notePath !== tab.path) return
  const snapshot = JSON.parse(JSON.stringify(propStore.fields)) as Record<string, unknown>
  if (JSON.stringify(snapshot) === JSON.stringify(toRaw(currentFrontmatter.value))) return
  currentFrontmatter.value = snapshot
  tabStore.markDirty(tab.id)
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    saveTimer = null
    saveTimerPath = null
    saveNote()
  }, 1000)
  saveTimerPath = tab.path
}, { deep: true })

const tocOpen = ref(false)

function jumpToLine(line: number) {
  sourceEditorRef.value?.focusLine(line)
  tocOpen.value = false
}

watch(() => tabStore.activeTabId, async (newId, oldId) => {
  // 保存旧标签页的滚动位置
  if (oldId && sourceEditorRef.value) {
    const oldTab = tabStore.tabs.find(t => t.id === oldId)
    if (oldTab) {
      const editorPct = sourceEditorRef.value.getScrollPercent()
      let previewPct = 0
      if (previewPanelRef.value) {
        previewPct = previewPanelRef.value.scrollHeight <= previewPanelRef.value.clientHeight
          ? 0
          : previewPanelRef.value.scrollTop / (previewPanelRef.value.scrollHeight - previewPanelRef.value.clientHeight)
      }
      tabStore.saveScrollPosition(oldTab.path, editorPct, previewPct)
    }
  }

  flushSave()
  await loadNote()

  // 恢复新标签页的滚动位置
  const newTab = tabStore.activeTab
  if (newTab && sourceEditorRef.value) {
    const pos = tabStore.getScrollPosition(newTab.path)
    await nextTick()
    sourceEditorRef.value.setScrollPercent(pos.editor)
    if (previewPanelRef.value && previewVisible.value) {
      previewPanelRef.value.scrollTop = pos.preview * (previewPanelRef.value.scrollHeight - previewPanelRef.value.clientHeight)
    }
  }
})

watch(isCurrentLocked, (locked) => {
  if (!locked) loadNote()
})

watch(() => searchStore.navigateTo, (nav) => {
  if (!nav) return
  pendingScroll.value = { ...nav }
  searchStore.navigateTo = null
  tryApplyScroll()
}, { deep: true, immediate: true })

function handleSaveNote() {
  if (saveTimer) {
    clearTimeout(saveTimer)
    saveTimer = null
    saveTimerPath = null
  }
  saveNote(undefined, true)
}

function handleKeyDown(e: KeyboardEvent) {
  if (epubPreviewOpen.value) {
    handleEpubKeydown(e)
  }
}

onMounted(() => {
  document.addEventListener('tab-refresh', loadNote)
  document.addEventListener('save-note', handleSaveNote)
  document.addEventListener('keydown', handleKeyDown)
  window.addEventListener('keydown', handleImgViewerKeydown)
  document.addEventListener('focus-mode-enter', onFocusModeEnter)
  document.addEventListener('focus-mode-exit', onFocusModeExit)
  loadNote()
})

let focusPreviewWasShown = true
function onFocusModeEnter() {
  if (settingsStore.focusHidePreview && showPreview.value) {
    focusPreviewWasShown = true
    showPreview.value = false
  }
}
function onFocusModeExit() {
  if (settingsStore.focusHidePreview && focusPreviewWasShown && !showPreview.value) {
    showPreview.value = true
  }
}

onBeforeUnmount(() => {
  flushSave()
  if (previewTimer) {
    clearTimeout(previewTimer)
    previewTimer = null
  }
  document.removeEventListener('tab-refresh', loadNote)
  document.removeEventListener('save-note', handleSaveNote)
  document.removeEventListener('keydown', handleKeyDown)
  window.removeEventListener('keydown', handleImgViewerKeydown)
  document.removeEventListener('focus-mode-enter', onFocusModeEnter)
  document.removeEventListener('focus-mode-exit', onFocusModeExit)
  if (epubRendition) {
    saveEpubState()
    epubRendition.destroy()
    epubRendition = null
  }
  epubBook = null
})
</script>

<!-- 全局 prose/code-block/callout 样式已迁移至 main.css -->

<style scoped>
.editor-container {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--bg-editor);
  -webkit-app-region: no-drag;
}

.editor-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  position: relative;
}

.editor-status-bar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
  padding: 2px 16px;
  border-top: 1px solid var(--border-color);
  font-size: var(--fs-12);
  color: var(--text-tertiary);
  background: var(--bg-editor);
}

.status-sep {
  color: var(--border-color);
}

.editor-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  min-width: 0;
}

.editor-main-body {
  flex: 1;
  display: flex;
  overflow: hidden;
  min-width: 0;
}

.editor-main-body.layout-v {
  flex-direction: column;
}

.editor-content {
  overflow: hidden;
  position: relative;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.editor-divider {
  flex-shrink: 0;
  background: var(--border-color);
  transition: background 0.15s;
  position: relative;
}

.editor-divider.divider-h {
  width: 3px;
  cursor: col-resize;
}

.editor-divider.divider-v {
  height: 3px;
  cursor: row-resize;
}

.editor-divider:hover,
.editor-divider:active {
  background: var(--accent);
}

.preview-panel {
  overflow-y: auto;
  background: var(--bg-editor);
  min-width: 0;
  min-height: 0;
}

/* 阅读模式：整页独占，去掉分栏边线 */
.preview-panel.reading {
  border-left: none;
}

/* ═══════════════════════════════════════════════════════════
   预览切换按钮
   ═══════════════════════════════════════════════════════════ */

.fab-container {
  position: absolute;
  top: 8px;
  right: 12px;
  z-index: 20;
}

.fab-items {
  display: flex;
  flex-direction: column;
  gap: 6px;
  align-items: center;
}

.fab-btn {
  width: 34px;
  height: 34px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-surface);
  border: 1px solid var(--border-light);
  border-radius: 50%;
  color: var(--text-tertiary);
  box-shadow: var(--shadow-sm);
  cursor: pointer;
  flex-shrink: 0;
  transition: background 0.15s ease,
              color 0.15s ease,
              box-shadow 0.15s ease;
}

.fab-btn:hover {
  color: var(--text-primary);
  background: var(--bg-hover);
  box-shadow: var(--shadow-md);
}

.fab-btn.active {
  background: var(--accent);
  color: var(--text-inverse);
  border-color: var(--accent);
}

.epub-overlay {
  position: fixed;
  inset: 0;
  background: var(--bg-overlay);
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
}

.epub-modal {
  width: 90%;
  max-width: 900px;
  height: 85vh;
  background: var(--bg-primary);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-lg);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.epub-modal-header {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 16px;
  border-bottom: 1px solid var(--border-color);
  flex-shrink: 0;
}

.epub-header-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.epub-header-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.epub-modal-title {
  font-size: var(--fs-14);
  font-weight: 500;
  color: var(--text-secondary);
  line-height: 1.4;
  flex: 1;
  min-width: 0;
}

.epub-modal-author {
  font-size: var(--fs-12);
  color: var(--text-tertiary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 200px;
}

.epub-modal-header-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.epub-toc-btn {
  font-size: var(--fs-12);
  padding: 3px 10px;
  border-radius: var(--radius-xs);
  color: var(--text-tertiary);
  transition: all 0.15s;
}

.epub-toc-btn:hover {
  color: var(--accent);
  background: var(--accent-light);
}

.epub-font-btn {
  font-size: var(--fs-12);
  font-weight: 600;
  padding: 3px 8px;
  border-radius: var(--radius-xs);
  color: var(--text-tertiary);
  transition: all 0.15s;
}

.epub-font-btn:hover {
  color: var(--accent);
  background: var(--accent-light);
}

.epub-modal-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  padding: 8px 16px;
  border-top: 1px solid var(--border-color);
  flex-shrink: 0;
}

.epub-progress {
  font-size: var(--fs-12);
  color: var(--text-tertiary);
}

.epub-loading {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  background: var(--bg-primary);
  z-index: 2;
  font-size: var(--fs-14);
  color: var(--text-tertiary);
}

.epub-loading-spinner {
  width: 28px;
  height: 28px;
  border: 2px solid var(--border-color);
  border-top-color: var(--accent);
  border-radius: 50%;
  animation: epub-spin 0.6s linear infinite;
}

@keyframes epub-spin {
  to { transform: rotate(360deg); }
}

.epub-modal-close {
  display: flex;
  align-items: center;
  color: var(--text-tertiary);
  border-radius: var(--radius-xs);
}

.epub-modal-close:hover {
  color: var(--text-primary);
  background: var(--bg-hover);
}

.epub-modal-content {
  flex: 1;
  display: flex;
  overflow: hidden;
  position: relative;
}

.epub-toc-panel {
  width: 220px;
  flex-shrink: 0;
  border-right: 1px solid var(--border-color);
  background: var(--bg-secondary);
  overflow-y: auto;
  padding: 8px 0;
}

.epub-toc-item {
  padding: 6px 14px;
  font-size: var(--fs-12);
  color: var(--text-secondary);
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: all 0.1s;
}

.epub-toc-item:hover {
  color: var(--text-primary);
  background: var(--accent-light);
}

.epub-toc-empty {
  padding: 16px;
  text-align: center;
  font-size: var(--fs-12);
  color: var(--text-tertiary);
}

.epub-reader-wrap {
  flex: 1;
  display: flex;
  position: relative;
  min-width: 0;
}

.epub-modal-body {
  flex: 1;
  overflow: hidden;
  position: relative;
}

.epub-search-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  border-bottom: 1px solid var(--border-color);
  flex-shrink: 0;
}

.epub-search-input {
  flex: 1;
  padding: 4px 10px;
  font-size: var(--fs-13);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-xs);
  background: var(--bg-secondary);
  color: var(--text-primary);
  outline: none;
}

.epub-search-input:focus {
  border-color: var(--accent);
}

.epub-search-item {
  padding: 8px 14px;
  cursor: pointer;
  border-bottom: 1px solid var(--border-color);
  transition: background 0.1s;
}

.epub-search-item:hover {
  background: var(--accent-light);
}

.epub-search-excerpt {
  font-size: var(--fs-12);
  color: var(--text-secondary);
  line-height: 1.5;
  overflow: hidden;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}

.epub-search-excerpt :deep(mark) {
  background: var(--accent-hover);
  color: var(--bg-primary);
  padding: 0 2px;
  border-radius: 2px;
}

.epub-restored-hint {
  position: absolute;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 10;
  background: var(--accent);
  color: var(--text-on-accent);
  font-size: var(--fs-12);
  padding: 4px 14px;
  border-radius: 999px;
  pointer-events: none;
  animation: epub-hint-fade 2.5s ease forwards;
}

@keyframes epub-hint-fade {
  0% { opacity: 0; transform: translateX(-50%) translateY(-4px); }
  15% { opacity: 1; transform: translateX(-50%) translateY(0); }
  70% { opacity: 1; }
  100% { opacity: 0; }
}

.epub-restored-text {
  margin-right: 12px;
  color: var(--accent);
}

.epub-toc-btn.active {
  color: var(--accent);
  background: var(--accent-light);
}

.pdf-bookmark-row {
  display: flex;
  align-items: center;
  gap: 4px;
}

.pdf-page-label {
  font-size: var(--fs-12);
  color: var(--text-primary);
}

.pdf-page-input {
  width: 80px;
  padding: 2px 8px;
  font-size: var(--fs-12);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-xs);
  background: var(--bg-secondary);
  color: var(--text-primary);
  outline: none;
}

.pdf-page-input:focus {
  border-color: var(--accent);
}

.media-preview-body {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.media-preview-iframe {
  width: 100%;
  height: 100%;
  border: none;
}

.img-viewer-overlay {
  position: fixed;
  inset: 0;
  /* 半透明黑蒙版:图片查看器在亮/暗主题下都用深色底(原先引用的
     --bg-modal-backdrop 变量未定义,导致蒙版失效) */
  background: rgba(0, 0, 0, 0.72);
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  outline: none;
}

.img-viewer-body {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  user-select: none;
}

.img-viewer-toolbar {
  position: absolute;
  bottom: 24px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 6px 12px;
  background: var(--bg-toolbar);
  backdrop-filter: blur(12px);
  border-radius: var(--radius-md);
  border: 1px solid var(--border-color-subtle);
  z-index: 10;
  box-shadow: var(--shadow-lg);
}

.img-viewer-title {
  font-size: var(--fs-12);
  color: var(--text-white-dim-1);
  min-width: 40px;
  text-align: center;
}

.img-viewer-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: var(--radius-sm);
  color: var(--text-white-dim-2);
  transition: all 0.15s;
}

.img-viewer-btn:hover:not(:disabled) {
  color: var(--text-white);
  background: var(--bg-hover-dim);
}

.img-viewer-btn:disabled {
  opacity: 0.3;
  cursor: default;
}

.img-viewer-zoom-label {
  font-size: var(--fs-12);
  color: var(--text-white-dim-3);
  min-width: 38px;
  text-align: center;
}

.img-viewer-sep {
  width: 1px;
  height: 20px;
  background: var(--bg-hover-dim);
  margin: 0 4px;
}

.img-viewer-img {
  max-width: 90%;
  max-height: 85%;
  object-fit: contain;
  transition: transform 0.15s ease-out;
}

.editor-container { background:var(--bg-surface); }
.editor-content { background:var(--bg-surface); }
.preview-panel { background:var(--bg-surface);border-left:1px solid var(--border-color-subtle); }
.editor-status-bar { min-height:28px;padding:0 18px;background:var(--bg-secondary);border-top:1px solid var(--border-color-subtle);font-size:10px; }
.editor-divider.divider-h { width:1px;background:var(--border-color-subtle); }
.editor-divider.divider-v { height:1px;background:var(--border-color-subtle); }
.fab-container { top:50px;right:16px; }
.fab-btn { width:30px;height:30px;border-radius:9px;background:var(--bg-surface);box-shadow:0 2px 8px rgba(0,0,0,.07); }
.fab-btn.active { background:var(--accent-light);border-color:var(--accent-soft);color:var(--accent); }
.epub-modal { border-radius:16px;border-color:var(--border-color-subtle);box-shadow:var(--shadow-xl); }
</style>
