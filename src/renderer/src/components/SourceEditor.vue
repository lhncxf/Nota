<template>
  <div ref="editorRef" class="source-editor" :class="{ 'live-mode': live }"></div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch } from 'vue'
import { EditorView, keymap } from '@codemirror/view'
import type { Extension } from '@codemirror/state'
import { EditorState, Transaction } from '@codemirror/state'
import { openSearchPanel, setSearchQuery, SearchQuery } from '@codemirror/search'
import { basicSetup } from 'codemirror'
import { markdown } from '@codemirror/lang-markdown'
import { GFM } from '@lezer/markdown'
import { syntaxHighlighting, HighlightStyle } from '@codemirror/language'
import { tags } from '@lezer/highlight'
import { livePreviewExtensions } from '@/components/editor/live/livePreview'

const props = defineProps<{
  modelValue: string
  editorTheme: string
  typewriterMode?: boolean
  /** 实时预览模式（Obsidian 式），关闭则为纯源码模式 */
  live?: boolean
  /** 当前笔记的 vault 相对路径，媒体 widget 用它解析相对路径 */
  notePath?: string
}>()
const emit = defineEmits<{
  'update:modelValue': [value: string]
  scroll: [scrollPercent: number]
  cursor: [line: number, col: number]
}>()

const editorRef = ref<HTMLElement | null>(null)
let view: EditorView | null = null
let ignoreNextUpdate = false
let scrollListener: (() => void) | null = null

// 自定义主题 - 使用 CSS 变量，与主题系统同步
const customTheme = EditorView.theme({
  '&': {
    backgroundColor: 'var(--cm-background)',
    color: 'var(--cm-foreground)'
  },
  '.cm-content': {
    backgroundColor: 'transparent',
    color: 'var(--cm-foreground)',
    padding: '16px 0'
  },
  '.cm-focused': {
    outline: 'none'
  },
  '.cm-selectionBackground': {
    backgroundColor: 'var(--cm-selection)'
  },
  '.cm-cursorLayer .cm-cursor': {
    borderLeftColor: 'var(--cm-cursor)'
  },
  '.cm-line': {
    padding: '0 16px'
  },
  '.cm-lineNumbers': {
    color: 'var(--cm-gutter)'
  },
  '.cm-lineNumbers .cm-gutterElement': {
    color: 'var(--cm-gutter)'
  },
  '.cm-activeLineGutter': {
    color: 'var(--cm-gutter-active)',
    fontWeight: '500',
    backgroundColor: 'var(--cm-line-highlight)'
  },
  '.cm-activeLine': {
    backgroundColor: 'var(--cm-line-highlight)'
  },
  '&.cm-focused .cm-activeLine': {
    backgroundColor: 'var(--cm-line-highlight)'
  }
}, { dark: false })

function insertAtCursor(text: string) {
  if (!view) return
  const { from } = view.state.selection.main
  view.dispatch({
    changes: { from, insert: text },
    selection: { anchor: from + text.length }
  })
}

function getScrollPercent(): number {
  if (!view) return 0
  const scroller = view.scrollDOM
  if (scroller.scrollHeight <= scroller.clientHeight) return 0
  return scroller.scrollTop / (scroller.scrollHeight - scroller.clientHeight)
}

function setScrollPercent(pct: number) {
  if (!view) return
  const scroller = view.scrollDOM
  scroller.scrollTop = pct * (scroller.scrollHeight - scroller.clientHeight)
}

function focusSearch(query: string, line: number, column: number) {
  if (!view) return
  openSearchPanel(view)
  view.dispatch({
    effects: setSearchQuery.of(new SearchQuery({ search: query }))
  })
  const doc = view.state.doc
  let lineObj
  try {
    lineObj = doc.line(line)
  } catch {
    return
  }
  const from = lineObj.from + column
  const to = from + query.length
  view.dispatch({
    selection: { anchor: from, head: to }
  })
  const lineBlock = view.lineBlockAt(from)
  if (lineBlock) {
    const viewportHeight = view.scrollDOM.clientHeight
    const target = lineBlock.top - viewportHeight / 2 + lineBlock.height / 2
    view.scrollDOM.scrollTop = Math.max(0, target)
  }
}

function focus() {
  view?.focus()
}

