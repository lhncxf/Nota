<template>
  <div class="modal-overlay" style="--modal-z:200" @click.self="emit('close')">
    <div class="modal-panel cd-dialog">
      <div class="cd-header">
        <div class="cd-header-left">
          <Icon icon="lucide:hourglass" width="16" height="16" />
          <span class="cd-title">倒数日</span>
          <span v-if="store.events.length" class="cd-count">{{ store.events.length }} 个</span>
        </div>
        <button class="cd-close" title="关闭 (Esc)" @click="emit('close')">
          <Icon icon="lucide:x" width="14" height="14" />
        </button>
      </div>

      <!-- 新建 / 编辑表单 -->
      <div v-if="form" class="cd-form">
        <input
          v-model="form.title"
          class="input cd-form-title"
          placeholder="事件名称，如：考研、爸妈生日"
          maxlength="60"
          @keydown.enter.prevent="saveForm"
        />
        <div class="cd-form-grid">
          <label class="cd-field">
            <span class="cd-field-label">日期</span>
            <input v-model="form.date" type="date" class="input" />
          </label>
          <label class="cd-field">
            <span class="cd-field-label">Emoji（可选）</span>
            <input v-model="form.emoji" class="input" placeholder="🎂" maxlength="8" />
          </label>
        </div>
        <div class="cd-form-options">
          <button class="cd-option" :class="{ active: form.repeat === 'yearly' }" @click="form.repeat = form.repeat === 'yearly' ? 'none' : 'yearly'">
            <Icon icon="lucide:repeat-2" width="13" height="13" />每年重复
          </button>
          <button class="cd-option" :class="{ active: form.pinned }" @click="form.pinned = !form.pinned">
            <Icon icon="lucide:pin" width="13" height="13" />置顶
          </button>
          <div class="cd-swatches" title="色卡">
            <button
              v-for="i in 6" :key="i"
              class="cd-swatch" :class="{ active: form.color === i - 1 }"
              :style="{ '--cd': `var(--cd-color-${i - 1})` }"
              @click="form.color = i - 1"
            />
          </div>
        </div>
        <div class="cd-form-actions">
          <button class="btn btn-secondary btn-sm" @click="form = null">取消</button>
          <button class="btn btn-primary btn-sm" @click="saveForm">保存</button>
        </div>
      </div>

      <!-- 列表 -->
      <div class="cd-list">
        <div v-if="!store.loaded" class="cd-empty">加载中…</div>
        <div v-else-if="!store.sorted.length" class="cd-empty">
          <span class="cd-empty-mark"><Icon icon="lucide:hourglass" width="20" height="20" /></span>
          <strong>还没有倒数日</strong>
          <span>记录重要的日子——考试、生日、纪念日，距离它们还有多少天。</span>
          <button class="cd-empty-btn" @click="openCreate"><Icon icon="lucide:plus" width="14" height="14" />添加第一个倒数日</button>
        </div>
        <template v-else>
          <div
            v-for="ev in store.sorted" :key="ev.id"
            class="cd-item"
            :class="{ 'is-today': dayInfo(ev).days === 0 }"
            :style="{ '--cd': `var(--cd-color-${ev.color})` }"
          >
            <span class="cd-item-bar"></span>
            <span v-if="ev.emoji" class="cd-item-emoji">{{ ev.emoji }}</span>
            <div class="cd-item-copy">
              <strong>
                {{ ev.title }}
                <Icon v-if="ev.pinned" icon="lucide:pin" width="11" height="11" class="cd-item-pin" />
              </strong>
              <small>{{ formatEventDate(ev, dayInfo(ev).target) }}</small>
            </div>
            <div class="cd-item-days">
              <strong>{{ dayInfo(ev).days === 0 ? '今天' : Math.abs(dayInfo(ev).days) }}</strong>
              <small>{{ dayUnit(ev) }}</small>
            </div>
            <div class="cd-item-actions">
              <button class="cd-item-btn" :title="ev.pinned ? '取消置顶' : '置顶'" @click="togglePin(ev)">
                <Icon icon="lucide:pin" width="13" height="13" :class="{ 'is-on': ev.pinned }" />
              </button>
              <button class="cd-item-btn" title="编辑" @click="openEdit(ev)"><Icon icon="lucide:pen-line" width="13" height="13" /></button>
              <button class="cd-item-btn is-danger" title="删除" @click="handleDelete(ev)"><Icon icon="lucide:trash-2" width="13" height="13" /></button>
            </div>
          </div>
        </template>
      </div>

      <div v-if="store.sorted.length && !form" class="cd-footer">
        <button class="cd-add" @click="openCreate"><Icon icon="lucide:plus" width="14" height="14" />新建倒数日</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { Icon } from '@iconify/vue'
