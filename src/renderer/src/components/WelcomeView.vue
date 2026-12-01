<template>
  <section class="welcome-view">
    <header class="welcome-topline">
      <div>
        <span class="welcome-eyebrow">你的个人知识库</span>
        <h1>{{ greeting }}</h1>
        <p>{{ formattedDate }} · 今天想记下什么？</p>
      </div>
      <div class="welcome-topline-actions">
        <button class="welcome-top-btn" @click="emit('open-daily')">
          <Icon icon="lucide:calendar-days" width="14" height="14" />今日笔记
          <kbd>⌘ D</kbd>
        </button>
        <button class="welcome-top-btn" @click="emit('quick-open')">
          <Icon icon="lucide:search" width="14" height="14" />快速打开
          <kbd>⌘ O</kbd>
        </button>
        <button class="welcome-new-button" @click="emit('new-note')">
          <Icon icon="lucide:plus" width="14" height="14" />新建笔记
          <kbd>⌘ N</kbd>
        </button>
      </div>
    </header>

    <!-- 工作区：左列输入与继续，右列待办与数据 -->
    <div class="welcome-work-grid">
      <div class="work-col-main">
        <!-- 快速记录 -->
        <div class="work-card capture-card">
          <div class="capture-row">
            <Icon icon="lucide:pen-line" width="15" height="15" class="capture-icon" />
            <input
              v-model="quickCapture"
              class="capture-input"
              :disabled="capturing"
              placeholder="随手记一笔，回车追加到今日笔记…"
              maxlength="500"
              @keydown.enter="captureQuick"
            />
            <button class="capture-btn" :disabled="!quickCapture.trim() || capturing" @click="captureQuick">
              {{ capturing ? '记入中…' : '记下' }}
            </button>
          </div>
        </div>

        <!-- 倒数日横条 -->
        <section v-if="cdStore.loaded" class="welcome-countdown" :class="{ 'is-empty': !cdStore.events.length }">
          <template v-if="cdStore.events.length">
            <div class="welcome-countdown-head">
              <span class="welcome-countdown-eyebrow">倒数日</span>
              <button class="welcome-countdown-more" @click="emit('open-countdown')">
                全部 {{ cdStore.events.length }} 个
                <Icon icon="lucide:chevron-right" width="13" height="13" />
              </button>
            </div>
            <div class="welcome-countdown-row">
              <button
                v-for="ev in cdStore.strip" :key="ev.id"
                class="cd-tile" :class="{ 'is-today': cdDisplay(ev).days === 0 }"
                :style="{ '--cd': `var(--cd-color-${ev.color})` }"
                :title="cdDisplay(ev).label"
                @click="emit('open-countdown')"
              >
                <span class="cd-tile-top">
                  <span v-if="ev.emoji" class="cd-tile-emoji">{{ ev.emoji }}</span>
                  <span class="cd-tile-name">{{ ev.title }}</span>
                  <Icon v-if="ev.pinned" icon="lucide:pin" width="11" height="11" class="cd-tile-pin" />
                </span>
                <span class="cd-tile-days">{{ cdNumber(ev) }}<small v-if="cdDisplay(ev).days !== 0">{{ cdUnit(ev) }}</small></span>
                <span class="cd-tile-date">{{ cdDate(ev) }}</span>
              </button>
              <button class="cd-tile cd-tile--add" @click="emit('open-countdown')">
                <Icon icon="lucide:plus" width="15" height="15" />
                <span>添加</span>
              </button>
            </div>
          </template>
          <button v-else class="cd-tile cd-tile--add cd-tile--solo" @click="emit('open-countdown')">
            <Icon icon="lucide:hourglass" width="15" height="15" />
            <span>添加倒数日</span>
            <small>考试、生日、纪念日，距离重要的日子还有多少天</small>
          </button>
        </section>

        <!-- 最近编辑（左列弹性卡） -->
        <section class="work-card recent-card">
          <div class="welcome-section-heading">
            <div><span class="welcome-section-eyebrow">继续你的思路</span><h2>最近编辑</h2></div>
            <span class="welcome-section-count">{{ stats?.recentEdited.length || 0 }} 篇</span>
          </div>
          <div v-if="loading" class="welcome-loading">正在整理你的笔记…</div>
          <div v-else-if="recentShown.length" class="recent-list recent-list--compact">
            <button v-for="note in recentShown" :key="note.path" class="recent-note" @click="emit('open-note', note.path, note.name)">
              <span class="recent-note-icon"><Icon icon="lucide:file-text" width="14" height="14" /></span>
              <span class="recent-note-copy"><strong>{{ note.name }}</strong></span>
              <time>{{ relativeTime(note.modifiedAt) }}</time>
              <Icon icon="lucide:arrow-up-right" width="13" height="13" class="recent-note-arrow" />
            </button>
          </div>
          <div v-else class="welcome-empty-recent">
            <span class="empty-note-mark"><Icon icon="lucide:feather" width="18" height="18" /></span>
            <strong>还没有编辑记录</strong>
            <span>创建第一篇笔记，开始构建你的知识库。</span>
            <button @click="emit('new-note')">创建第一篇笔记 <Icon icon="lucide:arrow-right" width="13" height="13" /></button>
          </div>
          <div v-if="favNotes.length && !loading" class="fav-chips">
            <button v-for="fav in favNotes" :key="fav.path" class="fav-chip" :title="fav.path" @click="emit('open-note', fav.path, fav.name)">
              <Icon icon="lucide:star" width="11" height="11" /><span>{{ fav.name }}</span>
            </button>
          </div>
        </section>

        <!-- 随机回顾（左列底部） -->
        <div v-if="stats?.randomNote" class="work-card random-card">
          <div class="welcome-section-heading">
            <div><span class="welcome-section-eyebrow">温故知新</span><h2>随机回顾</h2></div>
            <button class="random-reroll" title="换一篇" @click="rerollRandom"><Icon icon="lucide:refresh-cw" width="13" height="13" /></button>
          </div>
          <button class="random-note" @click="stats && emit('open-note', stats.randomNote.path, stats.randomNote.name)">
            <span class="recent-note-icon"><Icon icon="lucide:dices" width="16" height="16" /></span>
            <span class="recent-note-copy"><strong>{{ stats.randomNote.name }}</strong><small>点开重温这篇旧笔记</small></span>
            <Icon icon="lucide:arrow-up-right" width="14" height="14" class="recent-note-arrow" />
          </button>
        </div>
      </div>

      <aside class="work-col-side">
        <!-- 今日待办（append-only：可加，不可删改） -->
        <div class="work-card todo-card">
          <div class="welcome-section-heading">
            <div><span class="welcome-section-eyebrow">来自今日笔记</span><h2>今日待办</h2></div>
            <div class="todo-head-right">
              <span v-if="todoInfo.total > 0" class="welcome-section-count">已完成 {{ todoInfo.done }} / {{ todoInfo.total }}</span>
              <button class="todo-open" title="打开今日笔记" @click="emit('open-daily')">
                <Icon icon="lucide:arrow-up-right" width="13" height="13" />
              </button>
            </div>
          </div>
          <div v-if="todoShown.length" class="todo-list">
            <button
              v-for="(t, i) in todoShown" :key="`${t.text}-${i}`"
              class="todo-item" :class="{ 'is-done': t.done }"
              :title="t.done ? '点击取消完成' : '点击标记完成'"
              @click="toggleTodo(t)"
            >
              <span class="todo-box"><Icon v-if="t.done" icon="lucide:check" width="10" height="10" /></span>
              <span class="todo-text">{{ t.text }}</span>
            </button>
          </div>
          <div v-else class="todo-empty">今天还没有待办，随手加一条吧。</div>
          <div class="todo-add">
            <input
              v-model="todoInput"
              class="todo-add-input"
              :disabled="addingTodo"
              placeholder="追加一条待办…"
              maxlength="300"
              @keydown.enter="addTodo"
            />
            <button class="capture-btn" :disabled="!todoInput.trim() || addingTodo" @click="addTodo">加入</button>
          </div>
        </div>

        <!-- 笔记库概览 -->
        <aside class="work-card stats-card">
          <div class="welcome-section-heading"><div><span class="welcome-section-eyebrow">一点点积累</span><h2>笔记库</h2></div><Icon icon="lucide:chart-no-axes-column-increasing" width="17" height="17" /></div>
          <div v-if="loading" class="welcome-loading">加载中…</div>
          <div v-else class="stat-list">
            <div class="stat-row"><span><Icon icon="lucide:files" width="15" height="15" />笔记</span><strong>{{ stats?.totalNotes || 0 }}<small> 篇</small></strong></div>
            <div class="stat-row"><span><Icon icon="lucide:feather" width="15" height="15" />字数</span><strong>{{ wordsLabel }}<small v-if="stats?.totalWords"> 字</small></strong></div>
            <div class="stat-row"><span><Icon icon="lucide:paperclip" width="15" height="15" />附件</span><strong>{{ stats?.totalAssets || 0 }}<small> 个</small></strong></div>
          </div>
          <div class="heat-meta">
            <span class="heat-streak" :class="{ 'is-zero': streak === 0 }">
              <Icon icon="lucide:flame" width="13" height="13" />连续 {{ streak }} 天
            </span>
            <span class="heat-weekly">近 7 天 {{ stats?.weeklyCount || 0 }} 篇</span>
          </div>
          <div class="heat-grid">
            <span v-for="d in heatCells" :key="d.date" class="heat-cell" :class="heatClass(d.count)" :title="`${d.date} · ${d.count} 篇`"></span>
          </div>
        </aside>
      </aside>
    </div>

    <footer class="welcome-footer"><span>Nota</span><span>把灵感留在它该在的地方。</span><button @click="emit('quick-open')">⌘ O <span>快速打开</span></button></footer>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import { Icon } from '@iconify/vue'
