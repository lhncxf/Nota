// CodeMirror 6 实时预览引擎（Obsidian 式）
// 基于 lezer-markdown 语法树生成 Decoration：
//  - 光标不在语法结构内：隐藏语法记号 / 替换为渲染 widget（所见即所得）
//  - 光标进入语法结构内：整段退回显示原始 Markdown（可编辑）
// 文档本身永远是原始 Markdown 文本，装饰只是视图层 —— 源码即真相，零数据损耗
import { ViewPlugin, Decoration, type DecorationSet, type ViewUpdate, type EditorView } from '@codemirror/view'
import { syntaxTree } from '@codemirror/language'
import { RangeSet, type Extension, type EditorState } from '@codemirror/state'
import { MathWidget, MermaidWidget, MediaWidget, CalloutChipWidget } from './widgets'
import { CALLOUT_ICONS, CALLOUT_LABELS, normalizeCalloutType } from '@/utils/markdown/callouts'
import { INLINE_MATH_RE, BLOCK_MATH_RE } from '@/utils/markdown/math'
import { isMediaSrc } from '@/utils/markdown/media'

interface LiveOpts {
  notePath: string
  theme: 'light' | 'dark'
}

interface DecoEntry {
  from: number
  to: number
  deco: Decoration
}

export function livePreviewExtensions(opts: LiveOpts): Extension {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet

      constructor(view: EditorView) {
        this.decorations = buildDecorations(view, opts)
      }

      update(update: ViewUpdate) {
        if (update.docChanged || update.selectionSet || update.viewportChanged) {
          this.decorations = buildDecorations(update.view, opts)
        }
      }
    },
    { decorations: (v) => v.decorations }
  )
}

/** 光标（任一选区端点）是否落在 [from, to] 内 —— 是则显示原始源码 */
function cursorInside(state: EditorState, from: number, to: number): boolean {
  return state.selection.ranges.some((r) => r.from <= to && r.to >= from)
}

function overlaps(list: [number, number][], from: number, to: number): boolean {
  for (const [s, e] of list) {
    if (from < e && to > s) return true
  }
  return false
}

