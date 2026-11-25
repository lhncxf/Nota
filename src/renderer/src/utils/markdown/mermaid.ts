// Mermaid 共享初始化与渲染（带主题级缓存）
// 阅读预览与编辑器实时预览 widget 共用，避免重复动态加载与重复渲染
let mermaidModule: any = null
let initializedTheme: string | null = null
const svgCache = new Map<string, string>()
const MAX_CACHE = 60
let renderSeq = 0

const inflight = new Map<string, Promise<string>>()

async function ensureMermaid(theme: 'light' | 'dark') {
  if (!mermaidModule) {
    mermaidModule = await import('mermaid')
  }
  if (initializedTheme !== theme) {
    mermaidModule.default.initialize({
      startOnLoad: false,
      theme: theme === 'dark' ? 'dark' : 'default',
      securityLevel: 'sandbox'
    })
    initializedTheme = theme
    // 主题切换后旧主题的 SVG 缓存全部失效
    svgCache.clear()
  }
  return mermaidModule.default
}

function cachePut(key: string, svg: string) {
  if (svgCache.size >= MAX_CACHE) {
    const first = svgCache.keys().next().value
    if (first !== undefined) svgCache.delete(first)
  }
  svgCache.set(key, svg)
}

/**
 * 将 mermaid 源码渲染为 SVG 并写入 container。
 * 相同 (theme, src) 只渲染一次；失败时回退为等宽文本展示源码。
 * 返回 false 表示渲染失败。
 */
export async function renderMermaidInto(container: HTMLElement, src: string, theme: 'light' | 'dark'): Promise<boolean> {
  const key = `${theme}::${src}`
  const cached = svgCache.get(key)
  if (cached) {
    container.innerHTML = cached
    return true
  }
  let pending = inflight.get(key)
  if (!pending) {
    pending = (async () => {
      const mermaid = await ensureMermaid(theme)
      const id = `mermaid-w-${++renderSeq}`
      const { svg } = await mermaid.render(id, src)
      cachePut(key, svg)
      return svg
    })()
    inflight.set(key, pending)
    pending.catch(() => {}).finally(() => inflight.delete(key))
  }
  try {
    const svg = await pending
    if (!container.isConnected) return true
    container.innerHTML = svg
    return true
  } catch {
    if (container.isConnected) {
      const pre = document.createElement('pre')
      pre.className = 'cm-mermaid-fallback'
      pre.textContent = src
      container.replaceChildren(pre)
    }
    return false
  }
}
