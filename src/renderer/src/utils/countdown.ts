import type { CountdownEvent } from '@/types'

/** 单个事件的展示信息 */
export interface CountdownDisplay {
  /** 与今天的自然日差：>0 还有 N 天，=0 就是今天，<0 已过 N 天（yearly 恒 >= 0） */
  days: number
  /** 参与计算的目标日（yearly 已折算到最近一个周年日），本地时间零点 */
  target: Date
  /** 「还有 3 天 / 就是今天 / 已过 3 天」完整标签 */
  label: string
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function isLeap(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

/** 解析 YYYY-MM-DD 为本地时间零点；非法输入落到当天，避免 NaN 传播 */
function parseDate(dateStr: string): Date {
  const parts = dateStr.split('-').map(Number)
  const [y, m, d] = parts
  if (parts.length !== 3 || [y, m, d].some(n => !Number.isFinite(n))) return startOfDay(new Date())
  return new Date(y, m - 1, d)
}

/** yearly 事件的下一个周年日；平年的 2/29 按 2/28 处理 */
function nextYearlyOccurrence(dateStr: string, today: Date): Date {
  const [m, d] = dateStr.split('-').slice(1).map(Number)
  for (const year of [today.getFullYear(), today.getFullYear() + 1]) {
    const day = m === 2 && d === 29 && !isLeap(year) ? 28 : d
    const occ = new Date(year, m - 1, day)
    if (occ.getTime() >= today.getTime()) return occ
  }
  return today // 不可达兜底
}

/** 计算一个事件相对 now 的天数与标签（全部用本地自然日，避免 UTC 偏移差一天） */
export function computeDisplay(event: CountdownEvent, now = new Date()): CountdownDisplay {
  const today = startOfDay(now)
  const raw = event.repeat === 'yearly' ? nextYearlyOccurrence(event.date, today) : parseDate(event.date)
  const target = startOfDay(raw)
  const days = Math.round((target.getTime() - today.getTime()) / 86400000)
  const label = days === 0 ? '就是今天' : days > 0 ? `还有 ${days} 天` : `已过 ${-days} 天`
  return { days, target, label }
}

/** 列表排序：置顶 > 倒数临近（含今天）> 已过越久越靠后 */
export function compareEvents(a: CountdownEvent, b: CountdownEvent, now = new Date()): number {
  const da = computeDisplay(a, now).days
  const db = computeDisplay(b, now).days
  if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
  const fa = da >= 0 ? 0 : 1
  const fb = db >= 0 ? 0 : 1
  if (fa !== fb) return fa - fb
  return Math.abs(da) - Math.abs(db)
}

const MD_FMT = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric' })
const FULL_FMT = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' })

/** 事件左栏日期说明：yearly 只显示月日，普通事件显示完整日期 */
export function formatEventDate(event: CountdownEvent, target: Date): string {
  return event.repeat === 'yearly' ? MD_FMT.format(target) : FULL_FMT.format(target)
}
