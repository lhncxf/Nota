<template>
  <div class="modal-overlay" style="--modal-z:2000" @click.self="cancel">
    <div class="modal-panel modal-panel--scroll" style="width:380px">
      <div class="pw-modal-header">
        <Icon icon="lucide:lock" width="20" height="20" />
        <h2>{{ isSetMode ? '设置密码' : '输入密码' }}</h2>
      </div>

      <div class="pw-modal-body">
        <p class="pw-hint">{{ isSetMode ? '设置密码以保护锁定的内容。' : '请输入密码以继续。' }}</p>
        <div class="pw-field">
          <input
            ref="inputRef"
            v-model="password"
            :type="showPassword ? 'text' : 'password'"
            :placeholder="isSetMode ? '新密码' : '密码'"
            class="pw-input"
            @keydown.enter="handleSubmit"
          />
          <button class="pw-toggle" @click="showPassword = !showPassword">
            <Icon v-if="showPassword" icon="lucide:eye" width="16" height="16" />
            <Icon v-else icon="lucide:eye-off" width="16" height="16" />
          </button>
        </div>
        <div v-if="isSetMode" class="pw-field">
          <input
            v-model="confirmPassword"
            :type="showPassword ? 'text' : 'password'"
            placeholder="确认密码"
            class="pw-input"
            @keydown.enter="handleSubmit"
          />
        </div>
        <p v-if="error" class="pw-error">{{ error }}</p>
        <button v-if="!isSetMode" class="pw-forgot" @click="emit('reset')">忘记密码？</button>
      </div>

      <div class="pw-modal-footer">
        <button class="btn btn-secondary btn-sm" @click="cancel">取消</button>
        <button class="btn btn-primary btn-sm" @click="handleSubmit">{{ isSetMode ? '设置密码' : '确认' }}</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, nextTick } from 'vue'
import { Icon } from '@iconify/vue'

const props = defineProps<{
  mode: 'set' | 'verify'
}>()

const emit = defineEmits<{
  confirm: [password: string]
  cancel: []
  reset: []
}>()

const isSetMode = computed(() => props.mode === 'set')
const password = ref('')
const confirmPassword = ref('')
const showPassword = ref(false)
const error = ref('')
const inputRef = ref<HTMLInputElement | null>(null)

onMounted(() => {
  nextTick(() => inputRef.value?.focus())
})

function handleSubmit() {
  error.value = ''
  if (!password.value) {
    error.value = '请输入密码。'
    return
  }
  if (isSetMode.value) {
    if (password.value !== confirmPassword.value) {
      error.value = '两次输入的密码不一致。'
      return
    }
    if (password.value.length < 4) {
      error.value = '密码至少需要 4 个字符。'
      return
    }
  }
  emit('confirm', password.value)
}

function cancel() {
  emit('cancel')
}
</script>

<style scoped>
.pw-modal-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 20px 24px 0;
  color: var(--text-primary);
}

.pw-modal-header h2 {
  font-size: var(--fs-16);
  font-weight: 600;
}

.pw-modal-body {
  padding: 16px 24px;
}

.pw-hint {
  font-size: var(--fs-14);
  color: var(--text-secondary);
  margin-bottom: 16px;
}

.pw-field {
  position: relative;
  margin-bottom: 10px;
}

.pw-input {
  width: 100%;
  padding: 8px 12px;
  padding-right: 36px;
  background: var(--bg-secondary);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  color: var(--text-primary);
  font-size: var(--fs-14);
  outline: none;
  transition: border-color 0.15s;
}

.pw-input:focus {
  border-color: var(--accent);
}

.pw-field:last-of-type .pw-input {
  padding-right: 12px;
}

.pw-toggle {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--text-tertiary);
  display: flex;
  align-items: center;
}

.pw-toggle:hover {
  color: var(--text-secondary);
}

.pw-error {
  font-size: var(--fs-12);
  color: var(--danger);
  margin-top: 4px;
}

.pw-forgot {
  display: block;
  margin-top: 10px;
  font-size: var(--fs-12);
  color: var(--text-tertiary);
  text-decoration: none;
  text-align: left;
  transition: color 0.15s;
}

.pw-forgot:hover {
  color: var(--accent);
}

.pw-modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 0 24px 20px;
}

</style>