defineExpose({ insertAtCursor, getScrollPercent, setScrollPercent, focusSearch, focus })

const codeFontHighlight = HighlightStyle.define([
  { tag: tags.monospace, fontFamily: 'var(--font-code)' },
])

function liveOpts() {
  return {
    notePath: props.notePath || '',
    theme: (props.editorTheme === 'dark' ? 'dark' : 'light') as 'light' | 'dark'
  }
}

function getExtensions(editorTheme: string) {
  const exts: Extension[] = [
    basicSetup,
    markdown({ extensions: [GFM] }),
    EditorView.lineWrapping,
    syntaxHighlighting(codeFontHighlight),
    customTheme,
    keymap.of([
      { key: 'Tab', run: (v) => {
        v.dispatch(v.state.replaceSelection('  '))
        return true
      }},
      { key: 'Mod-b', run: (v) => {
        v.dispatch(v.state.changeByRange((range) => ({
          changes: [{ from: range.from, insert: '**' }, { from: range.to, insert: '**' }],
          range: { anchor: range.from + 2, head: range.to + 2 }
        })))
        return true
      }},
      { key: 'Mod-i', run: (v) => {
        v.dispatch(v.state.changeByRange((range) => ({
          changes: [{ from: range.from, insert: '*' }, { from: range.to, insert: '*' }],
          range: { anchor: range.from + 1, head: range.to + 1 }
        })))
        return true
      }}
    ]),
    EditorView.updateListener.of((update) => {
      if (update.docChanged && !ignoreNextUpdate) {
        emit('update:modelValue', update.state.doc.toString())
      }
      if (update.selectionSet || update.docChanged) {
        const pos = update.state.selection.main.head
        const line = update.state.doc.lineAt(pos)
        emit('cursor', line.number, pos - line.from + 1)
        if (props.typewriterMode && update.selectionSet) {
          requestAnimationFrame(() => {
            update.view.dispatch({
              effects: EditorView.scrollIntoView(pos, { y: 'center' })
            })
          })
        }
      }
    })
  ]
  if (props.live) {
    exts.push(livePreviewExtensions(liveOpts()))
  }
  return exts
}

let cmResizeObserver: ResizeObserver | null = null

function attachScroll() {
  if (!view || scrollListener) return
  scrollListener = () => emit('scroll', getScrollPercent())
  view.scrollDOM.addEventListener('scroll', scrollListener, { passive: true })
}

function detachScroll() {
  if (view && scrollListener) {
    view.scrollDOM.removeEventListener('scroll', scrollListener)
    scrollListener = null
  }
}

function createView(doc: string, theme: string) {
  detachScroll()
  view?.destroy()
  view = new EditorView({
    state: EditorState.create({
      doc,
      extensions: getExtensions(theme)
    }),
    parent: editorRef.value!
  })
  attachScroll()
  view.requestMeasure()
}

onMounted(() => {
  if (!editorRef.value) return
  createView(props.modelValue, props.editorTheme)

  cmResizeObserver = new ResizeObserver(() => {
    view?.requestMeasure()
  })
  cmResizeObserver.observe(editorRef.value)
})

watch(() => props.modelValue, (newVal) => {
  if (!view) return
  const current = view.state.doc.toString()
  if (newVal !== current) {
    ignoreNextUpdate = true
    view.dispatch({
      changes: { from: 0, to: current.length, insert: newVal },
      annotations: Transaction.addToHistory.of(false)
    })
    ignoreNextUpdate = false
  }
})

// 主题切换 / 编辑模式切换 / 笔记切换：重建视图以应用对应扩展
watch(
  () => [props.editorTheme, props.live, props.notePath] as const,
  () => {
    if (!view || !editorRef.value) return
    const doc = view.state.doc.toString()
    createView(doc, props.editorTheme)
    ignoreNextUpdate = true
    emit('update:modelValue', doc)
    ignoreNextUpdate = false
  }
)

watch(() => props.typewriterMode, (enabled) => {
  if (enabled && view) {
    const pos = view.state.selection.main.head
    view.dispatch({
      effects: EditorView.scrollIntoView(pos, { y: 'center' })
    })
  }
})

