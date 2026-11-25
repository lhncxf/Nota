import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { showToast } from '@/utils/toast'

export const useSearchStore = defineStore('search', () => {
  const query = ref('')
  const isOpen = ref(false)
  const results = ref<SearchResult[]>([])
  const loading = ref(false)
  const navigateTo = ref<{ path: string; line: number; column: number; query: string } | null>(null)

  const hasResults = computed(() => results.value.length > 0)

  async function search(q?: string) {
    const searchQuery = q ?? query.value
    if (!searchQuery.trim()) {
      results.value = []
      return
    }
    loading.value = true
    try {
      results.value = await window.api.search.fulltext(searchQuery)
    } catch {
      showToast('搜索失败', 'error')
    } finally {
      loading.value = false
    }
  }

  function toggleSearch() {
    isOpen.value = !isOpen.value
    if (!isOpen.value) {
      query.value = ''
      results.value = []
    }
  }

  function openSearch() {
    isOpen.value = true
  }

  function closeSearch() {
    isOpen.value = false
    query.value = ''
    results.value = []
  }

  return {
    query,
    isOpen,
    results,
    loading,
    hasResults,
    navigateTo,
    search,
    toggleSearch,
    openSearch,
    closeSearch
  }
})