function buildDecorations(view: EditorView, opts: LiveOpts): DecorationSet {
  const state = view.state
  const doc = state.doc
  const ranges: DecoEntry[] = []
  // 已被整体替换或属于代码的区域：数学公式扫描需要跳过
  const covered: [number, number][] = []

  const push = (from: number, to: number, deco: Decoration) => {
    if (from > to) return
    ranges.push({ from, to, deco })
  }
  const hide = (from: number, to: number) => push(from, to, Decoration.replace({}))
  const mark = (from: number, to: number, cls: string) => push(from, to, Decoration.mark({ class: cls }))
  const lineDeco = (pos: number, cls: string) => {
    // 行装饰统一锚定到行首
    const line = doc.lineAt(pos)
    push(line.from, line.from, Decoration.line({ class: cls }))
  }

  // ── frontmatter（文档头部的 --- ... --- 块）：弱化显示，内部语法不做装饰 ──
  let fmEnd = 0
  if (doc.lines > 1 && doc.line(1).text.trimEnd() === '---') {
    for (let n = 2; n <= Math.min(doc.lines, 60); n++) {
      const line = doc.line(n)
      if (/^(---|\.\.\.)\s*$/.test(line.text)) {
        fmEnd = line.to
        break
      }
    }
    if (fmEnd) {
      for (let n = 1; n <= doc.lines; n++) {
        const line = doc.line(n)
        lineDeco(line.from, 'cm-frontmatter-line')
        if (line.to >= fmEnd) break
      }
      covered.push([0, fmEnd])
    }
  }

  const inFrontmatter = (from: number) => fmEnd > 0 && from < fmEnd

  /** 普通围栏代码块的行级装饰：内部行加底色，光标在外时隐藏围栏记号 */
  const applyCodeBlockLines = (from: number, to: number, inside: boolean) => {
    const firstLine = doc.lineAt(from)
    const lastLine = doc.lineAt(to)
    const multiLine = lastLine.number > firstLine.number

    let pos = from
    while (pos <= to) {
      const line = doc.lineAt(pos)
      const isFirst = line.number === firstLine.number
      const isLast = line.number === lastLine.number
      const cls = ['cm-codeblock-line']
      if (isFirst) cls.push('cm-codeblock-first')
      if (isLast && multiLine) cls.push('cm-codeblock-last')
      lineDeco(line.from, cls.join(' '))

      if (!inside) {
        if (isFirst) {
          const info = line.text.match(/^(`{3,}|~{3,})[ \t]*([\w+#.-]*)/)
          if (info) {
            hide(line.from, line.from + info[1].length)
            if (info[2]) mark(line.from + info[1].length, line.from + info[1].length + info[2].length, 'cm-code-lang')
          }
        } else if (isLast && multiLine && /^(`{3,}|~{3,})\s*$/.test(line.text)) {
          hide(line.from, line.to)
        }
      }
      if (line.to >= to) break
      pos = line.to + 1
    }
  }

  // ── 遍历语法树（仅可视区）──
  let skipBelow = -1
  const tree = syntaxTree(state)
  for (const { from: vFrom, to: vTo } of view.visibleRanges) {
    tree.iterate({
      from: vFrom,
      to: vTo,
      enter: (node) => {
        if (node.from < skipBelow) return false
        if (inFrontmatter(node.from)) return false
        const inside = cursorInside(state, node.from, node.to)

        switch (true) {
          // ── ATX 标题：隐藏 # 记号，整行放大 ──
          case /^ATXHeading[1-6]$/.test(node.name): {
            const level = Number(node.name.slice(-1))
            const head = doc.sliceString(node.from, Math.min(node.to, node.from + 12))
            const m = head.match(/^#{1,6}[ \t]*/)
            lineDeco(node.from, `cm-h${level}-line`)
            mark(node.from, node.to, `cm-heading cm-h${level}`)
            if (m && !inside) hide(node.from, node.from + m[0].length)
            return true
          }

          // ── Setext 标题（下划线式）：隐藏下划线行 ──
          case /^SetextHeading[12]$/.test(node.name): {
            const level = Number(node.name.slice(-1))
            const firstLine = doc.lineAt(node.from)
            const lastLine = doc.lineAt(node.to)
            lineDeco(firstLine.from, `cm-h${level}-line`)
            lineDeco(lastLine.from, `cm-h${level}-line`)
            mark(node.from, node.to, `cm-heading cm-h${level}`)
            if (!inside && lastLine.number !== firstLine.number) hide(lastLine.from, lastLine.to)
            return true
          }

          // ── 强调/斜体：标记内容样式 ──
          case node.name === 'Emphasis':
          case node.name === 'StrongEmphasis': {
            mark(node.from, node.to, node.name === 'StrongEmphasis' ? 'cm-strong' : 'cm-em')
            return true
          }
          case node.name === 'EmphasisMark': {
            // 沿父链找所属强调节点，任一祖先含光标则不隐藏（保持源码可编辑）
            let anc = node.node.parent
            while (anc) {
              if (anc.name === 'Emphasis' || anc.name === 'StrongEmphasis') {
                if (!cursorInside(state, anc.from, anc.to)) hide(node.from, node.to)
                return false
              }
              anc = anc.parent
            }
            return false
          }

          // ── 删除线（GFM）──
          case node.name === 'Strikethrough': {
            mark(node.from, node.to, 'cm-strike')
            return true
          }
          case node.name === 'StrikethroughMark': {
            let anc = node.node.parent
            while (anc) {
              if (anc.name === 'Strikethrough') {
                if (!cursorInside(state, anc.from, anc.to)) hide(node.from, node.to)
                return false
              }
              anc = anc.parent
            }
            return false
          }

          // ── 行内代码：隐藏反引号，内容等宽样式 ──
          case node.name === 'InlineCode': {
            covered.push([node.from, node.to])
            const text = doc.sliceString(node.from, node.to)
            const lead = text.match(/^`+/)?.[0].length ?? 0
            const trail = text.match(/`+$/)?.[0].length ?? 0
            const contentFrom = node.from + lead
            const contentTo = node.to - trail
            if (contentFrom < contentTo) mark(contentFrom, contentTo, 'cm-inline-code')
            if (!inside && contentFrom < contentTo) {
              hide(node.from, contentFrom)
              if (trail > 0) hide(contentTo, node.to)
            }
            return false
          }

          // ── 图片：整体替换为媒体 widget ──
          case node.name === 'Image': {
            covered.push([node.from, node.to])
            const text = doc.sliceString(node.from, node.to)
            if (text.includes('\n')) return false // 多行 alt 暂不渲染，保持源码
            const m = text.match(/^!\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+"[^"]*")?\s*\)$/)
            if (m && isMediaSrc(m[2]) && !inside) {
              push(node.from, node.to, Decoration.replace({ widget: new MediaWidget(m[2], m[1], opts.notePath) }))
              skipBelow = node.to
            }
            return false
          }

          // ── 链接：隐藏 []() 记号，文本按链接样式 ──
          case node.name === 'Link': {
            if (node.node.parent?.name === 'Image') return true
            covered.push([node.from, node.to])
            const text = doc.sliceString(node.from, node.to)
            // 仅处理单行行内链接 [text](url)
            const m = text.match(/^\[([^\]]*)\]\(\s*[^)\s]*(?:\s+"[^"]*")?\s*\)$/)
            if (m && !text.includes('\n')) {
              if (!inside && m[0].length > 1) {
                hide(node.from, node.from + 1)
                const tailStart = node.from + 1 + m[1].length
                hide(tailStart, node.to)
              }
              if (m[1]) mark(node.from + 1, node.from + 1 + m[1].length, 'cm-link')
            }
            return true
          }

          // ── 围栏代码块：mermaid 整体替换为图表，普通代码块加底色并隐藏围栏 ──
          case node.name === 'FencedCode': {
            covered.push([node.from, node.to])
            const text = doc.sliceString(node.from, node.to)
            const nl = text.indexOf('\n')
            const firstLineText = nl === -1 ? text : text.slice(0, nl)
            const fence = firstLineText.match(/^(`{3,}|~{3,})[ \t]*([\w+#.-]*)/)
            const firstLine = doc.lineAt(node.from)
            const lastLine = doc.lineAt(node.to)

            if (fence && fence[2].toLowerCase() === 'mermaid' && !inside) {
              // 块级 widget 必须覆盖整行且不能贴文档首尾，否则退回普通代码块样式
              const canBlock = firstLine.number !== 1 && lastLine.number !== doc.lines
              if (canBlock) {
                // 提取图表源码：去掉首行围栏与末行闭合围栏
                const lines = text.split('\n')
                let bodyLines = lines.slice(1)
                if (bodyLines.length > 0 && /^(`{3,}|~{3,})\s*$/.test(bodyLines[bodyLines.length - 1])) {
                  bodyLines = bodyLines.slice(0, -1)
                }
                push(firstLine.from, lastLine.to, Decoration.replace({
                  block: true,
                  widget: new MermaidWidget(bodyLines.join('\n'), opts.theme)
                }))
                skipBelow = lastLine.to
                return false
              }
            }
            applyCodeBlockLines(node.from, node.to, inside)
            return false
          }

          // ── 分隔线：整行替换为水平线 ──
          case node.name === 'HorizontalRule': {
            covered.push([node.from, node.to])
            if (!inside) {
              hide(node.from, node.to)
              lineDeco(node.from, 'cm-hr-line')
            }
            return false
          }

          // ── 引用块 / Callout ──
          case node.name === 'Blockquote': {
            if (node.node.parent?.name === 'Blockquote') return true // 嵌套引用由顶层统一处理
            const firstLine = doc.lineAt(node.from)
            const flText = doc.sliceString(node.from, firstLine.to)
            const cm = flText.match(/\[!(\w+)\]/)
            const ctype = cm ? normalizeCalloutType(cm[1]) : null

            let pos = node.from
            while (pos <= node.to) {
              const line = doc.lineAt(pos)
              lineDeco(line.from, ctype ? `cm-callout-line cm-callout-${ctype}-line` : 'cm-quote-line')
              if (!inside) {
                const qm = line.text.match(/^( {0,3}>+[ \t]?)+/)
                if (qm) hide(line.from, line.from + qm[0].length)
                if (ctype && cm && line.number === firstLine.number) {
                  // cm.index 相对 node.from（flText 从 node.from 起截取），需换算绝对位置
                  const chipFrom = node.from + (cm.index ?? 0)
                  push(chipFrom, chipFrom + cm[0].length, Decoration.replace({
                    widget: new CalloutChipWidget(CALLOUT_ICONS[ctype], CALLOUT_LABELS[ctype], ctype)
                  }))
                }
              }
              if (line.to >= node.to) break
              pos = line.to + 1
            }
            return true
          }

          default:
            return true
        }
      }
    })
  }

  // ── 数学公式（语法树不解析 $，独立扫描；跳过代码区与已替换区域）──
  for (const { from: vFrom, to: vTo } of view.visibleRanges) {
    const text = state.doc.sliceString(vFrom, vTo)

    for (const m of text.matchAll(BLOCK_MATH_RE)) {
      const start = vFrom + (m.index ?? 0)
      const end = start + m[0].length
      if (overlaps(covered, start, end)) continue
      if (cursorInside(state, start, end)) continue
      covered.push([start, end])
      const sLine = doc.lineAt(start)
      const eLine = doc.lineAt(end)
      if (sLine.number === 1 || eLine.number === doc.lines) continue // 块级 widget 不贴文档首尾
      push(sLine.from, eLine.to, Decoration.replace({ block: true, widget: new MathWidget(m[1].trim(), true) }))
    }

    for (const m of text.matchAll(INLINE_MATH_RE)) {
      const start = vFrom + (m.index ?? 0)
      const end = start + m[0].length
      if (overlaps(covered, start, end)) continue
      if (cursorInside(state, start, end)) continue
      covered.push([start, end])
      push(start, end, Decoration.replace({ widget: new MathWidget(m[1], false) }))
    }
  }

  if (ranges.length === 0) return Decoration.none
  return RangeSet.of(ranges.map((r) => r.deco.range(r.from, r.to)), true)
}
