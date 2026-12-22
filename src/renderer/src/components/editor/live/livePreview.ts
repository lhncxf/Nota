// CodeMirror 6 实时预览引擎（Obsidian 式）
// 基于 lezer-markdown 语法树生成 Decoration：
//  - 光标不在语法结构内：隐藏语法记号 / 替换为渲染 widget（所见即所得）
//  - 光标进入语法结构内：整段退回显示原始 Markdown（可编辑）
// 文档本身永远是原始 Markdown 文本，装饰只是视图层 —— 源码即真相，零数据损耗
import { ViewPlugin, Decoration, EditorView, type DecorationSet, type ViewUpdate } from '@codemirror/view'
import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import { RangeSet, StateEffect, StateField, type Extension, type EditorState, type Text } from '@codemirror/state'
import { MathWidget, MermaidWidget, MediaWidget, CalloutChipWidget, CodeBlockWidget, EmojiWidget } from './widgets'
import { CALLOUT_ICONS, CALLOUT_LABELS, normalizeCalloutType } from '@/utils/markdown/callouts'
import { INLINE_MATH_RE, BLOCK_MATH_RE } from '@/utils/markdown/math'
import { isMediaSrc } from '@/utils/markdown/media'
import { EMOJI_MAP } from '@/utils/markdown/emoji-data'

interface LiveOpts {
  notePath: string
  theme: 'light' | 'dark'
  /** ⌘/Ctrl+点击链接或图片时触发(编辑态直接打开),由外层决定打开方式 */
  onOpenTarget?: (target: { kind: 'link' | 'image'; href: string; text: string }) => void
}

interface DecoEntry {
  from: number
  to: number
  deco: Decoration
}

export function livePreviewExtensions(opts: LiveOpts): Extension {
  // ── 块级装饰(Mermaid 图表 / 块级数学公式)──
  // CM6 规定 Decoration.replace({ block: true }) 只能由 StateField 提供:
  // 通过 ViewPlugin 提供会在渲染时抛
  // "RangeError: Block decorations may not be specified via plugins"。
  // StateField 拿不到 viewport,这里对全文档扫描;块级目标数量少,代价可接受。
  const blockField = StateField.define<DecorationSet>({
    create: (state) => buildBlockDecorations(state, opts),
    update: (value, tr) =>
      tr.docChanged || tr.selection || tr.effects.some((e) => e.is(setHover))
        ? buildBlockDecorations(tr.state, opts)
        : value,
    provide: (field) => EditorView.decorations.from(field)
  })

  // ── 行内装饰(标题/强调/链接/行内代码/图片/Callout/行内公式)──
  const inlinePlugin = ViewPlugin.fromClass(
    class {
      decorations: DecorationSet
      /** 最近一次鼠标位置:按下 ⌘/Ctrl 的瞬间按它立即刷新手型光标,不等鼠标移动 */
      lastMouse: { x: number; y: number } | null = null

      /** ⌘/Ctrl 按住且悬停在可打开的链接/图片上时显示手型光标,否则还原文本光标 */
      syncOpenCursor(cmd: boolean, pos: number, view: EditorView) {
        const cursor = cmd && findOpenTarget(pos, view, this.decorations) ? 'pointer' : ''
        if (view.contentDOM.style.cursor !== cursor) view.contentDOM.style.cursor = cursor
      }

      constructor(view: EditorView) {
        this.decorations = buildDecorations(view, opts, blockField)
      }

      update(update: ViewUpdate) {
        if (
          update.docChanged ||
          update.selectionSet ||
          update.viewportChanged ||
          update.transactions.some((tr) => tr.effects.some((e) => e.is(setHover)))
        ) {
          this.decorations = buildDecorations(update.view, opts, blockField)
        }
      }
    },
    {
      decorations: (v) => v.decorations,
      eventHandlers: {
        /** ⌘/Ctrl+点击:识别链接/图片并交给外层打开(epub/PDF/笔记/外链/图片查看) */
        mousedown(e: MouseEvent, view: EditorView) {
          if (!(e.metaKey || e.ctrlKey)) return
          const pos = view.posAtCoords({ x: e.clientX, y: e.clientY })
          if (pos == null) return
          const payload = findOpenTarget(pos, view, this.decorations)
          if (!payload) return
          e.preventDefault()
          // 返回 true 阻止 CM 把 ⌘+点击处理成「添加多光标」
          opts.onOpenTarget?.(payload)
          return true
        },
        keydown(e: KeyboardEvent, view: EditorView) {
          // 按下 ⌘/Ctrl 时按最后鼠标位置立即换手型光标(不等鼠标移动)
          if ((e.metaKey || e.ctrlKey) && this.lastMouse) {
            const pos = view.posAtCoords(this.lastMouse)
            if (pos != null) this.syncOpenCursor(true, pos, view)
          }
          return false
        },
        keyup(e: KeyboardEvent, view: EditorView) {
          if (e.key === 'Meta' || e.key === 'Control') view.contentDOM.style.cursor = ''
          return false
        },
        mousemove(e: MouseEvent, view: EditorView) {
          this.lastMouse = { x: e.clientX, y: e.clientY }
          const pos = view.posAtCoords({ x: e.clientX, y: e.clientY })
          if (pos == null) return
          this.syncOpenCursor(e.metaKey || e.ctrlKey, pos, view)
          const cur = view.state.field(hoverField, false)
          // 粘滞:仍在已命中的块范围内则不动作,避免「退码后装饰消失→
          // 再探测不命中→又渲染」的乒乓闪烁
          if (cur && pos >= cur.from && pos <= cur.to) return
          let hit: HoverRange | null = null
          view.state.field(blockField, false)?.between(pos, pos, (from, to) => {
            hit ??= { from, to }
          })
          if (hit || cur) {
            view.dispatch({ effects: setHover.of(hit) })
          }
        },
        mouseleave(_e: MouseEvent, view: EditorView) {
          view.contentDOM.style.cursor = ''
          if (view.state.field(hoverField, false)) {
            view.dispatch({ effects: setHover.of(null) })
          }
        }
      }
    }
  )

  return [blockField, hoverField, inlinePlugin]
}

