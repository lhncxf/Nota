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
  'live-open': [target: { kind: 'link' | 'image'; href: string; text: string }]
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

/** 跳转到指定行(大纲面板用),置顶并聚焦 */
function focusLine(line: number) {
  if (!view) return
  let lineObj
  try {
    lineObj = view.state.doc.line(line)
  } catch {
    return
  }
  view.dispatch({
    selection: { anchor: lineObj.from },
    effects: EditorView.scrollIntoView(lineObj.from, { y: 'start' })
  })
  view.focus()
}

defineExpose({ insertAtCursor, getScrollPercent, setScrollPercent, focusSearch, focus, focusLine })

const codeFontHighlight = HighlightStyle.define([
  { tag: tags.monospace, fontFamily: 'var(--font-code)' },
])

function liveOpts() {
  return {
    notePath: props.notePath || '',
    theme: (props.editorTheme === 'dark' ? 'dark' : 'light') as 'light' | 'dark',
    onOpenTarget: (target: { kind: 'link' | 'image'; href: string; text: string }) => {
      emit('live-open', target)
    }
  }
}

/** 表格行解析:返回列数;非表格行(或分隔行)返回 null */
function tableCols(text: string): number | null {
  if (!text.includes('|')) return null
  // 分隔行:| --- | :---: |
  if (/^[\s|:\-]+$/.test(text)) return null
  let cells = text.trim().split('|')
  if (cells.length < 2) return null
  if (cells[0].trim() === '') cells = cells.slice(1)
  if (cells.length && cells[cells.length - 1].trim() === '') cells = cells.slice(0, -1)
  return cells.length || null
}

