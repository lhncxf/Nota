<template>
  <div class="modal-overlay" style="--modal-z:200" @click.self="$emit('close')">
    <div class="modal-panel modal-panel--scroll modal-panel--settings">
      <div class="modal-header">
        <div class="settings-heading">
          <span class="settings-kicker">NOTA · 工作空间</span>
          <h2>{{ activePage === 'settings' ? '设置' : '帮助文档' }}</h2>
        </div>
        <button class="modal-close" @click="$emit('close')">
          <Icon icon="lucide:x" width="16" height="16" />
        </button>
      </div>

      <div class="settings-nav" role="tablist" aria-label="设置页面">
        <button :class="{ active: activePage === 'settings' }" role="tab" :aria-selected="activePage === 'settings'" @click="activePage = 'settings'">
          <Icon icon="lucide:sliders-horizontal" width="15" height="15" />偏好设置
        </button>
        <button :class="{ active: activePage === 'guide' }" role="tab" :aria-selected="activePage === 'guide'" @click="activePage = 'guide'">
          <Icon icon="lucide:book-open-text" width="15" height="15" />帮助文档
        </button>
      </div>

      <div class="modal-body">
        <div v-if="activePage === 'settings'" class="settings-layout">
          <nav class="settings-sidenav" aria-label="设置目录">
            <span class="sidenav-label">偏好设置</span>
            <button class="sidenav-link" :class="{ active: activeSettingsSection === 'settings-appearance' }" @click="scrollSettings('settings-appearance')"><Icon icon="lucide:moon-star" width="15" height="15" />外观</button>
            <span class="sidenav-label sidenav-label-spaced">笔记库</span>
            <button class="sidenav-link" :class="{ active: activeSettingsSection === 'settings-vault' }" @click="scrollSettings('settings-vault')"><Icon icon="lucide:folder-cog" width="15" height="15" />存储位置</button>
            <button class="sidenav-link" :class="{ active: activeSettingsSection === 'settings-materials' }" @click="scrollSettings('settings-materials')"><Icon icon="lucide:image" width="15" height="15" />素材服务</button>
            <button class="sidenav-link" :class="{ active: activeSettingsSection === 'settings-browser' }" @click="scrollSettings('settings-browser')"><Icon icon="lucide:globe-2" width="15" height="15" />应用内浏览器</button>
            <button class="sidenav-link" :class="{ active: activeSettingsSection === 'settings-daily' }" @click="scrollSettings('settings-daily')"><Icon icon="lucide:calendar-days" width="15" height="15" />每日笔记</button>
            <button class="sidenav-link" :class="{ active: activeSettingsSection === 'settings-history' }" @click="scrollSettings('settings-history')"><Icon icon="lucide:history" width="15" height="15" />版本历史</button>
            <button class="sidenav-link" :class="{ active: activeSettingsSection === 'settings-assets' }" @click="scrollSettings('settings-assets')"><Icon icon="lucide:paperclip" width="15" height="15" />附件管理</button>
          </nav>
          <div class="settings-content">
          <h3 id="settings-appearance" class="settings-section-title">外观</h3>

          <!-- 主题模式 -->
          <div class="setting-group">
            <label class="setting-label">主题模式</label>
            <div class="theme-mode-selector">
              <button
                v-for="mode in themeModes"
                :key="mode.value"
                class="theme-mode-btn"
                :class="{ active: settingsStore.theme === mode.value }"
                @click="settingsStore.save({ theme: mode.value })"
              >
                <Icon :icon="mode.icon" width="18" height="18" />
                <span>{{ mode.label }}</span>
              </button>
            </div>
          </div>

          <!-- 主题配色 -->
          <div class="setting-group">
            <label class="setting-label">主题配色</label>
            <div class="theme-preset-selector">
              <button
                v-for="preset in themePresets"
                :key="preset.value"
                class="theme-preset-btn"
                :class="{ active: settingsStore.themePreset === preset.value }"
                @click="settingsStore.save({ themePreset: preset.value })"
              >
                <span class="theme-preset-swatch" :style="{ background: preset.swatch }" />
                <span class="theme-preset-info">
                  <span class="theme-preset-name">{{ preset.label }}</span>
                  <span class="theme-preset-desc">{{ preset.desc }}</span>
                </span>
              </button>
            </div>
          </div>

          <!-- 编辑器模式 -->
          <div class="setting-group">
            <label class="setting-label">编辑器模式</label>
            <div class="theme-mode-selector">
              <button
                v-for="mode in editorModes"
                :key="mode.value"
                class="theme-mode-btn"
                :class="{ active: settingsStore.editorMode === mode.value }"
                @click="settingsStore.save({ editorMode: mode.value })"
              >
                <Icon :icon="mode.icon" width="18" height="18" />
                <span>{{ mode.label }}</span>
              </button>
            </div>
            <p class="setting-desc">实时预览：边写边渲染标题、加粗、图片、公式与图表，光标移入即可编辑原始语法；源码模式：经典 Markdown 纯文本编辑。</p>
          </div>

          <!-- 字体大小 -->
          <div class="setting-group">
            <label class="setting-label">字体大小：{{ settingsStore.fontSize }}px</label>
            <input
              type="range"
              :value="settingsStore.fontSize"
              min="12"
              max="24"
              step="1"
              class="range-input"
              @input="handleFontSize($event)"
            />
          </div>

          <h3 id="settings-data" class="settings-section-title">存储与数据</h3>

          <!-- 存储 -->
          <div id="settings-vault" class="setting-group">
            <label class="setting-label">存储</label>
            <div class="storage-info">
              <p class="storage-text">笔记保存位置：</p>
              <code class="storage-path">{{ vaultPath || '加载中...' }}</code>
              <div class="storage-actions">
                <button class="btn btn-primary btn-sm" @click="handleChangeVault">更改位置</button>
                <button v-if="settingsStore.vaultPath" class="btn btn-secondary btn-sm" @click="handleResetVault">恢复默认</button>
              </div>
            </div>
          </div>

          <!-- 素材库 API 密钥 -->
          <div id="settings-materials" class="setting-group">
            <div class="setting-label-row">
              <label class="setting-label">素材库 API 密钥</label>
              <button class="storage-btn storage-btn-sm" @click="apiKeysEditable = !apiKeysEditable">
                {{ apiKeysEditable ? '完成' : '编辑' }}
              </button>
            </div>
            <p class="setting-desc">配置后可搜索 Unsplash、Pexels、Pixabay 的免费图片和视频素材。密钥存储在本地，不会上传。</p>
            <div class="apikey-list">
              <div class="apikey-row">
                <span class="apikey-label">Unsplash</span>
                <input
                  v-model="unsplashKey"
                  class="input apikey-input"
                  placeholder="Access Key"
                  :disabled="!apiKeysEditable"
                />
                <a class="apikey-hint" @click="openExternal('https://unsplash.com/developers')">
                  <Icon icon="lucide:help-circle" width="14" height="14" />
                  <span>获取</span>
                </a>
              </div>
              <div class="apikey-row">
                <span class="apikey-label">Pexels</span>
                <input
                  v-model="pexelsKey"
                  class="input apikey-input"
                  placeholder="API Key"
                  :disabled="!apiKeysEditable"
                />
                <a class="apikey-hint" @click="openExternal('https://www.pexels.com/api/')">
                  <Icon icon="lucide:help-circle" width="14" height="14" />
                  <span>获取</span>
                </a>
              </div>
              <div class="apikey-row">
                <span class="apikey-label">Pixabay</span>
                <input
                  v-model="pixabayKey"
                  class="input apikey-input"
                  placeholder="API Key"
                  :disabled="!apiKeysEditable"
                />
                <a class="apikey-hint" @click="openExternal('https://pixabay.com/api/docs/')">
                  <Icon icon="lucide:help-circle" width="14" height="14" />
                  <span>获取</span>
                </a>
              </div>
            </div>
          </div>

          <!-- 浏览器数据 -->
          <div id="settings-browser" class="setting-group">
            <div class="setting-label-row">
              <label class="setting-label">浏览器数据</label>
            </div>
            <p class="setting-desc">外部网页会在应用内以标签页打开（与笔记标签并列）。此处可清除该浏览器的 cookies、localStorage 和缓存数据。</p>
            <div class="storage-actions">
              <button class="text-btn text-btn-danger" @click="handleClearBrowserData">清除浏览器数据</button>
            </div>
          </div>

          <!-- 每日笔记 -->
          <div id="settings-daily" class="setting-group">
            <div class="setting-label-row">
              <label class="setting-label">每日笔记</label>
            </div>
            <div class="storage-info">
              <p class="storage-text">日记存储在 <code>.daily</code> 目录中。</p>
              <div class="storage-actions" style="margin-top: 8px;">
                <button class="text-btn text-btn-danger" @click="handleClearDaily">清空所有每日笔记</button>
              </div>
            </div>
          </div>

          <!-- 历史记录 -->
          <div id="settings-history" class="setting-group">
            <div class="setting-label-row">
              <label class="setting-label">历史记录</label>
              <button class="storage-btn storage-btn-sm" @click="loadHistoryFiles">刷新</button>
            </div>
            <div class="storage-info">
              <p class="storage-text">内容有变化才留存快照，每篇笔记最多保留 10 个版本。</p>
              <div v-if="historyFiles.length === 0" class="asset-empty">暂无历史版本</div>
              <template v-else>
                <div class="asset-stats">共 {{ historyFiles.length }} 篇笔记有历史版本</div>
                <div class="schedule-file-list">
                  <div v-for="f in historyFiles" :key="f.path" class="schedule-file-row">
                    <span class="schedule-file-name">{{ f.path }}</span>
                    <span class="schedule-file-meta">{{ f.versionCount }} 个版本</span>
                    <button class="text-btn" @click="deleteHistoryFile(f.path)">清除</button>
                  </div>
                </div>
                <div class="storage-actions" style="margin-top: 8px;">
                  <button class="text-btn text-btn-danger" @click="handleClearAllHistory">清空所有历史记录</button>
                </div>
              </template>
            </div>
          </div>

          <!-- 附件管理 -->
          <div id="settings-assets" class="setting-group">
            <div class="setting-label-row">
              <label class="setting-label">附件管理</label>
              <div class="setting-label-actions">
                <button class="storage-btn storage-btn-sm" @click="loadAssets">刷新</button>
              </div>
            </div>
            <div class="storage-info">
              <div v-if="assetsLoading" class="asset-loading">加载中...</div>
              <div v-else-if="assets.length === 0" class="asset-empty">暂无附件</div>
              <template v-else>
                <div class="asset-filter-tabs">
                  <button class="asset-filter-tab" :class="{ active: assetFilter === 'all' }" @click="assetFilter = 'all'">全部（{{ assets.length }}）</button>
                  <button class="asset-filter-tab" :class="{ active: assetFilter === 'orphan' }" @click="assetFilter = 'orphan'">未引用（{{ assetOrphanCount }}）</button>
                </div>
                <div class="asset-stats">共 {{ assets.length }} 个附件，占用 {{ formatTotalSize() }}</div>
                <template v-if="assetFilter === 'orphan'">
                  <div class="asset-flat-list">
                    <div
                      v-for="asset in orphanAssets"
                      :key="asset.path"
                      class="asset-list-item"
                      :class="{ selected: assetSelected.has(asset.path) }"
                      @click.exact="toggleAssetSelect(asset.path)"
                    >
                      <img v-if="asset.type === 'image'" class="asset-list-thumb" :src="`nota-vault://${asset.path}`" />
                      <Icon v-else :icon="assetIcon(asset.name)" width="16" height="16" class="asset-list-icon" />
                      <span class="asset-list-name" :title="asset.path">{{ asset.name }}</span>
                      <span class="asset-list-size">{{ formatSize(asset.size) }}</span>
                    </div>
                  </div>
                  <div v-if="orphanAssets.length > 0" class="storage-actions" style="margin-top: 4px;">
                    <button class="text-btn text-btn-danger" @click="handleDeleteAllOrphans">一键删除所有未引用</button>
                  </div>
                </template>
                <template v-else>
                  <div class="asset-list" v-for="[folder, items] in groupedAssets" :key="folder">
                    <div class="asset-folder-header">
                      <Icon icon="lucide:folder" width="14" height="14" />
                      <span>{{ folder }}</span>
                      <span class="asset-folder-count">{{ items.length }}</span>
                    </div>
                    <div class="asset-list-items">
                      <div
                        v-for="asset in items"
                        :key="asset.path"
                        class="asset-list-item"
                        :class="{ orphan: asset.orphan, selected: assetSelected.has(asset.path) }"
                        @click.exact="toggleAssetSelect(asset.path)"
                      >
                        <img v-if="asset.type === 'image'" class="asset-list-thumb" :src="`nota-vault://${asset.path}`" />
                        <Icon v-else :icon="assetIcon(asset.name)" width="16" height="16" class="asset-list-icon" />
                        <span class="asset-list-name" :title="asset.path">{{ asset.name }}</span>
                        <span class="asset-list-size">{{ formatSize(asset.size) }}</span>
                      </div>
                    </div>
                  </div>
                </template>
                <div v-if="assetSelected.size > 0" class="storage-actions asset-bottom-bar">
                  <span class="asset-sel-count">已选 {{ assetSelected.size }} 项</span>
                  <button class="storage-btn storage-btn-danger" @click="handleDeleteSelectedAssets">删除选中</button>
                </div>
              </template>
            </div>
          </div>
        </div>
        </div>
        <div v-else class="guide-layout">
          <nav class="guide-sidenav" aria-label="帮助文档章节">
            <span class="sidenav-label">使用指南</span>
            <button v-for="section in guideSections" :key="section.id" class="sidenav-link" :class="{ active: activeGuideSection === section.id }" @click="scrollGuide(section.id)">{{ section.title }}</button>
          </nav>
          <div class="guide-content">
          <div class="guide-intro">
            <span class="guide-eyebrow">从记录到整理</span>
            <h3>把 Nota 用顺手</h3>
            <p>这里汇总了当前版本中可以使用的编辑、整理和辅助功能。</p>
          </div>
          <div class="guide-index"><Icon icon="lucide:book-open-check" width="16" height="16" /><span>Nota 功能手册</span><span class="guide-index-meta">{{ guideSections.length }} 个章节</span></div>
          <section v-for="(section, index) in guideSections" :id="`guide-${section.id}`" :key="section.id" class="guide-section">
            <div class="guide-section-heading">
              <span class="guide-section-number">{{ String(index + 1).padStart(2, '0') }}</span>
              <div><h4>{{ section.title }}</h4><p>{{ section.summary }}</p></div>
            </div>
            <div class="guide-items">
              <article v-for="item in section.items" :key="item.title" class="guide-item">
                <h5>{{ item.title }}</h5>
                <p>{{ item.description }}</p>
              </article>
            </div>
          </section>
          <p class="guide-footer">快捷键中的 ⌘ 表示 Command 键。部分功能需要联网或配置素材平台的 API 密钥。</p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { Icon } from '@iconify/vue'