import type { CountdownEvent } from '@/types'
import { useCountdownStore } from '@/stores/countdown'
import { computeDisplay, formatEventDate } from '@/utils/countdown'
import { showToast } from '@/utils/toast'
import { confirm } from '@/utils/dialog'

const emit = defineEmits<{ close: [] }>()

const store = useCountdownStore()

/** 表单状态：有 id 为编辑，无 id 为新建 */
interface FormState {
  id?: string
  createdAt?: number
  title: string
  date: string
  repeat: 'none' | 'yearly'
  color: number
  emoji: string
  pinned: boolean
}

const form = ref<FormState | null>(null)

function todayStr(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function openCreate() {
  form.value = { title: '', date: todayStr(), repeat: 'none', color: 0, emoji: '', pinned: false }
}

function openEdit(ev: CountdownEvent) {
  form.value = { id: ev.id, createdAt: ev.createdAt, title: ev.title, date: ev.date, repeat: ev.repeat, color: ev.color, emoji: ev.emoji, pinned: ev.pinned }
}

function dayInfo(ev: CountdownEvent) {
  return computeDisplay(ev, store.now)
}

function dayUnit(ev: CountdownEvent): string {
  const days = dayInfo(ev).days
  if (days === 0) return '就是今天'
  return days > 0 ? '天后' : '天前'
}

async function saveForm() {
  if (!form.value) return
  if (!form.value.title.trim()) {
    showToast('请填写事件名称', 'error')
    return
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.value.date)) {
    showToast('请选择日期', 'error')
    return
  }
  try {
    await store.save(form.value)
    showToast(form.value.id ? '已保存修改' : '已添加倒数日', 'success')
    form.value = null
  } catch (e) {
    console.error('[countdown] 保存失败', e)
    showToast('保存失败', 'error')
  }
}

async function togglePin(ev: CountdownEvent) {
  try {
    await store.save({ ...ev, pinned: !ev.pinned })
  } catch (e) {
    console.error('[countdown] 置顶失败', e)
    showToast('操作失败', 'error')
  }
}

async function handleDelete(ev: CountdownEvent) {
  const ok = await confirm(`确定删除「${ev.title}」吗？`)
  if (!ok) return
  try {
    await store.remove(ev.id)
    showToast('已删除', 'success')
  } catch (e) {
    console.error('[countdown] 删除失败', e)
    showToast('删除失败', 'error')
  }
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key !== 'Escape') return
  if (form.value) form.value = null
  else emit('close')
}

onMounted(() => {
  void store.load()
  document.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  document.removeEventListener('keydown', handleKeydown)
})
</script>

<style scoped>
.cd-dialog { width: min(520px, calc(100vw - 48px)); height: min(620px, calc(100vh - 72px)); }

.cd-header { display: flex; align-items: center; justify-content: space-between; padding: 14px 18px 12px; border-bottom: 1px solid var(--border-light); flex-shrink: 0; }
.cd-header-left { display: flex; align-items: center; gap: 8px; color: var(--accent); }
.cd-title { color: var(--text-primary); font-size: 14px; font-weight: 600; letter-spacing: -0.02em; }
.cd-count { color: var(--text-tertiary); font-size: 11px; }
.cd-close { width: 26px; height: 26px; display: grid; place-items: center; border-radius: var(--radius-sm); color: var(--text-tertiary); transition: background 0.15s, color 0.15s; }
.cd-close:hover { background: var(--bg-hover); color: var(--text-primary); }

/* 表单 */
.cd-form { display: grid; gap: 10px; padding: 14px 18px; border-bottom: 1px solid var(--border-light); background: var(--bg-secondary); flex-shrink: 0; }
.cd-form-title { width: 100%; }
.cd-form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.cd-field { display: grid; gap: 5px; min-width: 0; }
.cd-field-label { color: var(--text-tertiary); font-size: 10px; }
.cd-form-options { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.cd-option { display: inline-flex; align-items: center; gap: 5px; padding: 5px 10px; border: 1px solid var(--border-color); border-radius: var(--radius-full, 999px); color: var(--text-tertiary); font-size: 11px; transition: all 0.15s; }
.cd-option:hover { border-color: var(--accent-soft); color: var(--text-secondary); }
.cd-option.active { border-color: var(--accent); color: var(--accent); background: var(--accent-light); }
.cd-swatches { display: flex; align-items: center; gap: 6px; margin-left: auto; }
.cd-swatch { width: 16px; height: 16px; border-radius: 50%; background: var(--cd); border: 2px solid transparent; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.08); transition: transform 0.15s, box-shadow 0.15s; }
.cd-swatch:hover { transform: scale(1.15); }
.cd-swatch.active { box-shadow: 0 0 0 2px var(--bg-secondary), 0 0 0 3.5px var(--cd); }
.cd-form-actions { display: flex; justify-content: flex-end; gap: 8px; }