import { showToast } from '@/utils/toast'
import { useCountdownStore } from '@/stores/countdown'
import { useSettingsStore } from '@/stores/settings'
import { useTabStore } from '@/stores/tabs'
import { computeDisplay, formatEventDate } from '@/utils/countdown'
import type { CountdownEvent } from '@/types'

interface VaultStats {
  totalNotes: number
  totalWords: number
  totalAssets: number
  totalFolders: number
  weeklyCount: number
  heatmap: { date: string; count: number }[]
  randomNote: { name: string; path: string } | null
  recentEdited: { name: string; path: string; modifiedAt: number }[]
}

const emit = defineEmits<{
  'new-note': []
  'quick-open': []
  'open-daily': []
  'open-note': [path: string, name: string]
  'open-countdown': []
}>()

const cdStore = useCountdownStore()
const settingsStore = useSettingsStore()
const tabStore = useTabStore()

const stats = ref<VaultStats | null>(null)
const loading = ref(true)

/* ── 今日笔记 / 待办 / 快速记录 ── */

function todayStr(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const todayNotePath = computed(() => `.daily/${todayStr()}.md`)
const todayNote = ref<{ path: string; body: string } | null>(null)

interface DailyTodo { text: string; done: boolean }

/** 解析今日笔记「今日事项」小节的 checkbox（找不到小节按无待办处理） */
function parseTodos(body: string): { items: DailyTodo[]; done: number; total: number } {
  const lines = body.split('\n')
  const hIdx = lines.findIndex(l => l.trim().startsWith('## 今日事项'))
  if (hIdx === -1) return { items: [], done: 0, total: 0 }
  const items: DailyTodo[] = []
  for (let i = hIdx + 1; i < lines.length; i++) {
    if (lines[i].trimStart().startsWith('## ')) break
    const m = lines[i].match(/^\s*-\s\[( |x|X)\]\s*(.+)$/)
    if (m) items.push({ text: m[2].trim(), done: m[1].toLowerCase() === 'x' })
  }
  return { items, done: items.filter(t => t.done).length, total: items.length }
}

const todoInfo = computed(() => parseTodos(todayNote.value?.body || ''))
/** 展示顺序：未完成在前、已完成后置（勾掉自动沉底）；紧凑模式（矮视口）收窄到 6 条 */
const todoShown = computed(() => {
  const { items } = todoInfo.value
  const cap = compact.value ? 6 : 8
  return [...items.filter(t => !t.done), ...items.filter(t => t.done)].slice(0, cap)
})

const quickCapture = ref('')
const capturing = ref(false)
const todoInput = ref('')
const addingTodo = ref(false)

async function loadToday() {
  try {
    const data = await window.api.fs.readNote(todayNotePath.value)
    todayNote.value = data ? { path: data.path, body: data.body } : null
  } catch {
    todayNote.value = null
  }
}

/** 追加后同步已打开该笔记的编辑器：更新缓存并触发重载，避免编辑器稍后保存时覆盖追加内容 */
async function syncOpenEditor(path: string) {
  const tab = tabStore.tabs.find(t => t.path === path)
  if (!tab) return
  if (tab.isDirty) {
    showToast('今日笔记在编辑器中有未保存修改，请注意稍后同步', 'info')
    return
  }
  const data = await window.api.fs.readNote(path)
  if (data) {
    tabStore.noteCache[path] = { ...data, body: data.body }
    document.dispatchEvent(new Event('tab-refresh'))
  }
}

async function captureQuick() {
  const content = quickCapture.value.trim()
  if (!content || capturing.value) return
  capturing.value = true
  try {
    const r = await window.api.daily.capture(content)
    quickCapture.value = ''
    if (r) {
      showToast(`已记下 · ${r.time}`, 'success')
      await syncOpenEditor(r.path)
    }
  } catch (e) {
    console.error('[welcome] 快速记录失败', e)
    showToast('记录失败', 'error')
  } finally {
    capturing.value = false
  }
}

async function addTodo() {
  const content = todoInput.value.trim()
  if (!content || addingTodo.value) return
  addingTodo.value = true
  try {
    const r = await window.api.daily.appendTodo(content)
    todoInput.value = ''
    if (r) {
      showToast('待办已加入今日笔记', 'success')
      await syncOpenEditor(r.path)
      await loadToday()
    }
  } catch (e) {
    console.error('[welcome] 追加待办失败', e)
    showToast('追加待办失败', 'error')
  } finally {
    addingTodo.value = false
  }
}

/** 勾选/取消待办：翻转今日笔记里的 checkbox 标记 */
async function toggleTodo(t: DailyTodo) {
  try {
    const r = await window.api.daily.toggleTodo(t.text, !t.done)
    if (r) {
      await syncOpenEditor(r.path)
      await loadToday()
    } else {
      showToast('没有在今日笔记中找到这条待办', 'info')
    }
  } catch (e) {
    console.error('[welcome] 勾选待办失败', e)
    showToast('操作失败', 'error')
  }
}

/* ── 统计 / 热力 / 连续记录 / 随机回顾 ── */

const heatCells = computed(() => stats.value?.heatmap?.slice(-24) ?? [])
const streak = computed(() => {
  const days = stats.value?.heatmap
  if (!days?.length) return 0
  // 今天没写不打断连续：从最近一个有记录的日子往前数
  let i = days.length - 1
  if (days[i].count === 0) i--
  let n = 0
  while (i >= 0 && days[i].count > 0) {
    n++
    i--
  }
  return n
})
const wordsLabel = computed(() => {
  const w = stats.value?.totalWords || 0
  return w >= 10000 ? `${(w / 10000).toFixed(1)} 万` : String(w)
})
function heatClass(count: number): string {
  if (count >= 4) return 'l3'
  if (count >= 2) return 'l2'
  if (count >= 1) return 'l1'
  return ''
}

const rerolling = ref(false)
async function rerollRandom() {
  if (rerolling.value) return
  rerolling.value = true
  try {
    stats.value = await window.api.stats.get()
  } catch {
    /* 静默保留当前结果 */
  } finally {
    rerolling.value = false
  }
}

const favNotes = computed(() =>
  settingsStore.favorites.slice(0, 4).map(p => ({ path: p, name: p.split('/').pop() || p }))
)

/** 最近编辑紧凑列表：紧凑模式（矮视口）4 条，常规 6 条 */
const recentShown = computed(() => stats.value?.recentEdited.slice(0, compact.value ? 4 : 6) ?? [])

/** 矮视口紧凑模式：收紧列表条数与密度，保证一屏放下不出现滚动条 */
const compact = ref(false)
const compactQuery = typeof window !== 'undefined' ? window.matchMedia('(max-height: 860px)') : null
function onCompactChange(e: MediaQueryListEvent) {
  compact.value = e.matches
}

const now = new Date()
const greeting = computed(() => {
  const hour = now.getHours()
  if (hour < 11) return '早上好。'
  if (hour < 18) return '下午好。'
  return '晚上好。'
})
const formattedDate = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }).format(now)

