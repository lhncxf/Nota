<template>
  <Teleport to="body">
    <div class="toast-container">
      <TransitionGroup name="toast">
        <div
          v-for="t in toasts"
          :key="t.id"
          class="toast"
          :class="t.type"
        >
          <Icon v-if="t.type === 'error'" icon="lucide:x-circle-outline" width="14" height="14" />
          <Icon v-else-if="t.type === 'success'" icon="lucide:check-circle" width="14" height="14" />
          <Icon v-else icon="lucide:info" width="14" height="14" />
          <span class="toast-msg">{{ t.message }}</span>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { toasts } from '@/utils/toast'
</script>

<style scoped>
.toast-container {
  position: fixed;
  top: calc(var(--titlebar-height) + 45px);
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  z-index: var(--z-toast);
  pointer-events: none;
}

.toast {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: var(--radius-md);
  font-size: var(--fs-13);
  line-height: 1.4;
  box-shadow: var(--shadow-md);
  pointer-events: auto;
  max-width: 380px;
  backdrop-filter: blur(8px);
  border: 1px solid var(--border-light);
}

.toast.info {
  background: var(--accent);
  color: var(--text-inverse);
}

.toast.success {
  background: var(--success);
  color: var(--text-inverse);
}

.toast.error {
  background: var(--danger);
  color: var(--text-inverse);
}

.toast-msg {
  flex: 1;
}

.toast svg {
  flex-shrink: 0;
}

.toast-enter-active {
  transition: all 0.25s ease;
}

.toast-leave-active {
  transition: all 0.2s ease;
}

.toast-enter-from {
  opacity: 0;
  transform: translateY(-10px);
}

.toast-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}
</style>
