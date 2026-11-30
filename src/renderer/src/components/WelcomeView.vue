<template>
  <section class="welcome-view">
    <header class="welcome-topline">
      <div>
        <span class="welcome-eyebrow">你的个人知识库</span>
        <h1>{{ greeting }}</h1>
        <p>{{ formattedDate }} · 今天想记下什么？</p>
        <p v-if="quote" class="welcome-quote" title="点击换一句" @click="loadQuote">
          「{{ quote.text }}」<small v-if="quote.from">—— {{ quote.from }}</small>
        </p>
      </div>
      <button class="welcome-new-button" @click="emit('new-note')">
        <Icon icon="lucide:plus" width="16" height="16" />新建笔记
        <kbd>⌘ N</kbd>
      </button>
    </header>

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
}>()

const stats = ref<VaultStats | null>(null)
const loading = ref(true)
const quote = ref<{ text: string; from: string } | null>(null)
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

/** 每日摘录:一言(hitokoto)与古诗词(gushi.ci)轮换,点击可换;请求失败静默(不影响页面) */
let quoteSource: 'say' | 'poem' = 'say'
async function loadQuote() {
  try {
    if (quoteSource === 'say') {
      const hit = await window.api.quote.say()
      if (hit) {
        quote.value = {
          text: hit.hitokoto,
          from: [hit.from_who, hit.from].filter(Boolean).join(' · ')
        }
      }
      quoteSource = 'poem'
    } else {
      const poem = await window.api.quote.poem()
      if (poem) {
        quote.value = {
          text: poem.content,
          from: [poem.author, poem.origin].filter(Boolean).join(' · ')
        }
      }
      quoteSource = 'say'
    }
  } catch {
    /* 网络不可用时保持静默 */
  }
}

onMounted(async () => {
  loadQuote()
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
.welcome-quote { margin-top:12px; max-width:520px; color:var(--text-secondary); font-size:12px; font-style:italic; cursor:pointer; transition:color .15s; }
.welcome-quote:hover { color:var(--text-primary); }
.welcome-quote small { font-style:normal; color:var(--text-tertiary); margin-left:4px; }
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
@media (max-width: 880px) { .welcome-view { padding:34px 24px 18px;gap:30px; }.welcome-actions { grid-template-columns:1fr; }.welcome-action-card { padding:12px 13px; }.welcome-lower-grid { grid-template-columns:1fr; }.welcome-stats-panel { order:-1; } }
</style>
