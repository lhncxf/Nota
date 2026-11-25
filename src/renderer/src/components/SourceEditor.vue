<template>
  <div ref="editorRef" class="source-editor"></div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch } from 'vue'
import { EditorView, keymap } from '@codemirror/view'
import type { Extension } from '@codemirror/state'
import { EditorState, Transaction } from '@codemirror/state'
import { openSearchPanel, setSearchQuery, SearchQuery } from '@codemirror/search'
import { basicSetup } from 'codemirror'
import { markdown } from '@codemirror/lang-markdown'
import { syntaxHighlighting, HighlightStyle } from '@codemirror/language'
import { tags } from '@lezer/highlight'

const props = defineProps<{ modelValue: string; editorTheme: string; typewriterMode?: boolean }>()
const emit = defineEmits<{
  'update:modelValue': [value: string]
  scroll: [scrollPercent: number]
  cursor: [line: number, col: number]
}>()

const editorRef = ref<HTMLElement | null>(null)
let view: EditorView | null = null
let ignoreNextUpdate = false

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

function getExtensions(editorTheme: string) {
  return [
    basicSetup,
    markdown(),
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
}

let cmResizeObserver: ResizeObserver | null = null

onMounted(() => {
  if (!editorRef.value) return

  view = new EditorView({
    state: EditorState.create({
      doc: props.modelValue,
      extensions: getExtensions(props.editorTheme)
    }),
    parent: editorRef.value
  })

  cmResizeObserver = new ResizeObserver(() => {
    view?.requestMeasure()
  })
  cmResizeObserver.observe(editorRef.value)

  view.scrollDOM.addEventListener('scroll', () => {
    emit('scroll', getScrollPercent())
  }, { passive: true })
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

watch(() => props.editorTheme, (newTheme) => {
  if (!view) return
  const doc = view.state.doc.toString()
  view.destroy()
  view = new EditorView({
    state: EditorState.create({
      doc,
      extensions: getExtensions(newTheme)
    }),
    parent: editorRef.value!
  })
  view.scrollDOM.addEventListener('scroll', () => {
    emit('scroll', getScrollPercent())
  }, { passive: true })
  ignoreNextUpdate = true
  emit('update:modelValue', doc)
  ignoreNextUpdate = false
})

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

.source-editor :deep(.cm-content) {
  padding: 16px 0;
}

.source-editor :deep(.cm-focused) {
  outline: none;
}

.source-editor :deep(.cm-content) { padding:22px 0 30px; }
.source-editor :deep(.cm-line) { padding:0 22px 0 10px; line-height:1.85; }
.source-editor :deep(.cm-gutters) { border-right:0;background:var(--bg-surface); }
.source-editor :deep(.cm-lineNumbers .cm-gutterElement) { padding:0 12px 0 18px; }
.source-editor :deep(.cm-activeLine) { background:rgba(71,116,93,.035); }
.source-editor :deep(.cm-activeLineGutter) { background:transparent;color:var(--accent); }
</style>
