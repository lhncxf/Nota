import { defineStore } from 'pinia'
import { ref } from 'vue'

export interface TocItem {
  text: string
  depth: number
  id: string
  /** 标题所在行号(1 起),大纲面板点击跳转用 */
  line: number
}

export const useTocStore = defineStore('toc', () => {
  const items = ref<TocItem[]>([])
  const currentPath = ref<string | null>(null)

  function parse(markdown: string, notePath: string) {
    currentPath.value = notePath
    const headings: TocItem[] = []
    const lines = markdown.split('\n')
    const headingRe = /^(#{1,6})\s+(.+?)\s*$/
    const fenceRe = /^\s*(```|~~~)/
    let inFence = false
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      if (fenceRe.test(line)) {
        inFence = !inFence
        continue
      }
      if (inFence) continue
      const match = headingRe.exec(line)
      if (match) {
        const depth = match[1].length
        const text = match[2].trim()
        const id = text.toLowerCase().replace(/[^\w一-鿿]+/g, '-').replace(/^-|-$/g, '')
        headings.push({ text, depth, id, line: i + 1 })
      }
    }
    items.value = headings
  }

  function clear() {
    items.value = []
    currentPath.value = null
  }

  return { items, currentPath, parse, clear }
})