function relativeTime(timestamp: number) {
  const days = Math.floor((Date.now() - timestamp) / 86400000)
  if (days <= 0) return '今天'
  if (days === 1) return '昨天'
  if (days < 7) return `${days} 天前`
  return new Intl.DateTimeFormat('zh-CN', { month: 'short', day: 'numeric' }).format(timestamp)
}

/* ── 倒数日横条展示辅助 ── */

function cdDisplay(ev: CountdownEvent) {
  return computeDisplay(ev, cdStore.now)
}
function cdNumber(ev: CountdownEvent): string | number {
  const days = cdDisplay(ev).days
  return days === 0 ? '今天' : Math.abs(days)
}
function cdUnit(ev: CountdownEvent): string {
  const days = cdDisplay(ev).days
  return days === 0 ? '就是今天' : days > 0 ? '天后' : '天前'
}
function cdDate(ev: CountdownEvent): string {
  const prefix = ev.repeat === 'yearly' ? '每年 · ' : ''
  return prefix + formatEventDate(ev, cdDisplay(ev).target)
}

onMounted(async () => {
  compact.value = compactQuery?.matches ?? false
  compactQuery?.addEventListener('change', onCompactChange)
  void cdStore.load()
  loadToday()
  try {
    stats.value = await window.api.stats.get()
  } catch {
    stats.value = { totalNotes: 0, totalWords: 0, totalAssets: 0, totalFolders: 0, weeklyCount: 0, heatmap: [], randomNote: null, recentEdited: [] }
  } finally {
    loading.value = false
  }
})

