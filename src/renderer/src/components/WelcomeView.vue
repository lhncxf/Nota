<template>
  <section class="welcome-view">
    <header class="welcome-topline">
      <div>
        <span class="welcome-eyebrow">你的个人知识库</span>
        <h1>{{ greeting }}</h1>
        <p>{{ formattedDate }} · 今天想记下什么？</p>
      </div>
      <button class="welcome-new-button" @click="emit('new-note')">
        <Icon icon="lucide:plus" width="16" height="16" />新建笔记
        <kbd>⌘ N</kbd>
      </button>
    </header>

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

    <div class="welcome-daily">
      <article v-if="poem" class="daily-card" :class="{ 'is-loading': poemLoading }" title="点击换一首" @click="loadPoem">
        <span class="daily-card-eyebrow">古诗词摘录</span>
        <p class="daily-poem-content">{{ poem.content }}</p>
        <p v-if="poem.author || poem.origin" class="daily-card-from">—— {{ [poem.author, poem.origin].filter(Boolean).join(' · ') }}</p>
        <div class="daily-card-foot">
          <button class="daily-card-btn" @click.stop="loadPoem"><Icon icon="lucide:refresh-cw" width="13" height="13" />换一首</button>
          <button class="daily-card-btn" @click.stop="copyPoem"><Icon icon="lucide:copy" width="13" height="13" />复制</button>
        </div>
      </article>

      <article v-if="say" class="daily-card" :class="{ 'is-loading': sayLoading }" title="点击换一句" @click="loadSay">
        <span class="daily-card-eyebrow">每日一言</span>
        <p class="daily-say-content">{{ say.text }}</p>
        <p v-if="say.from" class="daily-card-from">—— {{ say.from }}</p>
        <div class="daily-card-foot">
          <button class="daily-card-btn" @click.stop="loadSay"><Icon icon="lucide:refresh-cw" width="13" height="13" />换一句</button>
          <button class="daily-card-btn" @click.stop="copySay"><Icon icon="lucide:copy" width="13" height="13" />复制</button>
        </div>
      </article>

      <article v-if="history" class="daily-card" :class="{ 'is-loading': historyLoading }" title="点击换一批" @click="rotateHistory">
        <span class="daily-card-eyebrow">历史上的今天</span>
        <div class="daily-history-list">
          <div v-for="ev in visibleHistory" :key="`${ev.year}-${ev.title}`" class="daily-history-item" :title="ev.description || ev.title">
            <span class="daily-history-year">{{ ev.year }}</span>
            <span class="daily-history-title">{{ ev.title }}</span>
          </div>
        </div>
        <p class="daily-card-from">共 {{ history.length }} 条</p>
        <div class="daily-card-foot">
          <button class="daily-card-btn" @click.stop="rotateHistory"><Icon icon="lucide:refresh-cw" width="13" height="13" />换一批</button>
          <button class="daily-card-btn" @click.stop="copyHistory"><Icon icon="lucide:copy" width="13" height="13" />复制</button>
        </div>
      </article>
    </div>

    <div class="welcome-actions">
      <button class="welcome-action-card welcome-action-primary" @click="emit('new-note')">
        <span class="welcome-action-icon"><Icon icon="lucide:square-pen" width="18" height="18" /></span>
        <span class="welcome-action-copy"><strong>写一篇新笔记</strong><small>从空白或模板开始记录</small></span>
        <Icon icon="lucide:arrow-up-right" width="16" height="16" class="welcome-action-arrow" />
      </button>
      <button class="welcome-action-card" @click="emit('open-daily')">
        <span class="welcome-action-icon"><Icon icon="lucide:calendar-days" width="18" height="18" /></span>
        <span class="welcome-action-copy"><strong>打开每日笔记</strong><small>记录今天的想法与进度</small></span>
        <kbd>⌘ D</kbd>
      </button>
      <button class="welcome-action-card" @click="emit('quick-open')">
        <span class="welcome-action-icon"><Icon icon="lucide:search" width="18" height="18" /></span>
        <span class="welcome-action-copy"><strong>查找一篇笔记</strong><small>按名称快速定位</small></span>
        <kbd>⌘ O</kbd>
      </button>
    </div>

    <div class="welcome-lower-grid">
      <section class="welcome-section recent-section">
        <div class="welcome-section-heading">
          <div><span class="welcome-section-eyebrow">继续你的思路</span><h2>最近编辑</h2></div>
          <span class="welcome-section-count">{{ stats?.recentEdited.length || 0 }} 篇</span>
        </div>
        <div v-if="loading" class="welcome-loading">正在整理你的笔记…</div>
        <div v-else-if="stats?.recentEdited.length" class="recent-list">
          <button v-for="note in stats.recentEdited" :key="note.path" class="recent-note" @click="emit('open-note', note.path, note.name)">
            <span class="recent-note-icon"><Icon icon="lucide:file-text" width="16" height="16" /></span>
            <span class="recent-note-copy"><strong>{{ note.name }}</strong><small>{{ note.path }}</small></span>
            <time>{{ relativeTime(note.modifiedAt) }}</time>
            <Icon icon="lucide:arrow-up-right" width="14" height="14" class="recent-note-arrow" />
          </button>
        </div>
        <div v-else class="welcome-empty-recent">
          <span class="empty-note-mark"><Icon icon="lucide:feather" width="20" height="20" /></span>
          <strong>这里会出现最近编辑的笔记</strong>
          <span>创建第一篇笔记，开始构建你的知识库。</span>
          <button @click="emit('new-note')">创建第一篇笔记 <Icon icon="lucide:arrow-right" width="14" height="14" /></button>
        </div>
      </section>

      <aside class="welcome-stats-panel">
        <div class="welcome-section-heading"><div><span class="welcome-section-eyebrow">一点点积累</span><h2>笔记库概览</h2></div><Icon icon="lucide:chart-no-axes-column-increasing" width="17" height="17" /></div>
        <div v-if="loading" class="welcome-loading">加载中…</div>
        <div v-else class="stat-list">
          <div class="stat-row"><span><Icon icon="lucide:files" width="15" height="15" />笔记</span><strong>{{ stats?.totalNotes || 0 }}<small> 篇</small></strong></div>
          <div class="stat-row"><span><Icon icon="lucide:folder" width="15" height="15" />文件夹</span><strong>{{ stats?.totalFolders || 0 }}<small> 个</small></strong></div>
          <div class="stat-row"><span><Icon icon="lucide:paperclip" width="15" height="15" />附件</span><strong>{{ stats?.totalAssets || 0 }}<small> 个</small></strong></div>
        </div>
        <div class="weekly-note"><span class="weekly-note-mark"></span><span>最近 7 天编辑了 <strong>{{ stats?.weeklyCount || 0 }}</strong> 篇笔记</span></div>
      </aside>
    </div>
    <footer class="welcome-footer"><span>Nota</span><span>把灵感留在它该在的地方。</span><button @click="emit('quick-open')">⌘ O <span>快速打开</span></button></footer>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Icon } from '@iconify/vue'
