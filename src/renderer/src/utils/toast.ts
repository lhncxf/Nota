import { ref } from 'vue'

interface Toast {
  id: number
  message: string
  type: 'error' | 'success' | 'info'
}

export const toasts = ref<Toast[]>([])

let counter = 0

export function showToast(message: string, type: Toast['type'] = 'info', duration = 3000) {
  const id = counter++
  toasts.value.push({ id, message, type })
  setTimeout(() => {
    toasts.value = toasts.value.filter(t => t.id !== id)
  }, duration)
}