onBeforeUnmount(() => {
  cmResizeObserver?.disconnect()
  detachScroll()
  view?.destroy()
})
</script>

<style scoped>
.source-editor {
  width: 100%;
  height: 100%;
  overflow: auto;
}

.source-editor :deep(.cm-editor) {
  height: 100%;
  font-family: var(--font-body);
  font-size: var(--editor-font-size, 14px);
}

.source-editor :deep(.cm-scroller) {
  font-family: inherit;
}

.source-editor :deep(.cm-content) { padding:22px 0 30px; }
.source-editor :deep(.cm-line) { padding:0 22px 0 10px; line-height:1.85; }
.source-editor :deep(.cm-gutters) { border-right:0;background:var(--bg-surface); }
.source-editor :deep(.cm-lineNumbers .cm-gutterElement) { padding:0 12px 0 18px; }
.source-editor :deep(.cm-activeLine) { background:rgba(71,116,93,.035); }
.source-editor :deep(.cm-activeLineGutter) { background:transparent;color:var(--accent); }

/* ═══════════════════════════════════════════════════════════
   实时预览模式（live-mode）样式
   全部走主题令牌，随 pine/steel × 明暗自动适配
   ═══════════════════════════════════════════════════════════ */

/* 标题 */
.source-editor.live-mode :deep(.cm-line.cm-h1-line) {
  font-size: 1.65em;
  font-weight: 700;
  line-height: 1.5;
  color: var(--text-primary);
}
.source-editor.live-mode :deep(.cm-line.cm-h2-line) {
  font-size: 1.42em;
  font-weight: 650;
  line-height: 1.5;
  color: var(--text-primary);
}
.source-editor.live-mode :deep(.cm-line.cm-h3-line) {
  font-size: 1.25em;
  font-weight: 650;
  color: var(--text-primary);
}
.source-editor.live-mode :deep(.cm-line.cm-h4-line) {
  font-size: 1.12em;
  font-weight: 600;
  color: var(--text-primary);
}
.source-editor.live-mode :deep(.cm-line.cm-h5-line),
.source-editor.live-mode :deep(.cm-line.cm-h6-line) {
  font-size: 1em;
  font-weight: 600;
  color: var(--text-primary);
}
.source-editor.live-mode :deep(.cm-heading) { color: var(--text-primary); }
.source-editor.live-mode :deep(.cm-h6-line .cm-heading),
.source-editor.live-mode :deep(.cm-h5-line .cm-heading) { color: var(--text-secondary); }

/* 强调 / 删除线 */
.source-editor.live-mode :deep(.cm-strong) { font-weight: 700; }
.source-editor.live-mode :deep(.cm-em) { font-style: italic; }
.source-editor.live-mode :deep(.cm-strike) { text-decoration: line-through; color: var(--text-tertiary); }

/* 行内代码 */
.source-editor.live-mode :deep(.cm-inline-code) {
  font-family: var(--font-code);
  font-size: 0.9em;
  background: var(--bg-tertiary);
  border: 1px solid var(--border-color-subtle);
  border-radius: 5px;
  padding: 0.08em 0.35em;
}

/* 链接 */
.source-editor.live-mode :deep(.cm-link) {
  color: var(--accent);
  text-decoration: underline;
  text-underline-offset: 2px;
  text-decoration-color: color-mix(in srgb, var(--accent) 45%, transparent);
}

/* 引用块 */
.source-editor.live-mode :deep(.cm-line.cm-quote-line) {
  border-left: 3px solid var(--border-color-subtle);
  color: var(--text-secondary);
  padding-left: 12px !important;
}

