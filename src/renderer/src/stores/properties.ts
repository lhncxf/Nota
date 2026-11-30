import { defineStore } from 'pinia'
import { ref, reactive } from 'vue'

/**
 * 当前笔记 frontmatter 字段的状态容器(纯状态,不写盘)。
 * 写入由 Editor.vue watch fields → 同步 currentFrontmatter → 防抖 saveNote 统一完成,
 * 保证正文与 frontmatter 走同一条保存路径,避免互相覆盖。
 */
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
  }

  function remove(key: string) {
    delete fields[key]
  }

  return { fields, notePath, load, reset, set, remove }
})