/** 生成一行 cols 列的空表格行,如 cols=3 → "| | |" */
function emptyTableRow(cols: number): string {
  return '|' + ' |'.repeat(cols - 1) + ' |'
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
        const { state } = v
        const { head, empty } = state.selection.main
        if (empty) {
          const line = state.doc.lineAt(head)
          const cols = tableCols(line.text)
          if (cols) {
            const text = line.text
            const rel = head - line.from
            const next = text.indexOf('|', rel)
            const lastPipe = text.lastIndexOf('|')
            if (next === -1 || next === lastPipe) {
              // 光标在最后一格:Tab 在表格末尾新增一行
              const insert = '\n' + emptyTableRow(cols)
              v.dispatch({
                changes: { from: line.to, insert },
                selection: { anchor: line.to + 2 }
              })
            } else {
              // 跳到下一单元格开头
              let target = line.from + next + (text[next + 1] === ' ' ? 2 : 1)
              if (target > line.to) target = line.to
              v.dispatch({ selection: { anchor: target } })
            }
            return true
          }
        }
        v.dispatch(v.state.replaceSelection('  '))
        return true
      }},
      { key: 'Enter', run: (v) => {
        const { state } = v
        const { head, empty } = state.selection.main
        if (!empty) return false
        const line = state.doc.lineAt(head)
        const text = line.text

        // 表格行:回车新增一行同列数的空行
        const cols = tableCols(text)
        if (cols) {
          const insert = '\n' + emptyTableRow(cols)
          v.dispatch({
            changes: { from: line.to, insert },
            selection: { anchor: line.to + 2 }
          })
          return true
        }

        // 列表续行:无序/有序/checkbox;仅前缀时回车退出列表
        const m = /^(\s*)(?:([-*+])|(\d+)([.)]))(\s+)(?:\[([ xX])\]\s+)?(.*)$/.exec(text)
        if (m) {
          const [, indent, bullet, num, delim, space, check, rest] = m
          if (!rest.trim()) {
            v.dispatch({
              changes: { from: line.from, to: line.to, insert: '' },
              selection: { anchor: line.from }
            })
            return true
          }
          let prefix = bullet
            ? indent + bullet + space
            : indent + (parseInt(num!, 10) + 1) + delim + space
          if (check !== undefined) prefix += '[ ] '
          v.dispatch({
            changes: { from: line.to, insert: '\n' + prefix },
            selection: { anchor: line.to + 1 + prefix.length }
          })
          return true
        }
        return false
      }},
      { key: 'Mod-k', run: (v) => {
        const { from, to } = v.state.selection.main
        const sel = v.state.sliceDoc(from, to)
        if (sel) {
          v.dispatch({
            changes: [{ from, insert: '[' }, { from: to, insert: ']()' }],
            selection: { anchor: to + 3 }
          })
        } else {
          v.dispatch({
            changes: { from, insert: '[]()' },
            selection: { anchor: from + 1 }
          })
        }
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
/* 普通引用块:多行拼成阅读视图同款卡片(accent 左边线 + 浅底 + 圆角) */
.source-editor.live-mode :deep(.cm-line.cm-quote-line) {
  color: var(--text-secondary);
  background: var(--bg-elevated);
  border-left: 2px solid var(--accent);
  padding-left: 16px !important;
  padding-right: 16px;
}
.source-editor.live-mode :deep(.cm-line.cm-quote-line.cm-bq-first) {
  padding-top: 14px;
  border-top-left-radius: var(--radius-sm);
  border-top-right-radius: var(--radius-sm);
}
.source-editor.live-mode :deep(.cm-line.cm-quote-line.cm-bq-last) {
  padding-bottom: 14px;
  border-bottom-left-radius: var(--radius-sm);
  border-bottom-right-radius: var(--radius-sm);
}

/* Callout:多行拼成阅读视图同款圆角卡片(全边框 + 类型色)。
   基础只画左右边,首/尾行补上下边 —— 避免相邻行边框叠加成 2px 粗线 */
.source-editor.live-mode :deep(.cm-line.cm-callout-line) {
  border: 1px solid var(--callout-note-border);
  border-top-style: none;
  border-bottom-style: none;
  background: var(--callout-note-bg-subtle);
  padding-left: 14px !important;
  padding-right: 14px;
}
.source-editor.live-mode :deep(.cm-line.cm-callout-tip-line) {
  border-color: var(--callout-tip-border);
  background: var(--callout-tip-bg-subtle);
}
.source-editor.live-mode :deep(.cm-line.cm-callout-info-line) {
  border-color: var(--callout-info-border);
  background: var(--callout-info-bg-subtle);
}
.source-editor.live-mode :deep(.cm-line.cm-callout-warning-line) {
  border-color: var(--callout-warning-border);
  background: var(--callout-warning-bg-subtle);
}
.source-editor.live-mode :deep(.cm-line.cm-callout-danger-line) {
  border-color: var(--callout-danger-border);
  background: var(--callout-danger-bg-subtle);
}
.source-editor.live-mode :deep(.cm-line.cm-callout-line.cm-bq-first) {
  border-top-style: solid;
}
.source-editor.live-mode :deep(.cm-line.cm-callout-line.cm-bq-last) {
  border-bottom-style: solid;
}
.source-editor.live-mode :deep(.cm-line.cm-bq-first) {
  padding-top: 12px;
  border-top-left-radius: var(--radius-sm);
  border-top-right-radius: var(--radius-sm);
}
.source-editor.live-mode :deep(.cm-line.cm-bq-last) {
  padding-bottom: 12px;
  border-bottom-left-radius: var(--radius-sm);
  border-bottom-right-radius: var(--radius-sm);
}
/* 单行块:首尾同行,恢复四角圆 */
.source-editor.live-mode :deep(.cm-line.cm-bq-first.cm-bq-last) {
  border-radius: var(--radius-sm) !important;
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
.source-editor.live-mode :deep(.cm-line.cm-codeblock-first) { border-radius: 8px 8px 0 0; padding-top: 4px; }
.source-editor.live-mode :deep(.cm-line.cm-codeblock-last) { border-radius: 0 0 8px 8px; padding-bottom: 4px; }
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
.source-editor.live-mode :deep(.cm-emoji-widget) {
  pointer-events: none;
}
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

/* 代码块 widget:主体事件穿透(点击显源码),复制按钮单独恢复可用。
   wrapper 的 margin 移入 widget 的 padding —— DOM margin 不参与 CM 高度
   测量,会让下方内容的点击位置整体偏移约一行 */
.source-editor.live-mode :deep(.cm-code-widget) {
  pointer-events: none;
  padding: 12px 0;
}
.source-editor.live-mode :deep(.cm-code-widget .code-block-wrapper) {
  margin: 0;
}
.source-editor.live-mode :deep(.cm-code-widget .code-block-copy) {
  pointer-events: auto;
  cursor: pointer;
}
.source-editor.live-mode :deep(.cm-code-widget .code-block-body) {
  /* 行号数字也不可选中,保持与阅读视图一致的观感 */
  user-select: none;
}
</style>