import { showToast } from '@/utils/toast'
import { useCountdownStore } from '@/stores/countdown'
import { computeDisplay, formatEventDate } from '@/utils/countdown'
import type { CountdownEvent } from '@/types'

interface VaultStats {
  totalNotes: number
  totalAssets: number
  totalFolders: number
  weeklyCount: number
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

/** 倒数日横条展示辅助 */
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

const stats = ref<VaultStats | null>(null)
const loading = ref(true)
/** 欢迎页「每日灵感」三张卡片(古诗词 / 一言 / 历史上的今天)各自独立刷新;断网/超时静默隐藏对应卡片 */
const poem = ref<{ content: string; author: string; origin: string } | null>(null)
const say = ref<{ text: string; from: string } | null>(null)
const history = ref<{ title: string; year: string; description: string }[] | null>(null)
const poemLoading = ref(false)
const sayLoading = ref(false)
const historyLoading = ref(false)
const historyOffset = ref(0)
/** 历史卡片每批展示的事件数 */
const HISTORY_PAGE_SIZE = 3

/** 古诗词(jinrishici) */
async function loadPoem() {
  if (poemLoading.value) return
  poemLoading.value = true
  try {
    const result = await window.api.quote.poem()
    if (result?.content) poem.value = { content: result.content, author: result.author, origin: result.origin }
  } catch {
    /* 网络不可用时保持静默 */
  } finally {
    poemLoading.value = false
  }
}

/** 一言(hitokoto) */
async function loadSay() {
  if (sayLoading.value) return
  sayLoading.value = true
  try {
    const result = await window.api.quote.say()
    if (result?.hitokoto) say.value = { text: result.hitokoto, from: [result.from_who, result.from].filter(Boolean).join(' · ') }
  } catch {
    /* 网络不可用时保持静默 */
  } finally {
    sayLoading.value = false
  }
}

/** 历史上的今天(60s API):主进程已按天缓存 */
async function loadHistory() {
  if (historyLoading.value) return
  historyLoading.value = true
  try {
    const events = await window.api.onthisday.events()
    if (events?.length) history.value = events
  } catch {
    /* 网络不可用时保持静默 */
  } finally {
    historyLoading.value = false
  }
}

/** 历史卡片向后翻一批,到末尾循环 */
const visibleHistory = computed(() => {
  if (!history.value) return []
  const len = history.value.length
  const start = historyOffset.value % len
  return Array.from({ length: Math.min(HISTORY_PAGE_SIZE, len) }, (_, i) => history.value![(start + i) % len])
})
function rotateHistory() {
  if (!history.value) return
  historyOffset.value = (historyOffset.value + HISTORY_PAGE_SIZE) % history.value.length
}

/** 复制当前卡片内容,成功与否都给 Toast 反馈 */
async function copyText(text: string, okMessage: string) {
  try {
    await navigator.clipboard.writeText(text)
    showToast(okMessage, 'success')
  } catch {
    showToast('复制失败', 'error')
  }
}
function copyPoem() {
  if (!poem.value) return
  const byline = [poem.value.author, poem.value.origin].filter(Boolean).join(' · ')
  copyText(byline ? `${poem.value.content}\n—— ${byline}` : poem.value.content, '诗词已复制')
}
function copySay() {
  if (!say.value) return
  copyText(say.value.from ? `${say.value.text}\n—— ${say.value.from}` : say.value.text, '一言已复制')
}
function copyHistory() {
  if (!visibleHistory.value.length) return
  const lines = visibleHistory.value.map(ev => `${ev.year} 年，${ev.title}`).join('\n')
  copyText(`历史上的今天（${formattedDate}）\n${lines}`, '历史事件已复制')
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

onMounted(async () => {
  void cdStore.load()
  loadPoem()
  loadSay()
  loadHistory()
  try {
    stats.value = await window.api.stats.get()
  } catch {
    stats.value = { totalNotes: 0, totalAssets: 0, totalFolders: 0, weeklyCount: 0, recentEdited: [] }
  } finally {
    loading.value = false
  }
})
</script>

<style scoped>
.welcome-view { width: min(100%, 1120px); height:100%; margin:0 auto; padding:clamp(38px,7vh,78px) clamp(28px,5vw,72px) 22px; overflow:auto; display:flex; flex-direction:column; gap:clamp(30px,5vh,54px); background:var(--bg-surface); }
.welcome-topline { display:flex; align-items:flex-end; justify-content:space-between; gap:24px; }
.welcome-eyebrow,.welcome-section-eyebrow { color:var(--accent); font:600 10px var(--font-code); letter-spacing:.12em; text-transform:uppercase; }
.welcome-topline h1 { margin-top:12px; color:var(--text-primary); font-size:clamp(30px,3vw,42px); font-weight:500; letter-spacing:-.05em; }
.welcome-topline p { margin-top:9px; color:var(--text-tertiary); font-size:13px; }
.welcome-daily { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:11px; }
.daily-card { min-width:0; display:flex; flex-direction:column; gap:9px; padding:16px 17px 13px; border:1px solid var(--border-color); border-radius:var(--radius-lg); background:var(--bg-app); cursor:pointer; transition:border-color .15s,transform .16s,opacity .15s; user-select:none; }
.daily-card:hover { border-color:var(--accent-soft); transform:translateY(-1px); }
.daily-card.is-loading { opacity:.55; pointer-events:none; }
.daily-card-eyebrow { color:var(--accent); font:600 9px var(--font-code); letter-spacing:.14em; }
.daily-poem-content { flex:1; margin:0; color:var(--text-primary); font-family:var(--font-body); font-size:14px; line-height:1.9; white-space:pre-line; display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:5; overflow:hidden; }
.daily-say-content { flex:1; margin:0; color:var(--text-primary); font-family:var(--font-body); font-size:14px; line-height:1.8; display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:5; overflow:hidden; }
.daily-history-list { flex:1; display:flex; flex-direction:column; gap:7px; }
.daily-history-item { display:flex; align-items:baseline; gap:8px; min-width:0; }
.daily-history-year { flex:none; min-width:36px; color:var(--accent); font:600 12px var(--font-code); font-variant-numeric:tabular-nums; }
.daily-history-title { min-width:0; color:var(--text-primary); font-size:12px; line-height:1.5; display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; overflow:hidden; }
.daily-card-from { margin:0; text-align:right; color:var(--text-tertiary); font-size:11px; }
.daily-card-foot { display:flex; gap:6px; }
.daily-card-btn { display:inline-flex; align-items:center; gap:4px; padding:4px 9px; border-radius:var(--radius-sm); color:var(--text-tertiary); font-size:11px; transition:background .15s,color .15s; }
.daily-card-btn:hover { background:var(--bg-hover); color:var(--accent); }

/* 倒数日横条 */
.welcome-countdown { display:grid; gap:10px; }
.welcome-countdown.is-empty { gap:0; }
.welcome-countdown-head { display:flex; align-items:center; justify-content:space-between; }
.welcome-countdown-eyebrow { color:var(--accent); font:600 10px var(--font-code); letter-spacing:.12em; text-transform:uppercase; }
.welcome-countdown-more { display:inline-flex; align-items:center; gap:3px; padding:4px 8px; border-radius:var(--radius-sm); color:var(--text-tertiary); font-size:11px; transition:background .15s,color .15s; }
.welcome-countdown-more:hover { background:var(--bg-hover); color:var(--accent); }
.welcome-countdown-row { display:grid; grid-template-columns:repeat(auto-fill, minmax(150px, 1fr)); gap:10px; }
.cd-tile { display:flex; align-items:flex-start; flex-direction:column; gap:7px; min-width:0; padding:13px 15px 11px; text-align:left; border:1px solid var(--border-color); border-left:3px solid var(--cd, var(--accent)); border-radius:var(--radius-md); background:var(--bg-app); transition:transform .16s,border-color .16s,background .16s; }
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
.welcome-new-button { display:flex; align-items:center; gap:9px; padding:10px 13px; border-radius:var(--radius-md); background:var(--accent); color:var(--text-inverse); font-size:12px; transition:transform .16s,background .16s; }
.welcome-new-button:hover { background:var(--accent-hover); transform:translateY(-1px); }
.welcome-new-button kbd { margin-left:5px; padding:3px 5px; border-radius:5px; color:rgba(255,255,255,.8); background:rgba(255,255,255,.14); font:10px var(--font-code); }
.welcome-actions { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:11px; }
.welcome-action-card { min-width:0; display:flex; align-items:center; gap:12px; padding:17px 15px; text-align:left; border:1px solid var(--border-color); border-radius:var(--radius-lg); background:var(--bg-surface); transition:transform .16s,border-color .16s,background .16s; }
.welcome-action-card:hover { transform:translateY(-2px); border-color:var(--accent-soft); background:var(--bg-hover); }
.welcome-action-primary { background:var(--accent-light); border-color:transparent; }
.welcome-action-icon { width:35px; height:35px; display:grid; place-items:center; flex:none; border-radius:10px; color:var(--accent); background:var(--bg-surface); }
.welcome-action-copy { min-width:0; display:grid; gap:5px; flex:1; }
.welcome-action-copy strong { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--text-primary); font-size:12px; font-weight:600; }
.welcome-action-copy small { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--text-tertiary); font-size:10px; }
.welcome-action-arrow { flex:none; color:var(--accent); }
.welcome-action-card kbd { flex:none; padding:3px 5px; border-radius:5px; background:var(--bg-elevated); color:var(--text-tertiary); font:10px var(--font-code); }
.welcome-lower-grid { display:grid; grid-template-columns:minmax(0,1.6fr) minmax(240px,.85fr); gap:clamp(24px,4vw,56px); }
.welcome-section-heading { display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:15px; }
.welcome-section-heading h2 { margin-top:5px; font-size:17px; font-weight:600; letter-spacing:-.02em; }
.welcome-section-count { color:var(--text-tertiary); font-size:11px; }
.recent-list { display:flex; flex-direction:column; }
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
.welcome-empty-recent { min-height:180px;display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:9px;color:var(--text-tertiary); }
.empty-note-mark { width:38px;height:38px;display:grid;place-items:center;border:1px solid var(--border-color);border-radius:11px;color:var(--accent);background:var(--bg-secondary); }
.welcome-empty-recent strong { color:var(--text-secondary);font-size:12px;font-weight:500; }
.welcome-empty-recent>span:last-of-type { font-size:11px; }
.welcome-empty-recent button { display:flex;align-items:center;gap:6px;margin-top:3px;color:var(--accent);font-size:11px; }
.welcome-stats-panel { align-self:start;padding:17px 18px;border:1px solid var(--border-color);border-radius:var(--radius-lg);background:var(--bg-secondary); }
.welcome-stats-panel .welcome-section-heading { margin-bottom:10px; }
.welcome-stats-panel .welcome-section-heading>svg { color:var(--accent); }
.stat-list { display:grid; }
.stat-row { display:flex;align-items:center;justify-content:space-between;padding:12px 0;border-bottom:1px solid var(--border-color); }
.stat-row>span { display:flex;align-items:center;gap:8px;color:var(--text-secondary);font-size:11px; }
.stat-row>span svg { color:var(--text-tertiary); }
.stat-row strong { color:var(--text-primary);font-size:15px;font-weight:600; }
.stat-row strong small { color:var(--text-tertiary);font-size:10px;font-weight:400; }
.weekly-note { display:flex;align-items:center;gap:8px;padding-top:14px;color:var(--text-tertiary);font-size:10px; }
.weekly-note strong { color:var(--accent);font-weight:600; }
.weekly-note-mark { width:7px;height:7px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 3px var(--accent-light); }
.welcome-loading { padding:24px 8px;color:var(--text-tertiary);font-size:11px; }
.welcome-footer { display:flex;align-items:center;gap:9px;margin-top:auto;padding-top:16px;border-top:1px solid var(--border-color-subtle);color:var(--text-tertiary);font-size:10px; }
.welcome-footer>span:first-child { color:var(--accent);font-family:var(--font-code);font-weight:700;letter-spacing:.08em; }
.welcome-footer>span:nth-child(2) { flex:1; }
.welcome-footer button { display:flex;align-items:center;gap:7px;padding:5px 7px;border-radius:6px;background:var(--bg-secondary);font:10px var(--font-code); }
.welcome-footer button span { color:var(--text-tertiary);font-family:var(--font-body); }
@media (max-width: 880px) { .welcome-view { padding:34px 24px 18px;gap:30px; }.welcome-daily { grid-template-columns:1fr; }.welcome-actions { grid-template-columns:1fr; }.welcome-action-card { padding:12px 13px; }.welcome-lower-grid { grid-template-columns:1fr; }.welcome-stats-panel { order:-1; } }
</style>
