// 阅读预览的 markdown → HTML 渲染管线
// marked 配置 + 媒体/callout/公式后处理，供 Editor.vue 预览面板使用
import { marked } from 'marked'
import { hljs, wrapCodeLines } from './hljs'
import { resolveMediaSrc } from './media'
import { resolveCallouts } from './callouts'
import { renderMath } from './math'
import { EMOJI_MAP } from './emoji-data'

/** :shortcode: 形式的 emoji 短代码 → emoji 字符（GitHub 风格，如 :seedling: → 🌱）。
 *  仅替换 EMOJI_MAP 中的已知短代码；未知写法（时间 12:30、Redis key 等）原样保留。
 *  作为行内扩展挂载，只在文本 token 上生效 —— 代码块/行内代码/链接 URL 天然跳过。 */
const gemojiExtension = {
  name: 'gemoji',
  level: 'inline' as const,
  start(src: string) {
    return src.indexOf(':')
  },
  tokenizer(src: string) {
    const m = /^:([a-z0-9_+-]+):/.exec(src)
    if (m && EMOJI_MAP[m[1]]) {
      return { type: 'gemoji', raw: m[0], emoji: EMOJI_MAP[m[1]], name: m[1] }
    }
    return undefined
  },
  renderer(token: { emoji: string }) {
    return token.emoji
  }
}

marked.use({
  extensions: [gemojiExtension],
  renderer: {
    heading({ text, depth }: { text: string; depth: number }) {
      const id = text.toLowerCase().replace(/[^\w一-鿿]+/g, '-').replace(/^-|-$/g, '')
      return `<h${depth} id="${id}">${text}</h${depth}>\n`
    },
    code({ text, lang }: { text: string; lang?: string }) {
      return renderCodeBlockHtml(text, lang)
    }
  }
})

/** 渲染单个代码块为预览 HTML（含行号与语言高亮）——
 *  阅读预览的 marked 渲染器与编辑器实时预览的代码块 widget 共用 */
export function renderCodeBlockHtml(src: string, lang?: string): string {
  if (lang === 'mermaid') {
    return `<pre class="mermaid">${src}</pre>`
  }
  const language = lang && hljs.getLanguage(lang) ? lang : ''
  const label = lang || ''
  const header = label
    ? `<div class="code-block-header"><span class="code-block-lang">${label}</span><button class="code-block-copy" title="复制代码"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button></div>`
    : ''
  if (language) {
    const highlighted = hljs.highlight(src, { language }).value
    const numbered = wrapCodeLines(highlighted)
    return `<div class="code-block-wrapper">${header}<div class="code-block-body"><pre class="hljs-pre"><code class="hljs language-${language}">${numbered}</code></pre></div></div>`
  }
  const escaped = src
    .replace(/&/g, '&' + 'amp;')
    .replace(/</g, '&' + 'lt;')
    .replace(/>/g, '&' + 'gt;')
  const numbered = wrapCodeLines(escaped)
  return `<div class="code-block-wrapper">${header}<div class="code-block-body"><pre class="hljs-pre"><code>${numbered}</code></pre></div></div>`
}

/** 完整渲染一篇笔记正文为预览 HTML（mermaid 除外，需 DOM 就绪后异步处理） */
export async function renderMarkdownHtml(body: string, notePath: string): Promise<string> {
  let html = await marked(body)
  html = resolveMediaSrc(html, notePath)
  html = resolveCallouts(html)
  html = renderMath(html)
  return html
}

/** 对预览容器内所有 .mermaid 元素执行异步渲染（theme 传 settingsStore.activeEditorTheme() 的返回值） */
export async function renderPreviewMermaid(container: HTMLElement, theme: string) {
  const els = container.querySelectorAll<HTMLElement>('.mermaid')
  if (els.length === 0) return
  try {
    const mermaid = await import('mermaid')
    mermaid.default.initialize({
      startOnLoad: false,
      theme: theme === 'dark' ? 'dark' : 'default',
      securityLevel: 'sandbox'
    })
    await mermaid.default.run({ nodes: [...els] })
  } catch {
    // mermaid 渲染失败静默处理
  }
}
