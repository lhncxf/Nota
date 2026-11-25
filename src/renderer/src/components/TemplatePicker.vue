<template>
  <div class="modal-overlay" style="--modal-z:200" @click.self="$emit('close')">
    <div class="modal-panel modal-panel--scroll template-dialog">
      <div class="template-header">
        <span class="template-title">选择模板</span>
        <button class="template-close" @click="$emit('close')">
          <Icon icon="lucide:x" width="18" height="18" />
        </button>
      </div>
      <div class="template-grid">
        <button class="template-card template-card-blank" @click="$emit('select', '')">
          <div class="template-card-icon">
            <Icon icon="lucide:file-plus" width="32" height="32" />
          </div>
          <div class="template-card-name">空白笔记</div>
          <div class="template-card-preview">从空白开始</div>
        </button>
        <button
          v-for="t in templates"
          :key="t.path"
          class="template-card"
          @click="$emit('select', t.content)"
        >
          <span class="template-card-actions">
            <span class="template-card-action" @click.stop="emit('edit', t.path)" title="编辑模板">
              <Icon icon="lucide:pencil" width="13" height="13" />
            </span>
            <span class="template-card-action" @click.stop="handleDeleteTemplate(t)" title="删除模板">
              <Icon icon="lucide:x" width="13" height="13" />
            </span>
          </span>
          <div class="template-card-icon">
            <Icon icon="lucide:file-text" width="32" height="32" />
          </div>
          <div class="template-card-name">{{ t.name }}</div>
          <div class="template-card-preview">{{ t.preview }}</div>
        </button>
        <button class="template-card template-card-add" @click="handleCreateTemplate">
          <div class="template-card-icon">
            <Icon icon="lucide:plus" width="32" height="32" />
          </div>
          <div class="template-card-name">新建模板</div>
          <div class="template-card-preview">自定义模板</div>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { Icon } from '@iconify/vue'
import { prompt as promptDialog } from '@/utils/dialog'
import { confirm as confirmDialog } from '@/utils/dialog'
import { showToast } from '@/utils/toast'

const templates = ref<{ name: string; path: string; preview: string; content: string }[]>([])

async function loadTemplates() {
  templates.value = await window.api.templates.list()
}

onMounted(loadTemplates)

async function handleCreateTemplate() {
  const name = await promptDialog('请输入模板名称：')
  if (!name?.trim()) return
  const path = await window.api.templates.create(name.trim())
  showToast('模板已创建', 'success')
  emit('edit', path)
}

async function handleDeleteTemplate(t: { name: string; path: string }) {
  const confirmed = await confirmDialog(`确认删除模板「${t.name}」？`)
  if (!confirmed) return
  await window.api.templates.delete(t.path)
  await loadTemplates()
  showToast('模板已删除', 'success')
}

const emit = defineEmits<{
  close: []
  select: [content: string]
  edit: [path: string]
}>()
</script>

<style scoped>


.template-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  border-bottom: 1px solid var(--border-color);
}

.template-title {
  font-size: var(--fs-16);
  font-weight: 600;
  color: var(--text-primary);
}

.template-close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: var(--radius-sm);
  color: var(--text-secondary);
}

.template-close:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.template-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
  padding: 16px 20px;
  overflow-y: auto;
}

.template-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 16px 12px;
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  background: var(--bg-secondary);
  cursor: pointer;
  transition: all 0.15s;
  text-align: center;
}

.template-card:hover {
  border-color: var(--accent);
  background: var(--bg-hover);
  transform: translateY(-1px);
}

.template-card-icon {
  color: var(--text-tertiary);
  margin-bottom: 8px;
}

.template-card-blank .template-card-icon {
  color: var(--accent);
}

.template-card-add {
  border-style: dashed;
  background: transparent;
}

.template-card-add .template-card-icon {
  color: var(--text-tertiary);
}

.template-card-add:hover .template-card-icon {
  color: var(--accent);
}

.template-card-actions {
  position: absolute;
  top: 6px;
  right: 6px;
  display: flex;
  gap: 2px;
  opacity: 0;
  transition: opacity 0.15s;
}

.template-card:hover .template-card-actions {
  opacity: 1;
}

.template-card-action {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: var(--radius-sm);
  color: var(--text-tertiary);
}

.template-card-action:hover {
  background: var(--bg-hover);
  color: var(--accent);
}

.template-card-action:last-child:hover {
  color: var(--danger);
}

.template-card-name {
  font-size: var(--fs-14);
  font-weight: 500;
  color: var(--text-primary);
  margin-bottom: 4px;
}

.template-card-preview {
  font-size: var(--fs-12);
  color: var(--text-tertiary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
}

.template-dialog { width:min(760px,calc(100vw - 40px));max-height:min(760px,82vh); }
.template-header { padding:18px 24px; }
.template-grid { grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:11px;padding:20px 24px 24px; }
.template-card { min-height:164px;align-items:flex-start;text-align:left;padding:16px;border-color:var(--border-color-subtle);border-radius:12px;background:var(--bg-surface); }
.template-card:hover { transform:translateY(-2px);box-shadow:var(--shadow-sm); }
.template-card-icon { width:37px;height:37px;display:grid;place-items:center;margin-bottom:14px;border-radius:10px;background:var(--accent-light);color:var(--accent); }
.template-card-icon :deep(svg) { width:18px;height:18px; }
.template-card-name { font-size:12px;font-weight:600; }
.template-card-preview { font-size:10px; }
@media (max-width:600px) { .template-grid { grid-template-columns:repeat(2,minmax(0,1fr)); } }

</style>
