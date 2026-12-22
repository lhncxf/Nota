// 实时预览的内联渲染 widget：媒体、数学公式、Mermaid、Callout 标签、代码块
// widget 的 DOM 指针事件全部关闭（CSS），点击会穿透到文本层，
// 从而把光标放进语法范围、触发"显示源码"的降级逻辑
// （代码块 widget 的复制按钮单独恢复事件，见 SourceEditor 的 live-mode 样式）
import { WidgetType } from '@codemirror/view'
import katex from 'katex'
import { renderMermaidInto } from '@/utils/markdown/mermaid'
import { renderCodeBlockHtml } from '@/utils/markdown/render'
import {
  resolveRelativeSrc,
  parseImgQueryParams,
  buildImgStyleFromParams,
  isVideoExt,
  isAudioExt,
  getExt
} from '@/utils/markdown/media'

/** KaTeX 渲染结果缓存（latex + display → html） */
const katexCache = new Map<string, string>()
const KATEX_CACHE_MAX = 300

function katexToHtml(latex: string, display: boolean): string {
  const key = `${display ? 'b' : 'i'}::${latex}`
  const cached = katexCache.get(key)
  if (cached) return cached
  let html: string
  try {
    html = katex.renderToString(latex, { displayMode: display, throwOnError: false })
  } catch {
    return ''
  }
  if (katexCache.size >= KATEX_CACHE_MAX) {
    const first = katexCache.keys().next().value
    if (first !== undefined) katexCache.delete(first)
  }
  katexCache.set(key, html)
  return html
}

export class MathWidget extends WidgetType {
  constructor(readonly latex: string, readonly display: boolean) {
    super()
  }

  override eq(other: MathWidget): boolean {
    return other.latex === this.latex && other.display === this.display
  }

  override toDOM() {
    const wrap = document.createElement(this.display ? 'div' : 'span')
    wrap.className = this.display ? 'cm-math-block-widget' : 'cm-math-inline-widget'
    const html = katexToHtml(this.latex, this.display)
    if (html) {
      wrap.innerHTML = html
    } else {
      wrap.textContent = this.latex
    }
    return wrap
  }
}

/** :shortcode: emoji 短代码的行内替换 widget（:seedling: → 🌱） */
export class EmojiWidget extends WidgetType {
  constructor(readonly emoji: string) {
    super()
  }

  override eq(other: EmojiWidget): boolean {
    return other.emoji === this.emoji
  }

  override toDOM() {
    const span = document.createElement('span')
    span.className = 'cm-emoji-widget'
    span.textContent = this.emoji
    return span
  }
}

export class MermaidWidget extends WidgetType {
  constructor(readonly src: string, readonly theme: 'light' | 'dark') {
    super()
  }

  override eq(other: MermaidWidget): boolean {
    return other.src === this.src && other.theme === this.theme
  }

  override toDOM() {
    const wrap = document.createElement('div')
    wrap.className = 'cm-mermaid-widget'
    void renderMermaidInto(wrap, this.src, this.theme)
    return wrap
  }
}

export class MediaWidget extends WidgetType {
  constructor(
    readonly rawSrc: string,
    readonly alt: string,
    readonly notePath: string
  ) {
    super()
  }

  private resolved(): { kind: 'video' | 'audio' | 'image'; src: string; style: string } {
    const { baseSrc, params } = parseImgQueryParams(this.rawSrc)
    const src = resolveRelativeSrc(baseSrc, this.notePath)
    const style = buildImgStyleFromParams(params)
    const ext = getExt(baseSrc)
    if (isVideoExt(ext)) return { kind: 'video', src, style }
    if (isAudioExt(ext)) return { kind: 'audio', src, style }
    return { kind: 'image', src, style }
  }

  override eq(other: MediaWidget): boolean {
    return other.rawSrc === this.rawSrc && other.notePath === this.notePath
  }

  override toDOM() {
    const { kind, src, style } = this.resolved()
    const wrap = document.createElement('span')
    wrap.className = 'cm-media-widget cm-media-' + kind
    if (kind === 'video') {
      const el = document.createElement('video')
      el.controls = true
      el.preload = 'metadata'
      el.src = src
      if (style) el.setAttribute('style', style)
      wrap.appendChild(el)
    } else if (kind === 'audio') {
      const el = document.createElement('audio')
      el.controls = true
      el.preload = 'metadata'
      el.src = src
      wrap.appendChild(el)
    } else {
      const el = document.createElement('img')
      el.src = src
      el.alt = this.alt
      if (style) el.setAttribute('style', style)
      el.draggable = false
      wrap.appendChild(el)
    }
    return wrap
  }
}

export class CodeBlockWidget extends WidgetType {
  constructor(readonly lang: string, readonly src: string) {
    super()
  }

  override eq(other: CodeBlockWidget): boolean {
    return other.lang === this.lang && other.src === this.src
  }

  override toDOM() {
    const wrap = document.createElement('div')
    wrap.className = 'cm-code-widget'
    wrap.innerHTML = renderCodeBlockHtml(this.src, this.lang || undefined)
    // 复制按钮:与阅读预览一致的行为(其余区域事件穿透、点击显源码)
    const copyBtn = wrap.querySelector('.code-block-copy')
    copyBtn?.addEventListener('click', () => {
      const codeEl = wrap.querySelector('code')
      if (!codeEl) return
      const text =
        Array.from(codeEl.querySelectorAll('.hljs-cl'))
          .map((el) => el.textContent || '')
          .join('\n') || codeEl.textContent || ''
      navigator.clipboard.writeText(text).catch(() => {})
      copyBtn.classList.add('copied')
      const original = copyBtn.innerHTML
      copyBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>'
      setTimeout(() => {
        copyBtn.classList.remove('copied')
        copyBtn.innerHTML = original
      }, 1500)
    })
    return wrap
  }
}

export class CalloutChipWidget extends WidgetType {
  constructor(readonly icon: string, readonly label: string, readonly type: string) {
    super()
  }

  override eq(other: CalloutChipWidget): boolean {
    return other.type === this.type && other.label === this.label
  }

  override toDOM() {
    const span = document.createElement('span')
    span.className = 'cm-callout-chip cm-callout-chip-' + this.type
    span.textContent = `${this.icon} ${this.label}`
    return span
  }
}
