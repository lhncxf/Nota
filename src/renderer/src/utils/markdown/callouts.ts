// Callout 块（GitHub 风格告警）常量与阅读预览渲染
// 类型/图标/颜色变量与 main.css 中的 --callout-* 保持一致
export const CALLOUT_TYPES = ['note', 'tip', 'info', 'warning', 'danger'] as const
export type CalloutType = (typeof CALLOUT_TYPES)[number]

export const CALLOUT_ICONS: Record<CalloutType, string> = {
  note: '📋',
  tip: '💡',
  info: 'ℹ️',
  warning: '⚠️',
  danger: '⚡'
}

export const CALLOUT_LABELS: Record<CalloutType, string> = {
  note: '备注',
  tip: '提示',
  info: '信息',
  warning: '警告',
  danger: '危险'
}

export function normalizeCalloutType(raw: string): CalloutType | null {
  const t = raw.toLowerCase()
  return (CALLOUT_TYPES as readonly string[]).includes(t) ? (t as CalloutType) : null
}

/** 阅读预览用：将 [!type] blockquote 后处理为 callout 卡片结构 */
export function resolveCallouts(html: string): string {
  return html.replace(/<blockquote>([\s\S]*?)<\/blockquote>/gi, (full, inner) => {
    const typeMatch = inner.match(/\[!(note|tip|info|warning|danger)\]\s*/i)
    if (!typeMatch) return full
    const type = typeMatch[1].toLowerCase() as CalloutType

    const afterTag = inner.slice(typeMatch.index + typeMatch[0].length)
    const firstNewline = afterTag.indexOf('\n')
    const rawTitle = firstNewline === -1 ? afterTag : afterTag.slice(0, firstNewline)
    const title = rawTitle.replace(/<[^>]*>/g, '').trim() || type

    const bodyHtml = inner.slice(typeMatch.index + typeMatch[0].length).replace(/^[^\n]*\n?/, '')
    return `<div class="callout callout-${type}"><div class="callout-header">${CALLOUT_ICONS[type]} ${title}</div><div class="callout-body">${bodyHtml || ''}</div></div>`
  })
}
