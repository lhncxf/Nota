import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { FileNode } from '@/types'
import { showToast } from '@/utils/toast'

export const useFileStore = defineStore('files', () => {
  const tree = ref<FileNode[]>([])
  const loading = ref(false)
  const expandedFolders = ref<Set<string>>(new Set())
  const highlightPath = ref<string | null>(null)

  const allFiles = computed(() => {
    const files: FileNode[] = []
    function collect(nodes: FileNode[]) {
      for (const node of nodes) {
        if (node.type === 'file') files.push(node)
        if (node.children) collect(node.children)
      }
    }
    collect(tree.value)
    return files
  })

  const filteredTree = computed(() => tree.value)

  async function loadTree() {
    loading.value = true
    try {
      tree.value = await window.api.fs.readTree()
    } catch (e: any) {
      showToast('加载文件列表失败', 'error')
    } finally {
      loading.value = false
    }
  }

  function toggleFolder(path: string) {
    if (expandedFolders.value.has(path)) {
      expandedFolders.value.delete(path)
    } else {
      expandedFolders.value.add(path)
    }
  }

  function isExpanded(path: string): boolean {
    return expandedFolders.value.has(path)
  }

  function expandToPath(filePath: string) {
    const parts = filePath.split('/')
    for (let i = 1; i < parts.length; i++) {
      expandedFolders.value.add(parts.slice(0, i).join('/'))
    }
  }

  function expandAll() {
    function collectFolders(nodes: FileNode[]) {
      for (const node of nodes) {
        if (node.type === 'folder') {
          expandedFolders.value.add(node.path)
          if (node.children) collectFolders(node.children)
        }
      }
    }
    collectFolders(tree.value)
  }

  function collapseAll() {
    expandedFolders.value.clear()
  }

  async function createNote(parentPath: string, name: string) {
    const path = parentPath ? `${parentPath}/${name}.md` : `${name}.md`
    try {
      await window.api.fs.createNote(path)
      await loadTree()
    } catch {
      showToast('创建笔记失败', 'error')
    }
    return path
  }

  async function createFolder(parentPath: string, name: string) {
    const path = parentPath ? `${parentPath}/${name}` : name
    try {
      await window.api.fs.createFolder(path)
      expandedFolders.value.add(path)
      await loadTree()
    } catch {
      showToast('创建文件夹失败', 'error')
    }
    return path
  }

  async function deleteItem(path: string) {
    try {
      await window.api.fs.delete(path)
      await loadTree()
      showToast('已删除', 'success')
    } catch {
      showToast('删除失败', 'error')
    }
  }

  async function renameItem(oldPath: string, newName: string) {
    const parts = oldPath.split('/')
    const isFolder = !oldPath.endsWith('.md')
    if (isFolder) {
      parts[parts.length - 1] = newName
    } else {
      parts[parts.length - 1] = `${newName}.md`
    }
    const newPath = parts.join('/')
    try {
      await window.api.fs.rename(oldPath, newPath)
      await loadTree()
    } catch {
      showToast('重命名失败', 'error')
    }
    return newPath
  }

  async function copyItem(srcPath: string, destDir: string) {
    try {
      const newPath = await window.api.fs.copy(srcPath, destDir)
      await loadTree()
      showToast('已复制', 'success')
      return newPath
    } catch {
      showToast('复制失败', 'error')
      return null
    }
  }

  async function moveItem(srcPath: string, destDir: string) {
    try {
      const newPath = await window.api.fs.move(srcPath, destDir)
      await loadTree()
      return newPath
    } catch {
      showToast('移动失败', 'error')
      return null
    }
  }

  return {
    tree,
    loading,
    expandedFolders,
    allFiles,
    filteredTree,
    loadTree,
    toggleFolder,
    isExpanded,
    expandToPath,
    expandAll,
    collapseAll,
    highlightPath,
    createNote,
    createFolder,
    deleteItem,
    renameItem,
    copyItem,
    moveItem
  }
})
