import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { CountdownEvent, CountdownEventInput } from '@/types'
import { compareEvents } from '@/utils/countdown'

export const useCountdownStore = defineStore('countdown', () => {
  const events = ref<CountdownEvent[]>([])
  const loaded = ref(false)

  /** 心跳时间源：欢迎页常驻时跨小时/跨天也能自动刷新天数，无需重新 IPC */
  const now = ref(new Date())
  let clockTimer: ReturnType<typeof setInterval> | null = null
  function ensureClock(): void {
    if (clockTimer) return
    clockTimer = setInterval(() => { now.value = new Date() }, 30_000)
  }

  async function load(): Promise<void> {
    try {
      events.value = await window.api.countdown.list()
    } catch {
      events.value = []
    }
    loaded.value = true
    ensureClock()
  }

  /** 新建或编辑；主进程返回全量列表，直接替换本地状态。
   *  必须解构重组为纯对象再过 IPC：Vue 的响应式 Proxy 无法 structured clone，
   *  直接传 form.value 会抛「An object could not be cloned」 */
  async function save(input: CountdownEventInput): Promise<void> {
    const payload: CountdownEventInput = {
      id: input.id,
      createdAt: input.createdAt,
      title: input.title,
      date: input.date,
      repeat: input.repeat,
      color: input.color,
      emoji: input.emoji,
      pinned: input.pinned
    }
    events.value = await window.api.countdown.save(payload)
  }

  async function remove(id: string): Promise<void> {
    events.value = await window.api.countdown.delete(id)
  }

  /** 置顶 > 倒数临近（含今天）> 已过越久越靠后 */
  const sorted = computed(() => [...events.value].sort((a, b) => compareEvents(a, b, now.value)))

  /** 欢迎页横条最多展示 5 个 */
  const strip = computed(() => sorted.value.slice(0, 5))

  return { events, loaded, now, load, save, remove, sorted, strip }
})
