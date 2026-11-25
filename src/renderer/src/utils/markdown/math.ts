// KaTeX 数学公式渲染（阅读预览用；编辑器实时预览走 widgets 中的 MathWidget）
import katex from 'katex'

/** 渲染 HTML 中的 $$...$$ 与 $...$ 公式，保护 pre/code 块不被误渲染 */
export function renderMath(html: string): string {
  const preserved: string[] = []
  let idx = 0

  // 保护 pre/mermaid 和 code 块
  html = html.replace(/<(pre|code)\b[^>]*>[\s\S]*?<\/\1>/gi, (m) => {
    const key = `__MATH_PRESERVE_${idx++}__`
    preserved.push(m)
    return key
  })

  // 块级公式 $$...$$
  html = html.replace(/\$\$([\s\S]*?)\$\$/g, (_, math: string) => {
    try {
      return katex.renderToString(math.trim(), { displayMode: true, throwOnError: false })
    } catch {
      return _
    }
  })

  // 行内公式 $...$（不跨行，不跟数字）
  html = html.replace(/\$(?!\d)([^$\n]+?)(?<!\s)\$/g, (_, math: string) => {
    try {
      return katex.renderToString(math, { displayMode: false, throwOnError: false })
    } catch {
      return _
    }
  })

  // 恢复保护块
  for (let i = 0; i < preserved.length; i++) {
    html = html.replace(`__MATH_PRESERVE_${i}__`, preserved[i])
  }

  return html
}

/** 编辑器实时预览的行内公式正则（不跨行，起始 $ 后不跟数字，结束 $ 前不留空白） */
export const INLINE_MATH_RE = /\$(?!\d)([^$\n]+?)(?<!\s)\$/g
/** 块级公式正则（可跨行） */
export const BLOCK_MATH_RE = /\$\$([\s\S]+?)\$\$/g