/* 列表 */
.cd-list { flex: 1; overflow: auto; padding: 10px 14px 14px; }
.cd-item { position: relative; display: flex; align-items: center; gap: 11px; margin-top: 8px; padding: 12px 12px 12px 15px; border: 1px solid var(--border-color); border-radius: var(--radius-md); background: var(--bg-app); overflow: hidden; transition: border-color 0.15s, background 0.15s; }
.cd-item:hover { border-color: var(--accent-soft); background: var(--bg-hover); }
.cd-item.is-today { border-color: var(--cd); }
.cd-item-bar { position: absolute; left: 0; top: 0; bottom: 0; width: 4px; background: var(--cd); }
.cd-item-emoji { flex: none; font-size: 16px; line-height: 1; }
.cd-item-copy { min-width: 0; flex: 1; display: grid; gap: 4px; }
.cd-item-copy strong { display: flex; align-items: center; gap: 5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text-primary); font-size: 12.5px; font-weight: 600; }
.cd-item-copy small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text-tertiary); font-size: 10px; }
.cd-item-pin { flex: none; color: var(--cd); }
.cd-item-days { flex: none; display: grid; gap: 3px; justify-items: end; }
.cd-item-days strong { color: var(--cd); font: 600 22px var(--font-code); font-variant-numeric: tabular-nums; line-height: 1; letter-spacing: -0.02em; }
.cd-item-days strong:has(+ small) { font-size: 20px; }
.cd-item.is-today .cd-item-days strong { font-family: var(--font-body); font-size: 15px; }
.cd-item-days small { color: var(--text-tertiary); font-size: 10px; }
.cd-item-actions { flex: none; display: flex; gap: 2px; opacity: 0; transition: opacity 0.15s; }
.cd-item:hover .cd-item-actions, .cd-item:focus-within .cd-item-actions { opacity: 1; }
.cd-item-btn { width: 24px; height: 24px; display: grid; place-items: center; border-radius: 6px; color: var(--text-tertiary); transition: background 0.15s, color 0.15s; }
.cd-item-btn:hover { background: var(--bg-hover); color: var(--accent); }
.cd-item-btn .is-on { color: var(--cd); }
.cd-item-btn.is-danger:hover { color: var(--danger); }

/* 空状态 */
.cd-empty { height: 100%; min-height: 240px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; color: var(--text-tertiary); text-align: center; padding: 20px; }
.cd-empty-mark { width: 42px; height: 42px; display: grid; place-items: center; margin-bottom: 4px; border: 1px solid var(--border-color); border-radius: 12px; color: var(--accent); background: var(--bg-secondary); }
.cd-empty strong { color: var(--text-secondary); font-size: 12.5px; font-weight: 500; }
.cd-empty > span:not(.cd-empty-mark) { font-size: 11px; max-width: 260px; line-height: 1.7; }
.cd-empty-btn { display: flex; align-items: center; gap: 6px; margin-top: 6px; padding: 7px 13px; border: 1px solid var(--border-color); border-radius: var(--radius-md); color: var(--accent); font-size: 11px; transition: all 0.15s; }
.cd-empty-btn:hover { border-color: var(--accent); background: var(--accent-light); }

/* 底部新建 */
.cd-footer { flex-shrink: 0; padding: 10px 14px; border-top: 1px solid var(--border-light); }
.cd-add { width: 100%; display: flex; align-items: center; justify-content: center; gap: 6px; padding: 8px; border: 1px dashed var(--border-color); border-radius: var(--radius-md); color: var(--text-tertiary); font-size: 12px; transition: all 0.15s; }
.cd-add:hover { border-color: var(--accent); color: var(--accent); background: var(--accent-light); }

@media (max-width: 700px) {
  .cd-dialog { width: calc(100vw - 24px); height: calc(100vh - 48px); }
  .cd-form-grid { grid-template-columns: 1fr; }
}
</style>
