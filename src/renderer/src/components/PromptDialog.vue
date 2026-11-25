<template>
  <div v-if="state.visible" class="modal-overlay" style="--modal-z:3000" @click.self="handleCancel">
    <div class="modal-panel modal-panel--dialog dialog-panel">
      <div class="dialog-top"><span class="dialog-symbol"><Icon icon="lucide:square-pen" width="17" height="17" /></span><span>输入内容</span></div>
      <p class="dialog-message">{{ state.message }}</p>
      <input
        ref="inputRef"
        v-model="inputValue"
        class="input dialog-input"
        @keydown.enter="handleConfirm"
      />
      <div class="dialog-actions">
        <button class="btn btn-secondary btn-sm" @click="handleCancel">{{ state.cancelText }}</button>
        <button class="btn btn-primary btn-sm" @click="handleConfirm">{{ state.confirmText }}</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, nextTick, onMounted, onUnmounted } from 'vue'
import { Icon } from '@iconify/vue'

type PromptCallback = (r: string | null) => void

const inputRef = ref<HTMLInputElement | null>(null)
const inputValue = ref('')

const state = reactive({
  visible: false,
  message: '',
  defaultValue: '',
  confirmText: '确认',
  cancelText: '取消',
  callback: null as PromptCallback | null
})

function handleOpen(e: CustomEvent) {
  const d = e.detail
  state.message = d.message
  state.defaultValue = d.defaultValue || ''
  state.confirmText = d.confirmText || '确认'
  state.cancelText = d.cancelText || '取消'
  state.callback = d.callback
  inputValue.value = state.defaultValue
  state.visible = true
  nextTick(() => inputRef.value?.focus())
}

function handleConfirm() {
  state.visible = false
  state.callback?.(inputValue.value)
}

function handleCancel() {
  state.visible = false
  state.callback?.(null)
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && state.visible) {
    handleCancel()
  }
}

onMounted(() => {
  document.addEventListener('open-prompt-dialog', handleOpen as EventListener)
  document.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  document.removeEventListener('open-prompt-dialog', handleOpen as EventListener)
  document.removeEventListener('keydown', handleKeydown)
})
</script>

<style scoped>
.dialog-message {
  font-size: var(--fs-14);
  line-height: 1.6;
  color: var(--text-primary);
  margin-bottom: 12px;
}

.dialog-input {
  width: 100%;
  margin-bottom: 16px;
}

.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.dialog-panel { width:min(400px,calc(100vw - 32px));padding:24px;border-radius:16px; }
.dialog-top { display:flex;align-items:center;gap:9px;margin-bottom:14px;color:var(--text-tertiary);font-size:11px; }
.dialog-symbol { width:32px;height:32px;display:grid;place-items:center;border-radius:10px;background:var(--accent-light);color:var(--accent); }
.dialog-message { margin-bottom:13px;font-size:13px;line-height:1.7; }
.dialog-input { margin-bottom:18px;border-radius:9px; }
.dialog-actions .btn { min-width:76px;border-radius:8px; }
</style>
