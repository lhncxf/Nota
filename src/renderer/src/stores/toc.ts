import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

export interface TocItem {
  text: string
  depth: number
  id: string
}

export const useTocStore = defineStore('toc', () => {
  const items = ref<TocItem[]>([])
  const currentPath = ref<string | null>(null)

  function parse(markdown: string, notePath: string) {
    currentPath.value = notePath
    const headings: TocItem[] = []
    const regex = /^(#{1,6})\s+(.+)$/gm
    let match: RegExpExecArray | null
    while ((match = regex.exec(markdown)) !== null) {
      const depth = match[1].length
      const text = match[2].trim()
      const id = text.toLowerCase().replace(/[^\w\u4e00-\u9fff]+/g, '-').replace(/^-|-$/g, '')
      headings.push({ text, depth, id })
    }
    items.value = headings
  }

  function clear() {
    items.value = []
    currentPath.value = null
  }

  return { items, currentPath, parse, clear }
})
