// 媒体路径解析与尺寸参数处理
// 从 Editor.vue 抽取为纯函数；notePath 为当前笔记的 vault 相对路径
export const MEDIA_VIDEO_EXTS = ['mp4', 'mov', 'avi', 'mkv', 'webm']
export const MEDIA_AUDIO_EXTS = ['mp3', 'wav', 'ogg', 'flac', 'aac', 'm4a']
export const MEDIA_IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif']

export function isVideoExt(ext: string): boolean {
  return MEDIA_VIDEO_EXTS.includes(ext)
}

export function isAudioExt(ext: string): boolean {
  return MEDIA_AUDIO_EXTS.includes(ext)
}

export function isImageExt(ext: string): boolean {
  return MEDIA_IMAGE_EXTS.includes(ext)
}

export function getExt(path: string): string {
  return path.split('.').pop()?.toLowerCase() || ''
}

/** 判断一段 URL 是否指向可内联渲染的媒体（视频/音频/图片） */
export function isMediaSrc(src: string): boolean {
  const base = src.split(/[?#]/)[0]
  const ext = getExt(base)
  if (isVideoExt(ext) || isAudioExt(ext) || isImageExt(ext)) return true
  return /^https?:\/\//.test(src)
}

export function getFaviconSrc(url: string): string {
  try {
    const domain = new URL(url).hostname
    return `https://www.google.com/s2/favicons?domain=${domain}&sz=16`
  } catch {
    return ''
  }
}

/** 将笔记内的相对路径解析为 nota-vault:// 协议地址 */
export function resolveRelativeSrc(src: string, notePath: string): string {
  if (src.startsWith('http') || src.startsWith('data:') || src.startsWith('nota-vault://')) return src
  const basePath = src.split(/[?#]/)[0]
  if (basePath.startsWith('assets/')) {
    return 'nota-vault://' + basePath
  }
  const noteDir = notePath.includes('/') ? notePath.substring(0, notePath.lastIndexOf('/')) : ''
  const parts = noteDir.split('/')
  const upMatches = basePath.match(/^(\.\.\/)+/)
  const upCount = upMatches ? upMatches[0].length / 3 : 0
  const cleanSrc = basePath.replace(/^(\.\.\/)+/, '')
  const baseParts = parts.slice(0, parts.length - upCount)
  const vaultRelative = [...baseParts, ...cleanSrc.split('/')].join('/')
  return 'nota-vault://' + vaultRelative
}

export function parseImgQueryParams(src: string): { baseSrc: string; params: Record<string, string> } {
  const qIdx = src.indexOf('?')
  if (qIdx === -1) return { baseSrc: src, params: {} }
  const baseSrc = src.substring(0, qIdx)
  const query = src.substring(qIdx + 1).replace(/&amp;/g, '&')
  const params: Record<string, string> = {}
  for (const pair of query.split('&')) {
    const eqIdx = pair.indexOf('=')
    if (eqIdx > 0) {
      params[pair.substring(0, eqIdx)] = decodeURIComponent(pair.substring(eqIdx + 1))
    }
  }
  return { baseSrc, params }
}

function ensureCssUnit(v: string): string {
  return /^\d+(\.\d+)?$/.test(v) ? v + 'px' : v
}

export function buildImgStyleFromParams(params: Record<string, string>): string {
  const parts: string[] = []
  const hasW = 'w' in params
  const hasH = 'h' in params
  if (hasW) parts.push(`width: ${ensureCssUnit(params.w)}`)
  else if (hasH) parts.push('width: 100%')
  if (hasH) parts.push(`height: ${ensureCssUnit(params.h)}`)
  else if (hasW) parts.push('height: 100%')
  if ('fit' in params && params.fit) parts.push(`object-fit: ${params.fit}`)
  if ('pos' in params && params.pos) parts.push(`object-position: ${params.pos.replace(/-/g, ' ')}`)
  return parts.join('; ')
}

/** 后处理 HTML：将 img/video/audio 的相对 src 解析为协议地址，处理媒体尺寸参数与外链 favicon */
export function resolveMediaSrc(html: string, notePath: string): string {
  html = html.replace(/<(img|video|audio|source)([^>]*\ssrc=["'])([^"']+)(["'][^>]*)>/gi, (full, tag, pre, src, post) => {
    if (tag === 'img') {
      const { baseSrc, params } = parseImgQueryParams(src)
      const resolved = resolveRelativeSrc(baseSrc, notePath)
      const styleAttr = buildImgStyleFromParams(params)
      const ext = getExt(baseSrc)
      if (isVideoExt(ext)) {
        return `<video controls preload="metadata" class="prose-media-video"${pre}${resolved}${post}${styleAttr ? ' style="' + styleAttr + '"' : ''}>`
      }
      if (isAudioExt(ext)) {
        return `<audio controls preload="metadata" class="prose-media-audio"${pre}${resolved}${post}>`
      }
      return `<img${pre}${resolved}${post}${styleAttr ? ' style="' + styleAttr + '"' : ''}>`
    }
    if (src.startsWith('http') || src.startsWith('data:') || src.startsWith('nota-vault://')) return full
    return `<${tag}${pre}${resolveRelativeSrc(src, notePath)}${post}>`
  })
  html = html.replace(/<a\s[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (full, href, text) => {
    try {
      const { baseSrc: rawSrc, params } = parseImgQueryParams(href)
      const ext = getExt(rawSrc)
      const resolved = resolveRelativeSrc(rawSrc, notePath)
      const styleAttr = buildImgStyleFromParams(params)
      if (isVideoExt(ext)) {
        return `<video controls preload="metadata" class="prose-media-video" src="${resolved}"${styleAttr ? ' style="' + styleAttr + '"' : ''}></video>`
      }
      if (isAudioExt(ext)) {
        return `<audio controls preload="metadata" class="prose-media-audio" src="${resolved}"></audio>`
      }
      if (href.startsWith('http://') || href.startsWith('https://')) {
        const favicon = getFaviconSrc(href)
        const iconHtml = favicon ? `<img src="${favicon}" alt="" class="external-link-icon" width="14" height="14" loading="lazy">` : ''
        return `<a href="${href}" class="external-link">${iconHtml}${text}</a>`
      }
    } catch {}
    return full
  })
  return html
}

/** 保存时把 assets/ 前缀改写为基于笔记深度的相对路径 */
export function mdAssetsToRelativePaths(md: string, notePath: string): string {
  const noteDir = notePath.includes('/') ? notePath.substring(0, notePath.lastIndexOf('/')) : ''
  const depth = noteDir ? noteDir.split('/').length : 0
  if (depth === 0) return md
  const prefix = '../'.repeat(depth)
  return md
    .replace(/(\[[^\]]*\]\()assets\//g, `$1${prefix}assets/`)
    .replace(/(!\[[^\]]*\]\()assets\//g, `$1${prefix}assets/`)
}