onBeforeUnmount(() => {
  compactQuery?.removeEventListener('change', onCompactChange)
})
</script>

<style scoped>
.welcome-view { width: min(100%, 1120px); height:100%; margin:0 auto; padding:clamp(38px,7vh,78px) clamp(28px,5vw,72px) 22px; overflow:hidden; display:flex; flex-direction:column; gap:clamp(30px,5vh,54px); background:var(--bg-surface); }
.welcome-topline { display:flex; align-items:flex-end; justify-content:space-between; gap:24px; }
.welcome-eyebrow,.welcome-section-eyebrow { color:var(--accent); font:600 10px var(--font-code); letter-spacing:.12em; text-transform:uppercase; }
.welcome-topline h1 { margin-top:12px; color:var(--text-primary); font-size:clamp(30px,3vw,42px); font-weight:500; letter-spacing:-.05em; }
.welcome-topline p { margin-top:9px; color:var(--text-tertiary); font-size:13px; }

/* 工作区两列（grid 拉伸 + 列内弹性卡吸收高度差，保证左右同高：左最近编辑、右今日待办） */
.welcome-work-grid { flex:1; min-height:0; display:grid; grid-template-columns:minmax(0,1.5fr) minmax(260px,.95fr); gap:clamp(18px,3vw,36px); }
.work-col-main,.work-col-side { min-width:0; display:flex; flex-direction:column; gap:12px; }
.work-card { padding:16px 18px; border:1px solid var(--border-color); border-radius:var(--radius-lg); background:var(--bg-app); }
.work-card .welcome-section-heading { margin-bottom:12px; }
.welcome-section-heading { display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:15px; }
.welcome-section-heading h2 { margin-top:5px; font-size:17px; font-weight:600; letter-spacing:-.02em; }
.welcome-section-count { color:var(--text-tertiary); font-size:11px; }