/** 位置 pos 处 ⌘+点击会打开的目标(链接/图片):⌘+点击打开与手型光标探测共用。
 *  1) 沿语法树上溯找 Link/Image(光标在结构内时装饰已退源码);
 *     Image 内嵌 Link(alt 部分),要越过它优先归到 Image。
 *  2) 渲染态:图片被 MediaWidget 整体替换后,posAtCoords 只能取到
 *     替换区间的边界附近,树定位可能落在节点之外 —— 改查装饰集,
 *     用 ±1 贴边窗口捕获覆盖该位置的媒体 widget。 */
function findOpenTarget(
  pos: number,
  view: EditorView,
  decorations: DecorationSet
): { kind: 'link' | 'image'; href: string; text: string } | null {
  let payload: { kind: 'link' | 'image'; href: string; text: string } | null = null

  type NodeLike = { name: string; from: number; to: number; parent: NodeLike | null }
  let hit: { kind: 'Image' | 'Link'; from: number; to: number } | null = null
  for (let n: NodeLike | null = syntaxTree(view.state).resolveInner(pos, -1); n; n = n.parent) {
    if (n.name === 'Image') {
      hit = { kind: 'Image', from: n.from, to: n.to }
      break
    }
    if (n.name === 'Link' && n.parent?.name !== 'Image') {
      hit = { kind: 'Link', from: n.from, to: n.to }
      break
    }
  }
  if (hit) {
    const raw = view.state.doc.sliceString(hit.from, hit.to)
    const m = raw.match(
      hit.kind === 'Image'
        ? /^!\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+"[^"]*")?\s*\)$/
        : /^\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+"[^"]*")?\s*\)$/
    )
    if (m) payload = { kind: hit.kind === 'Image' ? 'image' : 'link', href: m[2], text: m[1] }
  }

  if (!payload) {
    const from = Math.max(0, pos - 1)
    const to = Math.min(view.state.doc.length, pos + 1)
    decorations.between(from, to, (_f, _t, deco) => {
      const w = (deco.spec as { widget?: unknown }).widget
      if (!payload && w instanceof MediaWidget) {
        payload = { kind: 'image', href: w.rawSrc, text: w.alt }
      }
    })
  }
  return payload
}

/** 光标（任一选区端点）是否落在 [from, to] 内 —— 是则显示原始源码 */
function cursorInside(state: EditorState, from: number, to: number): boolean {
  return state.selection.ranges.some((r) => r.from <= to && r.to >= from)
}

// ── 鼠标 hover 预退码 ──
// block widget 的点击只能映射到块首/块尾附近,无法对准视觉上的具体行。
// 鼠标移入块级装饰范围时先退回源码,点击即落在真实文本行上;移出恢复渲染。
interface HoverRange {
  from: number
  to: number
}

const setHover = StateEffect.define<HoverRange | null>()

const hoverField = StateField.define<HoverRange | null>({
  create: () => null,
  update: (value, tr) => {
    if (tr.docChanged) return null // 文档一变,记录的范围即失效
    for (const e of tr.effects) {
      if (e.is(setHover)) return e.value
    }
    return value
  }
})

