<template>
  <div class="editor-toolbar">
    <button
      v-for="btn in buttons"
      :key="btn.tooltip"
      class="toolbar-btn"
      :class="{ 'toolbar-btn-emoji': btn.action === 'emoji' }"
      :title="btn.tooltip"
      @click="btn.action === 'emoji' ? openEmojiPicker($event) : handleInsert(btn.insert)"
    >
      <Icon :icon="btn.icon" width="14" height="14" />
    </button>
    <EmojiPicker
      v-if="emojiPickerOpen && emojiAnchor"
      :anchor="emojiAnchor"
      @select="insertEmoji"
      @close="emojiPickerOpen = false"
    />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { Icon } from '@iconify/vue'
import EmojiPicker from '@/components/EmojiPicker.vue'
import { showToast } from '@/utils/toast'

const props = defineProps<{
  editorRef: { insertAtCursor: (text: string) => void; focus: () => void } | null
}>()

const emojiPickerOpen = ref(false)
const emojiAnchor = ref<HTMLElement | null>(null)

function openEmojiPicker(e: MouseEvent) {
  emojiAnchor.value = e.currentTarget as HTMLElement
  emojiPickerOpen.value = true
}

/** 选择 emoji 后以 :短代码: 形式插入光标处 */
function insertEmoji(code: string) {
  emojiPickerOpen.value = false
  if (!props.editorRef) {
    showToast('编辑器未就绪', 'error')
    return
  }
  props.editorRef.focus()
  setTimeout(() => {
    props.editorRef?.insertAtCursor(`:${code}:`)
  }, 10)
}

interface ToolbarButton {
  icon: string
  tooltip: string
  insert: string
  /** emoji 按钮走选择器，不走文本插入 */
  action?: 'emoji'
}

const buttons: ToolbarButton[] = [
  // 文本格式（行内，不加换行）
  { icon: 'lucide:bold', tooltip: '粗体', insert: '**粗体文本**' },
  { icon: 'lucide:italic', tooltip: '斜体', insert: '*斜体文本*' },
  { icon: 'lucide:strikethrough', tooltip: '删除线', insert: '~~删除线~~' },
  { icon: 'lucide:code', tooltip: '行内代码', insert: '`代码`' },
  // 标题
  { icon: 'lucide:heading-1', tooltip: '一级标题', insert: '\n# 一级标题\n' },
  { icon: 'lucide:heading-2', tooltip: '二级标题', insert: '\n## 二级标题\n' },
  { icon: 'lucide:heading-3', tooltip: '三级标题', insert: '\n### 三级标题\n' },
  { icon: 'lucide:heading-4', tooltip: '四级标题', insert: '\n#### 四级标题\n' },
  { icon: 'lucide:heading-5', tooltip: '五级标题', insert: '\n##### 五级标题\n' },
  { icon: 'lucide:heading-6', tooltip: '六级标题', insert: '\n###### 六级标题\n' },
  // 列表
  { icon: 'lucide:list', tooltip: '无序列表', insert: '\n- ' },
  { icon: 'lucide:list-ordered', tooltip: '有序列表', insert: '\n1. ' },
  { icon: 'lucide:check-square', tooltip: '任务列表', insert: '\n- [ ] ' },
  // 代码块
  { icon: 'lucide:file-code', tooltip: '代码块', insert: '\n```\n代码语言\n代码\n```\n' },
  // 嵌入内容（行内，不加换行）
  { icon: 'lucide:link', tooltip: '链接', insert: '[链接文本](url)' },
  { icon: 'lucide:image', tooltip: '图片', insert: '![图片描述](path)' },
  // 引用与标注
  { icon: 'lucide:quote', tooltip: '引用', insert: '\n> \n' },
  { icon: 'lucide:file-text', tooltip: '笔记提示块', insert: '\n> [!note] 标题\n内容\n' },
  { icon: 'lucide:lightbulb', tooltip: '技巧提示块', insert: '\n> [!tip] 标题\n内容\n' },
  { icon: 'lucide:info', tooltip: '信息提示块', insert: '\n> [!info] 标题\n内容\n' },
  { icon: 'lucide:alert-triangle', tooltip: '警告提示块', insert: '\n> [!warning] 标题\n内容\n' },
  { icon: 'lucide:zap', tooltip: '危险提示块', insert: '\n> [!danger] 标题\n内容\n' },
  // 其他
  { icon: 'lucide:minus', tooltip: '分割线', insert: '\n---\n' },
  { icon: 'lucide:table', tooltip: '表格', insert: '\n| 列1 | 列2 |\n|-----|-----|\n| 内容 | 内容 |\n' },
  { icon: 'lucide:sigma', tooltip: '行内数学公式', insert: '$公式$' },
  { icon: 'lucide:square-function', tooltip: '块级数学公式', insert: '\n$$\n公式\n$$\n' },
  { icon: 'lucide:git-branch', tooltip: 'Mermaid', insert: '\n```mermaid\ngraph TD\n  A --> B\n```\n' },
  // emoji 面板（插入 :短代码: 形式，预览时渲染为 emoji）
  { icon: 'lucide:smile', tooltip: 'Emoji', insert: '', action: 'emoji' },
]

function handleInsert(insertText: string) {
  if (!props.editorRef) {
    showToast('编辑器未就绪', 'error')
    return
  }

  // 先让编辑器获得焦点，恢复光标位置
  props.editorRef.focus()

  // 等待焦点恢复后再插入
  setTimeout(() => {
    props.editorRef?.insertAtCursor(insertText)
  }, 10)
}
</script>

<style scoped>
.editor-toolbar {
  display: flex;
  align-items: center;
  gap: 1px;
  padding: 0 8px;
  background: var(--cm-background);
  border-top: 1px solid var(--border-color);
  box-shadow: var(--shadow-md);
  overflow-x: auto;
  overflow-y: hidden;
  flex-shrink: 0;
  order: 999;
  z-index: 10;
}

.toolbar-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  border-radius: var(--radius-xs);
  cursor: pointer;
  transition: all 0.15s;
  flex-shrink: 0;
}

.toolbar-btn:hover {
  background: var(--bg-tertiary);
  color: var(--text-primary);
}

.toolbar-btn:active {
  transform: scale(0.95);
}

.editor-toolbar { order:-1;min-height:40px;padding:0 12px;border-top:0;border-bottom:1px solid var(--border-color-subtle);box-shadow:none;background:var(--bg-surface);gap:2px; }
.toolbar-btn { width:28px;height:28px;border-radius:7px;color:var(--text-tertiary); }
.toolbar-btn:hover { background:var(--bg-elevated);color:var(--text-primary); }
.toolbar-btn:nth-child(5),.toolbar-btn:nth-child(11),.toolbar-btn:nth-child(14),.toolbar-btn:nth-child(15),.toolbar-btn:nth-child(17),.toolbar-btn:nth-child(18),.toolbar-btn:nth-child(23) { margin-left:5px;border-left:1px solid var(--border-color);border-radius:0;padding-left:6px;width:33px; }
.toolbar-btn-emoji { margin-left:5px;border-left:1px solid var(--border-color);border-radius:0;padding-left:6px;width:33px; }
</style>
