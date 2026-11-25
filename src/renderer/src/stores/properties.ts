import { defineStore } from 'pinia'
import { ref, reactive } from 'vue'
import { useTabStore } from './tabs'
import { showToast } from '@/utils/toast'

export const usePropStore = defineStore('properties', () => {
  const fields = reactive<Record<string, unknown>>({})
  const notePath = ref<string | null>(null)

  function load(path: string, frontmatter: Record<string, unknown> | undefined) {
    notePath.value = path
    Object.keys(fields).forEach(k => delete fields[k])
    if (frontmatter) {
      for (const [k, v] of Object.entries(frontmatter)) {
        fields[k] = v
      }
    }
  }

  function reset() {
    notePath.value = null
    Object.keys(fields).forEach(k => delete fields[k])
  }

  function set(key: string, value: unknown) {
    fields[key] = value
    scheduleSave()
  }

  function remove(key: string) {
    delete fields[key]
    scheduleSave()
  }

  function getAll(): Record<string, unknown> {
    return JSON.parse(JSON.stringify(fields))
  }

  let saveTimer: ReturnType<typeof setTimeout> | null = null
  let pendingPath: string | null = null

  function scheduleSave() {
    if (saveTimer) clearTimeout(saveTimer)
    pendingPath = notePath.value
    saveTimer = setTimeout(() => flushSave(pendingPath), 500)
  }

  async function flushSave(savedPath?: string | null) {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null }
    const path = savedPath ?? notePath.value
    if (!path) return
    if (path !== notePath.value) return
    try {
      const tabStore = useTabStore()
      const cached = tabStore.noteCache[path]
      const body = cached?.body || ''
      await window.api.fs.writeNote(path, body, getAll())
    } catch (e) {
      console.error('[propStore] flushSave error:', e)
      showToast('保存失败', 'error')
    }
  }

  return { fields, notePath, load, reset, set, remove, getAll, flushSave }
})