/** 光标或鼠标 hover 命中块级范围 —— block widget 的退码判定 */
function cursorOrHoverInside(state: EditorState, from: number, to: number): boolean {
  if (cursorInside(state, from, to)) return true
  const hover = state.field(hoverField, false)
  return !!hover && from <= hover.to && to >= hover.from
}

function overlaps(list: [number, number][], from: number, to: number): boolean {
  for (const [s, e] of list) {
    if (from < e && to > s) return true
  }
  return false
}

/** frontmatter(文档头部的 --- ... --- 块)结束位置,无则 0 */
function frontmatterEnd(doc: Text): number {
  if (doc.lines > 1 && doc.line(1).text.trimEnd() === '---') {
    for (let n = 2; n <= Math.min(doc.lines, 60); n++) {
      if (/^(---|\.\.\.)\s*$/.test(doc.line(n).text)) return doc.line(n).to
    }
  }
  return 0
}

/**
 * 块级装饰集:Mermaid 代码块整体替换为图表 widget、块级数学 $$...$$ 替换为公式 widget。
 * 只产出 Decoration.replace({ block: true }),必须经 StateField 提供(见 livePreviewExtensions)。
 */
function buildBlockDecorations(state: EditorState, opts: LiveOpts): DecorationSet {
  const doc = state.doc
  const entries: DecoEntry[] = []
  // 已处理/需跳过区域:frontmatter、代码、图片 —— 数学扫描要让开
  const covered: [number, number][] = []

  const fmEnd = frontmatterEnd(doc)
  if (fmEnd > 0) covered.push([0, fmEnd])

  // ── 围栏代码块:mermaid 替换为图表 widget,其余整体替换为渲染后的
  //    预览代码块(与阅读视图同管线:高亮/行号/复制按钮)──
  const tree = ensureSyntaxTree(state, doc.length, 100) ?? syntaxTree(state)
  tree.iterate({
    enter: (node) => {
      if (node.from < fmEnd) return false // frontmatter 内不识别块级结构
      if (node.name === 'FencedCode') {
        covered.push([node.from, node.to])
        const inside = cursorOrHoverInside(state, node.from, node.to)
        const firstLine = doc.lineAt(node.from)
        const lastLine = doc.lineAt(node.to)
        // 块级 widget 必须覆盖整行且不能贴文档首尾,否则退回普通代码块样式(行内路)
        const canBlock = !inside && firstLine.number !== 1 && lastLine.number !== doc.lines
        if (canBlock) {
          const text = doc.sliceString(node.from, node.to)
          const nl = text.indexOf('\n')
          const firstLineText = nl === -1 ? text : text.slice(0, nl)
          const fence = firstLineText.match(/^(`{3,}|~{3,})[ \t]*([\w+#.-]*)/)
          // 提取正文:去掉首行围栏与末行闭合围栏
          const lines = text.split('\n')
          let bodyLines = lines.slice(1)
          if (bodyLines.length > 0 && /^(`{3,}|~{3,})\s*$/.test(bodyLines[bodyLines.length - 1])) {
            bodyLines = bodyLines.slice(0, -1)
          }
          const lang = fence?.[2] ?? ''
          const body = bodyLines.join('\n')
          entries.push({
            from: firstLine.from,
            to: lastLine.to,
            deco: Decoration.replace({
              block: true,
              widget:
                lang.toLowerCase() === 'mermaid'
                  ? new MermaidWidget(body, opts.theme)
                  : new CodeBlockWidget(lang, body)
            })
          })
        }
        return false
      }
      if (node.name === 'InlineCode' || node.name === 'Image') {
        covered.push([node.from, node.to])
        return false
      }
      return true
    }
  })

  // ── 块级数学:语法树不解析 $,全文正则扫描(跳过代码区/frontmatter)──
  for (const m of doc.sliceString(0).matchAll(BLOCK_MATH_RE)) {
    const start = m.index ?? 0
    const end = start + m[0].length
    if (overlaps(covered, start, end)) continue
    if (cursorOrHoverInside(state, start, end)) continue
    covered.push([start, end])
    const sLine = doc.lineAt(start)
    const eLine = doc.lineAt(end)
    if (sLine.number === 1 || eLine.number === doc.lines) continue // 块级 widget 不贴文档首尾
    entries.push({
      from: sLine.from,
      to: eLine.to,
      deco: Decoration.replace({ block: true, widget: new MathWidget(m[1].trim(), true) })
    })
  }

  if (entries.length === 0) return Decoration.none
  return RangeSet.of(entries.map((e) => e.deco.range(e.from, e.to)), true)
}

