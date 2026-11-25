export function confirm(message: string, confirmText = '确认', cancelText = '取消'): Promise<boolean> {
  return new Promise((resolve) => {
    const event = new CustomEvent('open-confirm-dialog', {
      detail: { message, confirmText, cancelText, callback: (result: boolean) => resolve(result) }
    })
    document.dispatchEvent(event)
  })
}

export function alert(message: string, confirmText = '好的'): Promise<void> {
  return new Promise((resolve) => {
    const event = new CustomEvent('open-confirm-dialog', {
      detail: { message, confirmText, cancelText: '', callback: () => resolve() }
    })
    document.dispatchEvent(event)
  })
}

export function prompt(message: string, defaultValue = '', confirmText = '确认', cancelText = '取消'): Promise<string | null> {
  return new Promise((resolve) => {
    const event = new CustomEvent('open-prompt-dialog', {
      detail: { message, defaultValue, confirmText, cancelText, callback: (result: string | null) => resolve(result) }
    })
    document.dispatchEvent(event)
  })
}
