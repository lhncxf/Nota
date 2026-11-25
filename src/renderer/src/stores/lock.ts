import { defineStore } from 'pinia'
import { ref } from 'vue'
import { showToast } from '@/utils/toast'

export const useLockStore = defineStore('lock', () => {
  const lockedPaths = ref<Set<string>>(new Set())

  async function load() {
    try {
      const paths = await window.api.lock.getAll()
      lockedPaths.value = new Set(paths)
    } catch {
      lockedPaths.value = new Set()
    }
  }

  function isDirectlyLocked(path: string): boolean {
    return lockedPaths.value.has(path)
  }

  function findLockPath(path: string): string | null {
    if (lockedPaths.value.has(path)) return path
    const parts = path.split('/')
    for (let i = 1; i < parts.length; i++) {
      const parent = parts.slice(0, i).join('/')
      if (lockedPaths.value.has(parent)) return parent
    }
    return null
  }

  function isLocked(path: string): boolean {
    if (lockedPaths.value.has(path)) return true
    const parts = path.split('/')
    for (let i = 1; i < parts.length; i++) {
      if (lockedPaths.value.has(parts.slice(0, i).join('/'))) return true
    }
    return false
  }

  async function hasPassword(): Promise<boolean> {
    try {
      return await window.api.lock.hasPassword()
    } catch {
      return false
    }
  }

  async function setPassword(password: string): Promise<boolean> {
    try {
      return await window.api.lock.setPassword(password)
    } catch {
      showToast('设置密码失败', 'error')
      return false
    }
  }

  async function verifyPassword(password: string): Promise<boolean> {
    try {
      return await window.api.lock.verifyPassword(password)
    } catch {
      return false
    }
  }

  async function lockItem(path: string): Promise<void> {
    try {
      const result = await window.api.lock.lock(path)
      lockedPaths.value = new Set(result.locks)
    } catch {
      showToast('锁定失败', 'error')
    }
  }

  async function unlockItem(path: string): Promise<void> {
    try {
      const result = await window.api.lock.unlock(path)
      lockedPaths.value = new Set(result.locks)
    } catch {
      showToast('解锁失败', 'error')
    }
  }

  function updateLocksPath(oldPrefix: string, newPrefix: string) {
    const prefix = oldPrefix.endsWith('/') ? oldPrefix : oldPrefix + '/'
    const updated = new Set<string>()
    for (const p of lockedPaths.value) {
      if (p === oldPrefix || p.startsWith(prefix)) {
        const suffix = p === oldPrefix ? '' : p.slice(prefix.length)
        updated.add(suffix ? `${newPrefix}/${suffix}` : newPrefix)
      } else {
        updated.add(p)
      }
    }
    lockedPaths.value = updated
    window.api.lock.replaceAll(Array.from(updated))
  }

  async function reset(): Promise<void> {
    try {
      await window.api.lock.reset()
      lockedPaths.value = new Set()
    } catch {
      showToast('重置失败', 'error')
    }
  }

  return {
    lockedPaths,
    load,
    isDirectlyLocked,
    findLockPath,
    isLocked,
    hasPassword,
    setPassword,
    verifyPassword,
    lockItem,
    unlockItem,
    updateLocksPath,
    reset
  }
})