function buildDecorations(view: EditorView, opts: LiveOpts, blockField: StateField<DecorationSet>): DecorationSet {
  const state = view.state
  const doc = state.doc
  const ranges: DecoEntry[] = []
  // 块级装饰(Mermaid/块级数学)来自 StateField;行内扫描要让开这些区域,
  // 既避免双重处理,也避免行内 replace 与 block replace 重叠导致渲染异常
  const blockRanges: [number, number][] = []
  state.field(blockField, false)?.between(0, doc.length, (from, to) => {
    blockRanges.push([from, to])
  })
  // 已被整体替换或属于代码的区域：行内公式扫描需要跳过
  const covered: [number, number][] = [...blockRanges]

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
  const fmEnd = frontmatterEnd(doc)
  if (fmEnd) {
    for (let n = 1; n <= doc.lines; n++) {
      const line = doc.line(n)
      lineDeco(line.from, 'cm-frontmatter-line')
      if (line.to >= fmEnd) break
    }
    covered.push([0, fmEnd])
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
  // 注意:block widget 会把视口切成多段,skipBelow 必须每段重置;
  // 且祖先节点(如 Document)的 from 可能早于 skipBelow,只有「整体
  // 结束于 skipBelow 之前」的节点才真的该剪,否则段首祖先会被误杀
  const tree = syntaxTree(state)
  for (const { from: vFrom, to: vTo } of view.visibleRanges) {
    let skipBelow = -1
    tree.iterate({
      from: vFrom,
      to: vTo,
      enter: (node) => {
        if (node.from < skipBelow && node.to <= skipBelow) return false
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

          // ── 围栏代码块：mermaid 已由 StateField 以块级 widget 替换，
          //    普通代码块加底色并隐藏围栏记号 ──
          case node.name === 'FencedCode': {
            covered.push([node.from, node.to])
            if (overlaps(blockRanges, node.from, node.to)) {
              // 已被块级 widget 整体替换,行内不再做任何装饰
              skipBelow = doc.lineAt(node.to).to
              return false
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
            const baseLineCls = ctype ? `cm-callout-line cm-callout-${ctype}-line` : 'cm-quote-line'
            while (pos <= node.to) {
              const line = doc.lineAt(pos)
              // 首尾行标记:CSS 据此拼出卡片圆角(对齐阅读预览的观感)
              const isFirst = line.number === firstLine.number
              const isLast = line.to >= node.to
              lineDeco(
                line.from,
                `${baseLineCls}${isFirst ? ' cm-bq-first' : ''}${isLast ? ' cm-bq-last' : ''}`
              )
              // 行内 replace(> 记号隐藏/Callout 标签)不能与块级 widget 的替换范围重叠
              if (!inside && !overlaps(blockRanges, line.from, line.to)) {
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

  // ── 行内数学公式（语法树不解析 $，独立扫描；跳过代码区与已替换区域，
  //    含 StateField 生成的块级 $$ 公式 —— 否则 $$x$$ 会被部分匹配成 $x$）──
  for (const { from: vFrom, to: vTo } of view.visibleRanges) {
    const text = state.doc.sliceString(vFrom, vTo)

    for (const m of text.matchAll(INLINE_MATH_RE)) {
      const start = vFrom + (m.index ?? 0)
      const end = start + m[0].length
      if (overlaps(covered, start, end)) continue
      if (cursorInside(state, start, end)) continue
      covered.push([start, end])
      push(start, end, Decoration.replace({ widget: new MathWidget(m[1], false) }))
    }
  }

  // ── emoji 短代码（:seedling: → 🌱，与阅读预览同规则：仅已知短代码，
  //    跳过代码/链接/公式/frontmatter，光标进入时显示源码可编辑）──
  for (const { from: vFrom, to: vTo } of view.visibleRanges) {
    const text = state.doc.sliceString(vFrom, vTo)

    for (const m of text.matchAll(/:([a-z0-9_+-]+):/g)) {
      const emoji = EMOJI_MAP[m[1]]
      if (!emoji) continue
      const start = vFrom + (m.index ?? 0)
      const end = start + m[0].length
      if (overlaps(covered, start, end)) continue
      if (cursorInside(state, start, end)) continue
      push(start, end, Decoration.replace({ widget: new EmojiWidget(emoji) }))
    }
  }

  if (ranges.length === 0) return Decoration.none
  return RangeSet.of(ranges.map((r) => r.deco.range(r.from, r.to)), true)
}