/* 快速记录（紧凑单行） */
.capture-card { padding:10px 14px; background:var(--bg-secondary); }
.capture-row { display:flex; align-items:center; gap:10px; }
.capture-icon { flex:none; color:var(--accent); }
.capture-input { flex:1; min-width:0; padding:0 2px; border:none; outline:none; background:transparent; color:var(--text-primary); font-family:var(--font-body); font-size:13px; }
.capture-input::placeholder { color:var(--text-tertiary); }
.capture-btn { flex:none; padding:5px 11px; border-radius:var(--radius-sm); background:var(--accent); color:var(--text-inverse); font-size:11px; transition:background .15s,opacity .15s; }
.capture-btn:hover { background:var(--accent-hover); }
.capture-btn:disabled { opacity:.45; cursor:default; }

/* 最近编辑（紧凑）+ 收藏 chips */
.recent-list { display:flex; flex-direction:column; }
.recent-list--compact { flex:1; min-height:0; overflow:hidden; justify-content:space-evenly; }
.recent-list--compact .recent-note { padding:8px 6px; gap:9px; }
.recent-list--compact .recent-note:last-child { border-bottom:none; }
.recent-list--compact .recent-note-icon { width:26px; height:26px; border-radius:8px; }
.recent-card { flex:1; display:flex; flex-direction:column; }
.fav-chips { display:flex; flex-wrap:wrap; gap:6px; margin-top:auto; padding-top:10px; border-top:1px dashed var(--border-color-subtle); }
.fav-chip { display:inline-flex; align-items:center; gap:5px; max-width:170px; padding:4px 10px; border:1px solid var(--border-color); border-radius:999px; background:var(--bg-surface); color:var(--text-secondary); font-size:11px; transition:border-color .15s,color .15s,background .15s; }
.fav-chip:hover { border-color:var(--accent-soft); color:var(--accent); background:var(--bg-hover); }
.fav-chip svg { flex:none; color:var(--warning); }
.fav-chip span { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.recent-note { width:100%; display:flex; align-items:center; gap:11px; padding:11px 8px; text-align:left; border-bottom:1px solid var(--border-color-subtle); border-radius:8px; transition:background .15s; }
.recent-note:hover { background:var(--bg-hover); }
.recent-note-icon { width:33px;height:33px;display:grid;place-items:center;flex:none;border:1px solid var(--border-color);border-radius:9px;color:var(--text-tertiary);background:var(--bg-surface); }
.recent-note-copy { min-width:0;display:grid;gap:4px;flex:1; }
.recent-note-copy strong,.recent-note-copy small { overflow:hidden;text-overflow:ellipsis;white-space:nowrap; }
.recent-note-copy strong { color:var(--text-primary);font-size:12px;font-weight:500; }
.recent-note-copy small { color:var(--text-tertiary);font-size:10px; }
.recent-note time { flex:none;color:var(--text-tertiary);font-size:10px; }
.recent-note-arrow { flex:none;color:var(--accent);opacity:0;transition:opacity .15s; }
.recent-note:hover .recent-note-arrow { opacity:1; }
.welcome-empty-recent { min-height:120px;display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:9px;color:var(--text-tertiary); }
.empty-note-mark { width:38px;height:38px;display:grid;place-items:center;border:1px solid var(--border-color);border-radius:11px;color:var(--accent);background:var(--bg-secondary); }
.welcome-empty-recent strong { color:var(--text-secondary);font-size:12px;font-weight:500; }
.welcome-empty-recent>span:last-of-type { font-size:11px; }
.welcome-empty-recent button { display:flex;align-items:center;gap:6px;margin-top:3px;color:var(--accent);font-size:11px; }

/* 今日待办（右列弹性卡：吸收高度差） */
.todo-card { flex:1; display:flex; flex-direction:column; }
.todo-list { flex:1; min-height:0; overflow:hidden; display:flex; flex-direction:column; justify-content:space-evenly; gap:2px; }
.todo-item { display:flex; align-items:center; gap:9px; padding:7px 6px; border-radius:8px; text-align:left; transition:background .15s; }
.todo-item:hover { background:var(--bg-hover); }
.todo-box { display:grid; place-items:center; flex:none; width:13px; height:13px; border:1.5px solid var(--text-tertiary); border-radius:4px; transition:border-color .15s,background .15s; color:var(--accent); }
.todo-item:hover .todo-box { border-color:var(--accent); }
.todo-item.is-done .todo-box { border-color:var(--accent); background:var(--accent-light); }
.todo-item.is-done .todo-text { color:var(--text-tertiary); text-decoration:line-through; }
.todo-head-right { display:flex; align-items:center; gap:6px; }
.todo-open { width:24px; height:24px; display:grid; place-items:center; border-radius:6px; color:var(--text-tertiary); transition:background .15s,color .15s; }
.todo-open:hover { background:var(--bg-hover); color:var(--accent); }
.todo-text { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--text-secondary); font-size:12px; }
.todo-empty { padding:6px 6px 10px; color:var(--text-tertiary); font-size:11px; }
.todo-add { display:flex; gap:7px; margin-top:auto; padding-top:11px; border-top:1px solid var(--border-color-subtle); }
.todo-add-input { flex:1; min-width:0; padding:6px 10px; border:1px solid var(--border-color); border-radius:var(--radius-sm); outline:none; background:var(--bg-surface); color:var(--text-primary); font-family:var(--font-body); font-size:12px; transition:border-color .15s; }
.todo-add-input:focus { border-color:var(--accent); }
.todo-add-input::placeholder { color:var(--text-tertiary); }