import { useSettingsStore } from '@/stores/settings'
import { confirm as confirmDialog } from '@/utils/dialog'
import { showToast } from '@/utils/toast'
import { guideSections } from '@/data/guides'
import type { ThemeMode, ThemePreset } from '@/types'

const emit = defineEmits<{
  close: []
  vaultChanged: []
}>()

const settingsStore = useSettingsStore()
const vaultPath = ref('')
const activePage = ref<'settings' | 'guide'>('settings')
const activeSettingsSection = ref('settings-appearance')
const activeGuideSection = ref(guideSections[0].id)

async function scrollSettings(id: string) {
  activeSettingsSection.value = id
  await nextTick()
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

async function scrollGuide(id: string) {
  activeGuideSection.value = id
  await nextTick()
  document.getElementById(`guide-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

const themeModes: { value: ThemeMode; label: string; icon: string }[] = [
  { value: 'light', label: '浅色', icon: 'lucide:sun' },
  { value: 'dark', label: '深色', icon: 'lucide:moon' },
  { value: 'auto', label: '跟随系统', icon: 'lucide:monitor' }
]

// 编辑器模式：实时预览（所见即所得）与纯源码
const editorModes: { value: 'live' | 'source'; label: string; icon: string }[] = [
  { value: 'live', label: '实时预览', icon: 'lucide:eye' },
  { value: 'source', label: '源码模式', icon: 'lucide:code-xml' }
]

// 主题配色预设（对应 assets/styles/themes/ 下的 CSS 文件）
// swatch 为左下-右上对角拼色：左下浅色模式强调色，右上深色模式强调色
const themePresets: { value: ThemePreset; label: string; desc: string; swatch: string }[] = [
  {
    value: 'pine',
    label: '松林',
    desc: '暖纸底 · 松绿点缀',
    swatch: 'linear-gradient(135deg, #47745d 0%, #47745d 50%, #91b89e 50%, #91b89e 100%)'
  },
  {
    value: 'steel',
    label: '钢蓝',
    desc: '纸白底 · 钢蓝点缀',
    swatch: 'linear-gradient(135deg, #5b7c99 0%, #5b7c99 50%, #8aadc9 50%, #8aadc9 100%)'
  },
  {
    value: 'celadon',
    label: '青瓷',
    desc: '青白瓷底 · 青釉点缀',
    swatch: 'linear-gradient(135deg, #2e7d74 0%, #2e7d74 50%, #7ec7ba 50%, #7ec7ba 100%)'
  },
  {
    value: 'ember',
    label: '落日',
    desc: '奶油暖纸 · 琥珀点缀',
    swatch: 'linear-gradient(135deg, #b45309 0%, #b45309 50%, #e9a866 50%, #e9a866 100%)'
  },
  {
    value: 'iris',
    label: '鸢尾',
    desc: '冷灰紫底 · 紫罗兰点缀',
    swatch: 'linear-gradient(135deg, #6e56cf 0%, #6e56cf 50%, #a99bea 50%, #a99bea 100%)'
  },
  {
    value: 'sakura',
    label: '绯樱',
    desc: '樱白底 · 玫红点缀',
    swatch: 'linear-gradient(135deg, #b74a75 0%, #b74a75 50%, #e59ab5 50%, #e59ab5 100%)'
  },
  {
    value: 'graphite',
    label: '石墨',
    desc: '素灰底 · 墨色点缀',
    swatch: 'linear-gradient(135deg, #2e2e2b 0%, #2e2e2b 50%, #d9d8d4 50%, #d9d8d4 100%)'
  }
]

function handleFontSize(e: Event) {
  const value = Number((e.target as HTMLInputElement).value)
  settingsStore.save({ fontSize: value })
}

function handleApiKeyChange(source: 'unsplash' | 'pexels' | 'pixabay', value: string) {
  const newKeys = { ...settingsStore.materialsApiKeys, [source]: value }
  settingsStore.save({ materialsApiKeys: newKeys })
}

const unsplashKey = computed({
  get: () => settingsStore.materialsApiKeys.unsplash,
  set: (v) => handleApiKeyChange('unsplash', v)
})
const pexelsKey = computed({
  get: () => settingsStore.materialsApiKeys.pexels,
  set: (v) => handleApiKeyChange('pexels', v)
})
const pixabayKey = computed({
  get: () => settingsStore.materialsApiKeys.pixabay,
  set: (v) => handleApiKeyChange('pixabay', v)
})

function openExternal(url: string) {
  window.api.shell.openExternal(url)
}

const apiKeysEditable = ref(false)

onMounted(async () => {
  // 先注册监听再 await:菜单「帮助文档」在 nextTick 后即派发,
  // 若监听晚于首个 await 注册,设置窗口冷启动时会错过事件
  document.addEventListener('settings-show-guide', showGuidePage)
  vaultPath.value = await window.api.fs.getVaultPath()
  loadHistoryFiles()
  loadAssets()
})

function showGuidePage() {
  activePage.value = 'guide'
}

onBeforeUnmount(() => {
  document.removeEventListener('settings-show-guide', showGuidePage)
})

async function handleChangeVault() {
  const newPath = await settingsStore.chooseVault()
  if (newPath) {
    vaultPath.value = newPath
    showToast('存储位置已更改', 'success')
    emit('vaultChanged')
  }
}

async function handleResetVault() {
  const confirmed = await confirmDialog('恢复默认位置？将使用 iCloud 云盘中的 Nota 文件夹。')
  if (!confirmed) return
  const newPath = await settingsStore.resetVault()
  vaultPath.value = newPath
  showToast('已恢复默认存储位置', 'success')
  emit('vaultChanged')
}

async function handleClearDaily() {
  const confirmed = await confirmDialog('确认清空所有每日笔记？此操作不可撤销。')
  if (!confirmed) return
  await window.api.daily.clear()
  showToast('所有每日笔记已清除', 'success')
}

const historyFiles = ref<{ path: string; versionCount: number }[]>([])

async function loadHistoryFiles() {
  historyFiles.value = await window.api.history.listAll()
}

async function deleteHistoryFile(path: string) {
  const confirmed = await confirmDialog(`确认清除 ${path} 的所有历史版本？`)
  if (!confirmed) return
  await window.api.history.clear(path)
  await loadHistoryFiles()
  showToast(`已清除 ${path} 的历史记录`, 'success')
}

async function handleClearAllHistory() {
  const confirmed = await confirmDialog('确认清空所有笔记的历史记录？此操作不可撤销。')
  if (!confirmed) return
  await window.api.history.clearAll()
  historyFiles.value = []
  showToast('所有历史记录已清除', 'success')
}


interface AssetItem { path: string; name: string; size: number; type: string; orphan: boolean }
const assets = ref<AssetItem[]>([])
const assetsLoading = ref(false)
const assetSelected = ref<Set<string>>(new Set())
const assetFilter = ref<'all' | 'orphan'>('all')

const assetOrphanCount = computed(() => assets.value.filter(a => a.orphan).length)

const orphanAssets = computed(() => assets.value.filter(a => a.orphan))

const groupedAssets = computed(() => {
  const groups = new Map<string, AssetItem[]>()
  for (const asset of assets.value) {
    const parts = asset.path.split('/')
    const folder = parts.length > 2 ? parts.slice(1, -1).join('/') : '根目录'
    if (!groups.has(folder)) groups.set(folder, [])
    groups.get(folder)!.push(asset)
  }
  for (const items of groups.values()) {
    items.sort((a, b) => (a.orphan === b.orphan ? 0 : a.orphan ? -1 : 1))
  }
  return groups
})

function assetIcon(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() || ''
  const map: Record<string, string> = {
    pdf: 'lucide:file-text', epub: 'lucide:book-open',
    doc: 'lucide:file-text', docx: 'lucide:file-text',
    xls: 'lucide:file-spreadsheet', xlsx: 'lucide:file-spreadsheet',
    zip: 'lucide:archive', rar: 'lucide:archive', '7z': 'lucide:archive',
    mp3: 'lucide:music', mp4: 'lucide:video',
  }
  return map[ext] || 'lucide:file'
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}

function formatTotalSize(): string {
  return formatSize(assets.value.reduce((s, a) => s + a.size, 0))
}

function toggleAssetSelect(path: string) {
  if (assetSelected.value.has(path)) assetSelected.value.delete(path)
  else assetSelected.value.add(path)
}

async function loadAssets() {
  assetsLoading.value = true
  try {
    const list = await window.api.fs.listAssets()
    const tree = await window.api.fs.readTree()
    const referenced = new Set<string>()
    const notes: string[] = []
    function collect(nodes: { type: string; path: string; children?: any[] }[]) {
      for (const n of nodes) {
        if (n.type === 'file') notes.push(n.path)
        if (n.children) collect(n.children)
      }
    }
    collect(tree)
    for (const p of notes) {
      const data = await window.api.fs.readNote(p)
      if (!data) continue
      const noteDir = p.includes('/') ? p.substring(0, p.lastIndexOf('/')) : ''
      const depth = noteDir ? noteDir.split('/').length : 0
      const prefix = depth ? '../'.repeat(depth) : ''
      for (const m of data.body.matchAll(/(?:\.\.\/)*assets\/[^\s"')\]]+/g)) {
        let ref = m[0]
        if (prefix && ref.startsWith(prefix)) ref = ref.slice(prefix.length)
        referenced.add(ref)
      }
    }
    assets.value = list.map(a => ({
      ...a,
      orphan: !referenced.has(a.path)
    }))
    assetSelected.value.clear()
  } finally {
    assetsLoading.value = false
  }
}

async function handleDeleteSelectedAssets() {
  const paths = Array.from(assetSelected.value)
  const referenced = paths.filter(p => !assets.value.find(a => a.path === p)?.orphan)
  if (referenced.length > 0) {
    showToast(`${referenced.length} 个附件正在被引用，无法删除`, 'error')
    return
  }
  if (!await confirmDialog(`确认删除 ${paths.length} 个未引用的附件？此操作不可撤销。`)) return
  for (const p of paths) await window.api.fs.deleteAsset(p)
  showToast(`已删除 ${paths.length} 个附件`, 'success')
  await loadAssets()
}

async function handleDeleteAllOrphans() {
  const orphans = orphanAssets.value
  if (orphans.length === 0) return
  if (!await confirmDialog(`确认一键删除全部 ${orphans.length} 个未引用附件？此操作不可撤销。`)) return
  for (const a of orphans) await window.api.fs.deleteAsset(a.path)
  showToast(`已删除 ${orphans.length} 个未引用附件`, 'success')
  await loadAssets()
}

async function handleClearBrowserData() {
  const confirmed = await confirmDialog('确认清除应用内浏览器数据？所有浏览器窗口的登录状态和缓存都会被清除。')
  if (!confirmed) return
  await window.api.shell.clearBrowserData()
  showToast('浏览器数据已清除', 'success')
}
</script>

<style scoped>
.modal-panel--settings {
  width: min(920px, calc(100vw - 48px));
  height: min(820px, 86vh);
  min-height: 560px;
  display: flex;
  flex-direction: column;
  border-radius: 22px;
  overflow: hidden;
  background: var(--bg-surface);
  box-shadow: var(--shadow-xl);
}
.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 22px 28px 15px;
  border-bottom: 1px solid var(--border-color);
}

.settings-heading { display: flex; flex-direction: column; gap: 3px; }
.settings-kicker, .guide-eyebrow { color: var(--accent); font-family: var(--font-code); font-size: 10px; letter-spacing: .12em; }
.modal-header h2 {
  font-size: 22px;
  font-weight: 600;
  letter-spacing: -.03em;
}

.modal-close {
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-sm);
  color: var(--text-secondary);
}

.modal-close:hover {
  background: var(--bg-hover);
}

.modal-body {
  flex: 1;
  overflow: hidden;
  min-height: 0;
}

.settings-nav { display:flex; gap:6px; padding: 0 28px; border-bottom: 1px solid var(--border-color); }
.settings-nav button { display:flex; align-items:center; gap:8px; padding:12px 12px 11px; color:var(--text-tertiary); border-bottom:2px solid transparent; font-size:13px; transition: color .15s, border-color .15s; }
.settings-nav button:hover, .settings-nav button.active { color:var(--accent); }
.settings-nav button.active { border-bottom-color:var(--accent); font-weight:600; }

.settings-layout, .guide-layout { display:grid; grid-template-columns:190px minmax(0,1fr); height:100%; min-height:0; }
.settings-sidenav, .guide-sidenav { display:flex; flex-direction:column; align-items:stretch; gap:3px; padding:25px 13px; background:var(--bg-secondary); border-right:1px solid var(--border-color); }
.sidenav-label { padding:0 10px 8px; color:var(--text-tertiary); font:600 10px var(--font-code); letter-spacing:.08em; text-transform:uppercase; }
.sidenav-label-spaced { margin-top:20px; }
.sidenav-link { display:flex; align-items:center; gap:9px; width:100%; padding:9px 10px; border-radius:8px; text-align:left; text-decoration:none; color:var(--text-secondary); font-size:12px; transition:background .15s,color .15s; }
.sidenav-link:hover { color:var(--text-primary); background:var(--bg-hover); }
.sidenav-link.active { color:var(--accent); background:var(--accent-light); font-weight:600; }
.settings-content {
  padding: 27px 34px 38px;
  overflow-y:auto;
  scrollbar-gutter:stable;
  min-width:0;
  display: flex;
  flex-direction: column;
  gap: 22px;
}

.guide-content { padding: 30px 38px 36px; overflow-y:auto; scrollbar-gutter:stable; min-width:0; }
.guide-intro { padding: 0 0 22px; }
.guide-intro h3 { margin-top: 7px; font-size: 26px; letter-spacing: -.04em; }
.guide-intro p { margin-top: 8px; color: var(--text-secondary); font-size: 12px; }
.guide-index { display:flex; align-items:center; gap:8px; padding:12px 0; color:var(--accent); border-top:1px solid var(--border-color); border-bottom:1px solid var(--border-color); font-size:11px; }
.guide-index-meta { margin-left:auto; color:var(--text-tertiary); font-size:10px; }
.guide-section { padding:22px 0; border-bottom:1px solid var(--border-color); scroll-margin-top:12px; }
.guide-section-heading { display:flex; align-items:flex-start; gap:13px; margin-bottom:10px; }
.guide-section-number { color:var(--accent); font: 12px var(--font-code); padding-top:3px; }
.guide-section-heading h4 { font-size:16px; font-weight:600; }
.guide-section-heading p { margin-top:4px; color:var(--text-tertiary); font-size:12px; }
.guide-items { display:flex; flex-direction:column; padding-left:32px; }
.guide-item { display:grid; grid-template-columns:135px minmax(0,1fr); gap:15px; padding:11px 0; border-bottom:1px solid var(--border-color-subtle); }
.guide-item:last-child { border-bottom:0; }
.guide-item h5 { font-size:11px; font-weight:600; }
.guide-item p { color:var(--text-secondary); font-size:11px; line-height:1.75; }
.guide-footer { padding:18px 0 0; color:var(--text-tertiary); font-size:10px; }
.settings-section-title, .setting-group, .guide-section { scroll-margin-top:18px; }

.settings-section-title {
  font-size: var(--fs-14);
  font-weight: 600;
  color: var(--text-primary);
  padding-bottom: 8px;
  border-bottom: 1px solid var(--border-color);
  margin-top: 4px;
  letter-spacing: -.01em;
}

.settings-section-title:first-child {
  margin-top: 0;
}

.setting-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.setting-label {
  font-size: var(--fs-14);
  font-weight: 500;
  color: var(--text-secondary);
}

.setting-desc {
  font-size: var(--fs-12);
  color: var(--text-tertiary);
  margin: 4px 0 10px;
}

.setting-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.setting-label-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.storage-btn-sm {
  font-size: var(--fs-12);
  padding: 3px 10px;
}

.range-input {
  width: 100%;
  accent-color: var(--accent);
}

/* 主题模式选择器 */
.theme-mode-selector {
  display: flex;
  gap: 8px;
}

.theme-mode-btn {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 10px 16px;
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  font-size: var(--fs-14);
  color: var(--text-secondary);
  background: var(--bg-secondary);
  transition: all 0.15s;
}

.theme-mode-btn:hover {
  border-color: var(--accent);
  color: var(--text-primary);
}

.theme-mode-btn.active {
  background: var(--accent-light);
  border-color: var(--accent);
  color: var(--accent);
}

/* 主题配色选择器 */
.theme-preset-selector {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 8px;
}

.theme-preset-btn {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  background: var(--bg-secondary);
  text-align: left;
  transition: all 0.15s;
}

.theme-preset-btn:hover {
  border-color: var(--accent);
}

.theme-preset-btn.active {
  border-color: var(--accent);
  background: var(--accent-light);
}

.theme-preset-swatch {
  width: 26px;
  height: 26px;
  border-radius: var(--radius-full);
  flex-shrink: 0;
  border: 1px solid var(--border-color-subtle);
}

.theme-preset-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.theme-preset-name {
  font-size: var(--fs-14);
  font-weight: 600;
  color: var(--text-primary);
}

.theme-preset-btn.active .theme-preset-name {
  color: var(--accent);
}

.theme-preset-desc {
  font-size: var(--fs-11);
  color: var(--text-tertiary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.storage-info {
  padding: 12px;
  background: var(--bg-secondary);
  border-radius: var(--radius-md);
  border: 1px solid var(--border-color-subtle);
}

.storage-text {
  font-size: var(--fs-12);
  color: var(--text-secondary);
  margin-bottom: 6px;
}

.storage-path {
  font-family: var(--font-body);
  font-size: var(--fs-12);
  color: var(--text-tertiary);
  word-break: break-all;
}

.storage-actions {
  display: flex;
  gap: 8px;
  margin-top: 10px;
}

.storage-btn {
  padding: 5px 12px;
  font-size: var(--fs-12);
  font-weight: 500;
  border-radius: var(--radius-sm);
  background: var(--accent);
  color: var(--text-white);
  transition: background 0.15s;
}

.storage-btn:hover {
  background: var(--accent-hover);
}

.storage-btn-secondary {
  background: var(--bg-tertiary);
  color: var(--text-secondary);
}

.storage-btn-secondary:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.storage-btn-danger {
  background: none;
  color: var(--danger);
  border: 1px solid var(--danger);
}

.storage-btn-danger:hover {
  background: var(--danger);
  color: var(--text-white);
}

.asset-filter-tabs {
  display: flex;
  gap: 4px;
  margin-bottom: 8px;
}

.asset-filter-tab {
  font-size: var(--fs-12);
  padding: 4px 12px;
  border-radius: var(--radius-sm);
  color: var(--text-tertiary);
  transition: all 0.1s;
}

.asset-filter-tab:hover {
  color: var(--text-primary);
  background: var(--bg-hover);
}

.asset-filter-tab.active {
  color: var(--accent);
  background: var(--accent-light);
  font-weight: 500;
}

.asset-flat-list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  max-height: 260px;
  overflow-y: auto;
  margin-bottom: 8px;
}

.asset-loading,
.asset-empty {
  padding: 16px;
  text-align: center;
  font-size: var(--fs-12);
  color: var(--text-tertiary);
}

.schedule-file-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 200px;
  overflow-y: auto;
  margin-top: 8px;
}

.schedule-file-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: var(--radius-sm);
  font-size: var(--fs-12);
}

.schedule-file-row:hover {
  background: var(--bg-hover);
}

.schedule-file-name {
  font-weight: 500;
  color: var(--text-primary);
}

.schedule-file-meta {
  color: var(--text-tertiary);
  font-size: var(--fs-12);
  flex: 1;
}

.text-btn {
  font-size: var(--fs-12);
  color: var(--text-tertiary);
  padding: 2px 8px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  flex-shrink: 0;
}

.text-btn:hover {
  background: var(--bg-hover);
  color: var(--accent);
}

.text-btn-danger {
  color: var(--danger);
}

.text-btn-danger:hover {
  background: var(--danger-light);
  color: var(--danger);
}

.asset-stats {
  font-size: var(--fs-12);
  color: var(--text-tertiary);
  margin-bottom: 8px;
}

.asset-list {
  margin-top: 8px;
}

.asset-folder-header {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: var(--fs-12);
  font-weight: 500;
  color: var(--text-secondary);
  padding: 4px 0;
  border-bottom: 1px solid var(--border-color);
  margin-bottom: 2px;
}

.asset-folder-count {
  font-size: var(--fs-10);
  font-weight: 400;
  color: var(--text-tertiary);
  margin-left: 2px;
}

.asset-list-items {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 6px;
  max-height: 200px;
  overflow-y: auto;
}

.asset-list-item {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  cursor: pointer;
  font-size: var(--fs-12);
  color: var(--text-primary);
  transition: background 0.1s;
  max-width: 50%;
}

.asset-list-item:hover {
  background: var(--bg-hover);
}

.asset-list-item.selected {
  background: var(--accent-light);
  border-color: var(--accent);
}

.asset-list-item.orphan {
  opacity: 0.5;
}

.asset-list-item.orphan.selected {
  opacity: 1;
}

.asset-list-thumb {
  width: 16px;
  height: 16px;
  border-radius: var(--radius-xs);
  object-fit: cover;
  flex-shrink: 0;
}

.asset-list-icon {
  flex-shrink: 0;
  color: var(--text-tertiary);
}

.asset-list-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.asset-list-size {
  font-size: var(--fs-10);
  color: var(--text-tertiary);
  flex-shrink: 0;
}

.asset-bottom-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 8px;
}

.asset-sel-count {
  font-size: var(--fs-12);
  color: var(--text-tertiary);
}

.apikey-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.apikey-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.apikey-label {
  width: 72px;
  flex-shrink: 0;
  font-size: var(--fs-14);
  color: var(--text-secondary);
}

.apikey-input {
  flex: 1;
  padding: 5px 10px;
  font-size: var(--fs-14);
  font-family: var(--font-body);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-sm);
  background: var(--bg-secondary);
  color: var(--text-primary);
  outline: none;
  transition: border-color 0.15s;
}

.apikey-input:focus {
  border-color: var(--accent);
}

.apikey-input::placeholder {
  color: var(--text-tertiary);
}

.apikey-hint {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: var(--fs-12);
  color: var(--text-tertiary);
  cursor: pointer;
  flex-shrink: 0;
  padding: 2px 6px;
  border-radius: var(--radius-sm);
  transition: all 0.15s;
  text-decoration: none;
}

.apikey-hint:hover {
  color: var(--accent);
  background: var(--accent-light);
}

@media (max-width: 700px) {
  .modal-panel--settings { width: calc(100vw - 24px); height: 90vh; min-height: 0; }
  .modal-header { padding:18px 20px 13px; }
  .settings-nav { padding:0 20px; }
  .settings-layout, .guide-layout { grid-template-columns:142px minmax(0,1fr); }
  .settings-sidenav, .guide-sidenav { padding:20px 8px; }
  .settings-content, .guide-content { padding:22px 18px 28px; }
  .guide-item { grid-template-columns:1fr; gap:5px; }
}
</style>
