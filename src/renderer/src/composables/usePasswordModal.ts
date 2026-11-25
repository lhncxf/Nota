export function requestPasswordModal(mode: 'set' | 'verify'): Promise<string> {
  return new Promise((resolve, reject) => {
    const event = new CustomEvent('open-password-modal', {
      detail: {
        callback: (openModal: (m: 'set' | 'verify') => Promise<string>) => {
          openModal(mode).then(resolve).catch(reject)
        }
      }
    })
    document.dispatchEvent(event)
  })
}