/* 笔记库概览 + 热力 */
.stat-list { display:grid; }
.stat-row { display:flex;align-items:center;justify-content:space-between;padding:12px 0;border-bottom:1px solid var(--border-color); }
.stat-row>span { display:flex;align-items:center;gap:8px;color:var(--text-secondary);font-size:11px; }
.stat-row>span svg { color:var(--text-tertiary); }
.stat-row strong { color:var(--text-primary);font-size:15px;font-weight:600; }
.stat-row strong small { color:var(--text-tertiary);font-size:10px;font-weight:400; }
.heat-meta { display:flex; align-items:center; justify-content:space-between; gap:8px; margin-top:12px; }
.heat-streak { display:inline-flex; align-items:center; gap:5px; color:var(--text-secondary); font-size:11px; }
.heat-streak svg { color:var(--warning); }
.heat-streak.is-zero { color:var(--text-tertiary); }
.heat-streak.is-zero svg { color:var(--text-tertiary); }
.heat-weekly { color:var(--text-tertiary); font-size:10px; }
.heat-grid { display:grid; grid-template-columns:repeat(12,1fr); gap:3px; margin-top:8px; }
.heat-cell { width:100%; aspect-ratio:1; border-radius:3px; background:var(--bg-hover); }
.heat-cell.l1 { background:color-mix(in srgb, var(--accent) 30%, transparent); }
.heat-cell.l2 { background:color-mix(in srgb, var(--accent) 60%, transparent); }
.heat-cell.l3 { background:var(--accent); }

