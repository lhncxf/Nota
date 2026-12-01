<template>
  <div class="web-tab-view">
    <div class="web-toolbar">
      <button class="web-nav-btn" :disabled="!canBack" title="后退" @click="wvRef?.goBack()">
        <Icon icon="lucide:chevron-left" width="15" height="15" />
      </button>
      <button class="web-nav-btn" :disabled="!canForward" title="前进" @click="wvRef?.goForward()">
        <Icon icon="lucide:chevron-right" width="15" height="15" />
      </button>
      <button class="web-nav-btn" :title="loading ? '停止加载' : '刷新'" @click="loading ? wvRef?.stop() : reload()">
        <Icon :icon="loading ? 'lucide:x' : 'lucide:rotate-cw'" width="14" height="14" />
      </button>
      <div class="web-url" :title="currentUrl">
        <Icon icon="lucide:lock" width="11" height="11" class="web-url-lock" />
        <span>{{ displayUrl }}</span>
      </div>
      <button class="web-nav-btn" title="用系统浏览器打开" @click="openInSystem">
        <Icon icon="lucide:external-link" width="14" height="14" />
      </button>
      <div v-if="loading" class="web-progress"></div>
    </div>
    <div class="web-body">
      <!-- src 只在挂载时绑定一次：页面内导航会回写 tab.path，绝不能响应式重绑 src，否则反复重载 -->
      <webview
        ref="wvRef"
        class="web-frame"
        :src="initialSrc"
        @page-title-updated="onTitle"
        @did-navigate="onNavigate"
        @did-navigate-in-page="onNavigate"
        @did-start-loading="loading = true"
        @did-stop-loading="loading = false"
        @did-fail-load="onFail"
      />
      <div v-if="failed" class="web-error">
        <Icon icon="lucide:cloud-off" width="30" height="30" />
        <strong>页面加载失败</strong>
        <span>{{ failedUrl }}</span>
        <div class="web-error-actions">
          <button class="web-error-btn" @click="reload">重试</button>
          <button class="web-error-btn" @click="openInSystem">用系统浏览器打开</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { Icon } from '@iconify/vue'
import { useTabStore } from '@/stores/tabs'
import type { Tab } from '@/types'

const props = defineProps<{ tab: Tab }>()

const tabStore = useTabStore()
const wvRef = ref<{ canGoBack(): boolean; canGoForward(): boolean; goBack(): void; goForward(): void; reload(): void; stop(): void } | null>(null)
const initialSrc = props.tab.path
const currentUrl = ref(props.tab.path)
const loading = ref(false)
const failed = ref(false)
const failedUrl = ref('')
const canBack = ref(false)
const canForward = ref(false)

const displayUrl = computed(() => {
  try {
    const u = new URL(currentUrl.value)
    const path = u.pathname === '/' ? '' : u.pathname
    return `${u.host}${path}`
  } catch {
    return currentUrl.value
  }
})

/** webview 元素挂载后才能拿到方法，挂载后同步一次前进/后退状态 */
onMounted(() => {
  setTimeout(syncNavState, 300)
})

function syncNavState() {
  canBack.value = !!wvRef.value?.canGoBack()
  canForward.value = !!wvRef.value?.canGoForward()
}

/** webview 事件的载荷（url/title/errorCode…）挂在事件对象属性上，而非回调入参 */
function onTitle(e: { title?: string }) {
  if (e?.title) tabStore.updateTabName(props.tab.id, e.title)
}

function onNavigate(e: { url?: string }) {
  const url = e?.url
  if (!url || typeof url !== 'string') return
  currentUrl.value = url
  failed.value = false
  tabStore.updateWebPath(props.tab.id, url)
  syncNavState()
}

function onFail(e: { errorCode: number; errorDesc: string; validatedURL?: string; isMainFrame?: boolean }) {
  // -3 = ERR_ABORTED（导航被打断，多为正常跳转），忽略；只处理主框架失败
  if (e.errorCode === -3 || e.isMainFrame === false) return
  failed.value = true
  failedUrl.value = e.validatedURL || currentUrl.value
  loading.value = false
}

function reload() {
  failed.value = false
  wvRef.value?.reload()
}

function openInSystem() {
  void window.api.shell.openExternal(currentUrl.value)
}

/** TabBar 右键「刷新」对 web 标签的转发 */
function onReloadEvent(e: Event) {
  const detail = (e as CustomEvent<string>).detail
  if (detail === props.tab.id) reload()
}

onMounted(() => document.addEventListener('web-tab-reload', onReloadEvent))
onBeforeUnmount(() => document.removeEventListener('web-tab-reload', onReloadEvent))
</script>

<style scoped>
.web-tab-view { flex:1; min-width:0; min-height:0; display:flex; flex-direction:column; background:var(--bg-surface); }
.web-toolbar { position:relative; flex:none; display:flex; align-items:center; gap:4px; height:36px; padding:0 10px; border-bottom:1px solid var(--border-color-subtle); background:var(--bg-surface); }
.web-nav-btn { width:26px; height:26px; display:grid; place-items:center; flex:none; border-radius:var(--radius-sm); color:var(--text-tertiary); transition:background .15s,color .15s; }
.web-nav-btn:hover:not(:disabled) { background:var(--bg-hover); color:var(--text-primary); }
.web-nav-btn:disabled { opacity:.3; cursor:default; }
.web-url { flex:1; min-width:0; display:flex; align-items:center; gap:6px; height:24px; padding:0 10px; margin:0 4px; border-radius:999px; background:var(--bg-secondary); color:var(--text-secondary); font:11px var(--font-code); overflow:hidden; white-space:nowrap; }
.web-url-lock { flex:none; color:var(--text-tertiary); }
.web-url span { min-width:0; overflow:hidden; text-overflow:ellipsis; }
.web-progress { position:absolute; left:0; right:0; bottom:-1px; height:2px; background:var(--accent); transform-origin:left; animation:web-progress 1.2s ease-in-out infinite; }
@keyframes web-progress { 0% { transform:scaleX(0); opacity:1; } 70% { transform:scaleX(.85); opacity:1; } 100% { transform:scaleX(1); opacity:0; } }
.web-body { position:relative; flex:1; min-height:0; display:flex; }
.web-frame { flex:1; width:100%; height:100%; background:var(--bg-surface); }
.web-error { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:10px; padding:24px; color:var(--text-tertiary); background:var(--bg-surface); text-align:center; }
.web-error strong { color:var(--text-secondary); font-size:13px; font-weight:600; }
.web-error span { max-width:70%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font:11px var(--font-code); }
.web-error-actions { display:flex; gap:8px; margin-top:6px; }
.web-error-btn { padding:6px 14px; border:1px solid var(--border-color); border-radius:var(--radius-md); color:var(--text-secondary); font-size:11px; transition:border-color .15s,color .15s,background .15s; }
.web-error-btn:hover { border-color:var(--accent-soft); color:var(--accent); background:var(--bg-hover); }
</style>