/* Callout */
.source-editor.live-mode :deep(.cm-line.cm-callout-line) {
  border-left: 3px solid var(--callout-note-border);
  padding-left: 12px !important;
  background: var(--callout-note-bg-subtle);
}
.source-editor.live-mode :deep(.cm-line.cm-callout-tip-line) {
  border-left-color: var(--callout-tip-border);
  background: var(--callout-tip-bg-subtle);
}
.source-editor.live-mode :deep(.cm-line.cm-callout-info-line) {
  border-left-color: var(--callout-info-border);
  background: var(--callout-info-bg-subtle);
}
.source-editor.live-mode :deep(.cm-line.cm-callout-warning-line) {
  border-left-color: var(--callout-warning-border);
  background: var(--callout-warning-bg-subtle);
}
.source-editor.live-mode :deep(.cm-line.cm-callout-danger-line) {
  border-left-color: var(--callout-danger-border);
  background: var(--callout-danger-bg-subtle);
}
.source-editor.live-mode :deep(.cm-callout-chip) {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 0.85em;
  font-weight: 700;
  padding: 0 10px;
  line-height: 1.7;
  border-radius: 999px;
  color: var(--callout-note-text);
  background: var(--callout-note-bg);
}
.source-editor.live-mode :deep(.cm-callout-chip-tip) { color: var(--callout-tip-text); background: var(--callout-tip-bg); }
.source-editor.live-mode :deep(.cm-callout-chip-info) { color: var(--callout-info-text); background: var(--callout-info-bg); }
.source-editor.live-mode :deep(.cm-callout-chip-warning) { color: var(--callout-warning-text); background: var(--callout-warning-bg); }
.source-editor.live-mode :deep(.cm-callout-chip-danger) { color: var(--callout-danger-text); background: var(--callout-danger-bg); }

/* 代码块 */
.source-editor.live-mode :deep(.cm-line.cm-codeblock-line) {
  background: var(--bg-tertiary);
  font-family: var(--font-code);
  font-size: 0.92em;
  line-height: 1.6;
}
.source-editor.live-mode :deep(.cm-line.cm-codeblock-first) { border-radius: 8px 8px 0 0; margin-top: 4px; }
.source-editor.live-mode :deep(.cm-line.cm-codeblock-last) { border-radius: 0 0 8px 8px; margin-bottom: 4px; }
.source-editor.live-mode :deep(.cm-code-lang) {
  color: var(--text-tertiary);
  font-family: var(--font-code);
  font-size: 0.8em;
  font-weight: 600;
}

/* 分隔线 */
.source-editor.live-mode :deep(.cm-line.cm-hr-line) { padding-top: 0.5em; padding-bottom: 0.5em; }
.source-editor.live-mode :deep(.cm-line.cm-hr-line)::before {
  content: '';
  display: block;
  height: 2px;
  border-radius: 1px;
  background: var(--border-color-subtle);
}

/* frontmatter */
.source-editor.live-mode :deep(.cm-line.cm-frontmatter-line) {
  font-family: var(--font-code);
  font-size: 0.88em;
  color: var(--text-tertiary);
  opacity: 0.85;
  background: var(--bg-tertiary);
}

/* ── Widget：指针事件全部关闭，点击穿透到文本层以显示源码 ── */
.source-editor.live-mode :deep(.cm-media-widget) {
  pointer-events: none;
  display: inline-block;
}
.source-editor.live-mode :deep(.cm-media-widget img) {
  max-width: 100%;
  display: block;
  border-radius: var(--radius-sm, 8px);
}
.source-editor.live-mode :deep(.cm-media-widget video) {
  max-width: 100%;
  display: block;
  border-radius: var(--radius-sm, 8px);
}
.source-editor.live-mode :deep(.cm-media-widget audio) { width: 320px; max-width: 100%; }
.source-editor.live-mode :deep(.cm-media-image) { display: block; padding: 2px 0; }

.source-editor.live-mode :deep(.cm-math-inline-widget) {
  pointer-events: none;
  display: inline-block;
}
.source-editor.live-mode :deep(.cm-math-block-widget) {
  pointer-events: none;
  display: block;
  text-align: center;
  padding: 6px 0;
  overflow-x: auto;
}

.source-editor.live-mode :deep(.cm-mermaid-widget) {
  pointer-events: none;
  display: flex;
  justify-content: center;
  padding: 10px;
  margin: 2px 0;
  background: var(--bg-primary);
  border: 1px solid var(--border-color-subtle);
  border-radius: var(--radius-sm, 8px);
  overflow: hidden;
}
.source-editor.live-mode :deep(.cm-mermaid-widget svg) { max-width: 100%; height: auto; }
.source-editor.live-mode :deep(.cm-mermaid-fallback) {
  font-family: var(--font-code);
  font-size: 0.85em;
  color: var(--text-tertiary);
  margin: 0;
  white-space: pre-wrap;
}
</style>