/* 随机回顾 */
.random-reroll { width:26px; height:26px; display:grid; place-items:center; border-radius:var(--radius-sm); color:var(--text-tertiary); transition:background .15s,color .15s; }
.random-reroll:hover { background:var(--bg-hover); color:var(--accent); }
.random-note { width:100%; display:flex; align-items:center; gap:11px; padding:10px 8px; border-radius:8px; text-align:left; transition:background .15s; }
.random-note:hover { background:var(--bg-hover); }

.welcome-loading { padding:24px 8px;color:var(--text-tertiary);font-size:11px; }
.welcome-topline-actions { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
.welcome-top-btn { display:flex; align-items:center; gap:6px; padding:7px 11px; border:1px solid var(--border-color); border-radius:var(--radius-md); background:var(--bg-app); color:var(--text-secondary); font-size:11px; transition:border-color .15s,color .15s,background .15s; }
.welcome-top-btn:hover { border-color:var(--accent-soft); color:var(--accent); background:var(--bg-hover); }
.welcome-top-btn kbd { padding:2px 4px; border-radius:4px; background:var(--bg-elevated); color:var(--text-tertiary); font:9px var(--font-code); }
.welcome-new-button { display:flex; align-items:center; gap:6px; padding:7px 11px; border-radius:var(--radius-md); background:var(--accent); color:var(--text-inverse); font-size:11px; transition:transform .16s,background .16s; }
.welcome-new-button:hover { background:var(--accent-hover); transform:translateY(-1px); }
.welcome-new-button kbd { margin-left:2px; padding:2px 4px; border-radius:4px; color:rgba(255,255,255,.8); background:rgba(255,255,255,.14); font:9px var(--font-code); }

/* 倒数日横条 */
.welcome-countdown { display:grid; gap:10px; }
.welcome-countdown.is-empty { gap:0; }
.welcome-countdown-head { display:flex; align-items:center; justify-content:space-between; }
.welcome-countdown-eyebrow { color:var(--accent); font:600 10px var(--font-code); letter-spacing:.12em; text-transform:uppercase; }
.welcome-countdown-more { display:inline-flex; align-items:center; gap:3px; padding:4px 8px; border-radius:var(--radius-sm); color:var(--text-tertiary); font-size:11px; transition:background .15s,color .15s; }
.welcome-countdown-more:hover { background:var(--bg-hover); color:var(--accent); }
.welcome-countdown-row { display:grid; grid-template-columns:repeat(auto-fill, minmax(150px, 1fr)); gap:10px; }
.cd-tile { display:flex; align-items:flex-start; flex-direction:column; gap:7px; min-width:0; padding:13px 15px 11px; text-align:left; border:1px solid var(--border-color); border-left:3px solid var(--cd, var(--accent)); border-radius:var(--radius-md); background:var(--bg-surface); transition:transform .16s,border-color .16s,background .16s; }
.cd-tile:hover { transform:translateY(-1px); border-color:var(--accent-soft); background:var(--bg-hover); }
.cd-tile.is-today { border-color:var(--cd, var(--accent)); }
.cd-tile-top { display:flex; align-items:center; gap:6px; max-width:100%; }
.cd-tile-emoji { flex:none; font-size:12px; line-height:1; }
.cd-tile-name { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--text-secondary); font-size:11px; font-weight:500; }
.cd-tile-pin { flex:none; color:var(--cd, var(--accent)); }
.cd-tile-days { color:var(--cd, var(--accent)); font:600 24px var(--font-code); font-variant-numeric:tabular-nums; line-height:1; letter-spacing:-.02em; }
.cd-tile.is-today .cd-tile-days { font-family:var(--font-body); font-size:16px; letter-spacing:0; }
.cd-tile-days small { margin-left:3px; color:var(--text-tertiary); font:500 10px var(--font-body); letter-spacing:0; }
.cd-tile-date { color:var(--text-tertiary); font-size:10px; }
.cd-tile--add { flex-direction:row; align-items:center; justify-content:center; gap:7px; border-left:1px solid var(--border-color); border-style:dashed; color:var(--text-tertiary); background:transparent; font-size:11px; }
.cd-tile--add:hover { border-color:var(--accent-soft); background:var(--bg-hover); color:var(--accent); }
.cd-tile--solo { padding:13px 15px; justify-content:flex-start; }
.cd-tile--solo small { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--text-tertiary); font-size:11px; }

