import { defineStore } from 'pinia'
import { ref } from 'vue'

export interface BacklinkItem {
  path: string
  name: string
  context: string
  line: number
}

export const useBacklinkStore = defineStore('backlinks', () => {
  const items = ref<BacklinkItem[]>([])
  const loading = ref(false)
  const currentPath = ref<string | null>(null)

  async function scan(notePath: string) {
    if (!notePath) { items.value = []; currentPath.value = null; return }
    currentPath.value = notePath
    loading.value = true
    try {
      items.value = await window.api.backlinks.scan(notePath)
    } catch {
      items.value = []
    } finally {
      loading.value = false
    }
  }

  return { items, loading, currentPath, scan }
})
