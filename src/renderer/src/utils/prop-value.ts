// Frontmatter 字段值的显示与还原（NoteInfoPanel 信息面板属性页签使用）

/** 数组以逗号连接显示，标量转字符串 */
export function displayValue(value: unknown): string {
  if (Array.isArray(value)) return value.join(', ')
  return String(value ?? '')
}

/** 逗号(中英文)分隔还原数组;对应位置原元素是数字则保留数字类型 */
export function splitList(text: string, previous?: unknown[]): unknown[] {
  return text
    .split(/[,，]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s, i) => {
      const prev = previous?.[i]
      return typeof prev === 'number' && s !== '' && !Number.isNaN(Number(s)) ? Number(s) : s
    })
}

/** 把输入文本还原为字段值:数组字段(或含逗号)按逗号拆回数组,标量保留原数字类型 */
export function parseValue(raw: string, previous: unknown): unknown {
  const text = raw.trim()
  if (Array.isArray(previous) || text.includes(',') || text.includes('，')) {
    return splitList(text, Array.isArray(previous) ? previous : undefined)
  }
  if (typeof previous === 'number' && text !== '' && !Number.isNaN(Number(text))) {
    return Number(text)
  }
  return text
}