.welcome-footer { display:flex; align-items:center; gap:9px; margin-top:auto; padding-top:16px; border-top:1px solid var(--border-color-subtle); color:var(--text-tertiary); font-size:10px; }
.welcome-footer>span:first-child { color:var(--accent); font-family:var(--font-code); font-weight:700; letter-spacing:.08em; }
.welcome-footer>span:nth-child(2) { flex:1; }
.welcome-footer button { display:flex; align-items:center; gap:7px; padding:5px 7px; border-radius:6px; background:var(--bg-secondary); font:10px var(--font-code); }
.welcome-footer button span { color:var(--text-tertiary); font-family:var(--font-body); }
@media (max-width: 880px) { .welcome-view { padding:34px 24px 18px;gap:30px; }.welcome-work-grid { grid-template-columns:1fr; } }

/* ── 矮视口自适应：目标 ≥700px 高度内整页不出现滚动条（列表条数由 compact 模式联动收紧） ── */
@media (max-height: 940px) {
  .welcome-view { padding: clamp(28px,5vh,48px) clamp(28px,5vw,72px) 16px; gap: clamp(18px,3.5vh,34px); }
  .welcome-topline h1 { margin-top: 8px; font-size: clamp(24px,2.6vw,34px); }
  .welcome-topline p { margin-top: 6px; }
  .work-card { padding: 12px 14px; }
  .welcome-section-heading { margin-bottom: 10px; }
  .work-card .welcome-section-heading { margin-bottom: 8px; }
  .cd-tile { padding: 10px 13px 9px; }
  .cd-tile-days { font-size: 20px; }
  .stat-row { padding: 9px 0; }
  .heat-meta { margin-top: 8px; }
  .heat-grid { margin-top: 6px; }
  .todo-add { padding-top: 8px; }
  .welcome-footer { padding-top: 10px; }
}
@media (max-height: 860px) {
  .welcome-section-heading h2 { margin-top: 3px; font-size: 15px; }
  .todo-item { padding: 6px 6px; }
  .recent-list--compact .recent-note { padding: 6px 6px; }
  .stat-row { padding: 8px 0; }
  .random-note { padding: 8px 8px; }
}
@media (max-height: 780px) {
  .welcome-footer { display: none; }
}
@media (max-height: 700px) {
  /* 极矮窗口兜底：允许滚动，避免内容被裁切 */
  .welcome-view { overflow: auto; }
}
</style>
