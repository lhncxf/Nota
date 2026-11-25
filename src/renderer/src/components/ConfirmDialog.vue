<template>
  <div v-if="state.visible" class="modal-overlay" style="--modal-z:3000" @click.self="handleCancel">
    <div class="modal-panel modal-panel--dialog dialog-panel">
      <div class="dialog-top"><span class="dialog-symbol"><Icon icon="lucide:circle-help" width="17" height="17" /></span><span>确认操作</span></div>
      <p class="dialog-message">{{ state.message }}</p>
      <div class="dialog-actions">
        <button v-if="state.cancelText" class="btn btn-secondary btn-sm" @click="handleCancel">{{ state.cancelText }}</button>
        <button class="btn btn-primary btn-sm" @click="handleConfirm">{{ state.confirmText }}</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { reactive, onMounted, onUnmounted } from 'vue'
import { Icon } from '@iconify/vue'

type ConfirmCallback = (r: boolean) => void

const state = reactive({
  visible: false,
  message: '',
  confirmText: '确认',
  cancelText: '取消',
  callback: null as ConfirmCallback | null
})

function handleOpen(e: CustomEvent) {
  const d = e.detail
  state.message = d.message
  state.confirmText = d.confirmText || '确认'
  state.cancelText = d.cancelText ?? '取消'
  state.callback = d.callback
  state.visible = true
}

function handleConfirm() {
  state.visible = false
  state.callback?.(true)
}

function handleCancel() {
  state.visible = false
  state.callback?.(false)
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && state.visible) {
    handleCancel()
  }
}

onMounted(() => {
  document.addEventListener('open-confirm-dialog', handleOpen as EventListener)
  document.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  document.removeEventListener('open-confirm-dialog', handleOpen as EventListener)
  document.removeEventListener('keydown', handleKeydown)
})
</script>

<style scoped>
.dialog-message {
  font-size: var(--fs-14);
  line-height: 1.6;
  color: var(--text-primary);
  margin-bottom: 20px;
}

.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.dialog-panel { width:min(400px,calc(100vw - 32px));padding:24px;border-radius:16px; }
.dialog-top { display:flex;align-items:center;gap:9px;margin-bottom:14px;color:var(--text-tertiary);font-size:11px; }
.dialog-symbol { width:32px;height:32px;display:grid;place-items:center;border-radius:10px;background:var(--accent-light);color:var(--accent); }
.dialog-message { margin-bottom:22px;font-size:13px;line-height:1.7; }
.dialog-actions .btn { min-width:76px;border-radius:8px; }
</style>
