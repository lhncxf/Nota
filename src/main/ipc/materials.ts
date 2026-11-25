import { ipcMain, WebContents } from 'electron'
import { net } from 'electron'
import { mkdirSync, writeFileSync, existsSync } from 'fs'
import { join } from 'path'
import { getVaultPath, readSettings } from './settings'

export interface MaterialItem {
  id: string
  source: 'unsplash' | 'pexels' | 'pixabay'
  type: 'photo' | 'video'
  thumbnail: string
  preview: string
  full: string
  downloadUrl: string
  pageUrl: string
  description: string
  author: string
  width: number
  height: number
}

export interface MaterialSearchResult {
  items: MaterialItem[]
  total: number
  page: number
  perPage: number
  missingApiKey?: boolean
}

function prefetchUrl(url: string) {
  try {
    const req = net.request(url)
    req.setHeader('Range', 'bytes=0-0')
    req.on('response', () => {})
    req.on('error', () => {})
    req.end()
  } catch {}
}

function prefetchDownloadUrls(items: MaterialItem[]) {
  for (const item of items) {
    if (item.source === 'unsplash' && item.downloadUrl) {
      prefetchUrl(item.downloadUrl)
    }
  }
}

async function fetchJSON(url: string, headers?: Record<string, string>): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const request = net.request(url)
    if (headers) {
      for (const [key, value] of Object.entries(headers)) {
        request.setHeader(key, value)
      }
    }
    request.on('response', (response) => {
      const chunks: Buffer[] = []
      response.on('data', (chunk: Buffer) => {
        chunks.push(chunk)
      })
      response.on('end', () => {
        const body = Buffer.concat(chunks).toString()
        if (response.statusCode !== 200) {
          console.error(`[fetchJSON] ${url} => HTTP ${response.statusCode}: ${body.slice(0, 500)}`)
          reject(new Error(`HTTP ${response.statusCode}`))
          return
        }
        try {
          resolve(JSON.parse(body))
        } catch (e) {
          reject(e)
        }
      })
    })
    request.on('error', reject)
    request.end()
  })
}

async function downloadBuffer(url: string, webContents?: WebContents, headers?: Record<string, string>): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const request = net.request(url)
    if (headers) {
      for (const [key, value] of Object.entries(headers)) {
        request.setHeader(key, value)
      }
    }
    const chunks: Buffer[] = []
    let totalSize = 0
    let receivedSize = 0
    request.on('response', (response) => {
      if (response.statusCode !== 200) {
        reject(new Error(`HTTP ${response.statusCode}`))
        return
      }
      totalSize = parseInt(response.headers['content-length'] as string || '0', 10) || 0
      response.on('data', (chunk: Buffer) => {
        chunks.push(chunk)
        receivedSize += chunk.length
        if (webContents && totalSize > 0) {
          webContents.send('material:download-progress', receivedSize / totalSize)
        }
      })
      response.on('end', () => {
        if (webContents) webContents.send('material:download-progress', 1)
        resolve(Buffer.concat(chunks))
      })
    })
    request.on('error', reject)
    request.end()
  })
}

function extFromUrl(url: string, fallback: string): string {
  try {
    const pathname = new URL(url).pathname
    const match = pathname.match(/\.(jpg|jpeg|png|gif|webp|mp4|mov|avi|webm)/i)
    return match ? `.${match[1].toLowerCase()}` : fallback
  } catch {
    return fallback
  }
}

async function searchUnsplash(query: string, page: number, perPage: number, accessKey: string): Promise<MaterialSearchResult> {
  const url = `https://api.unsplash.com/search/photos?query=${encodeURIComponent(query)}&page=${page}&per_page=${perPage}&content_filter=high&lang=zh-Hans`
  const data = (await fetchJSON(url, {
    'Authorization': `Client-ID ${accessKey}`,
    'Accept-Version': 'v1'
  })) as any

  const items: MaterialItem[] = (data.results || []).map((photo: any) => ({
    id: `unsplash-${photo.id}`,
    source: 'unsplash' as const,
    type: 'photo' as const,
    thumbnail: photo.urls.thumb,
    preview: photo.urls.small,
    full: photo.urls.raw || photo.urls.full || photo.urls.regular,
    downloadUrl: photo.urls.raw ? `${photo.urls.raw}&q=100&fm=jpg` : photo.urls.full,
    pageUrl: photo.links?.html || '',
    description: photo.description || photo.alt_description || '',
    author: photo.user?.name || '',
    width: photo.width,
    height: photo.height
  }))

  return { items, total: data.total || 0, page, perPage }
}

async function searchPexelsPhotos(query: string, page: number, perPage: number, apiKey: string): Promise<MaterialSearchResult> {
  const url = `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&page=${page}&per_page=${perPage}&locale=zh-CN`
  const data = (await fetchJSON(url, {
    'Authorization': apiKey
  })) as any

  const items: MaterialItem[] = (data.photos || []).map((photo: any) => ({
    id: `pexels-${photo.id}`,
    source: 'pexels' as const,
    type: 'photo' as const,
    thumbnail: photo.src.tiny,
    preview: photo.src.medium,
    full: photo.src.original || photo.src.large2x || photo.src.large,
    downloadUrl: photo.src.original || photo.src.large2x || photo.src.large,
    pageUrl: photo.url || '',
    description: photo.alt || '',
    author: photo.photographer || '',
    width: photo.width,
    height: photo.height
  }))

  return { items, total: data.total_results || 0, page, perPage }
}

async function searchPexelsVideos(query: string, page: number, perPage: number, apiKey: string): Promise<MaterialSearchResult> {
  const url = `https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&page=${page}&per_page=${perPage}&locale=zh-CN`
  const data = (await fetchJSON(url, {
    'Authorization': apiKey
  })) as any

  const rawVideos: any[] = data.videos || []
  const items: MaterialItem[] = rawVideos.map((video: any) => {
    const best = [...(video.video_files || [])].sort((a: any, b: any) => (b.width || 0) - (a.width || 0))[0]
    const author = video.user?.name || ''
    return {
      id: `pexels-v-${video.id}`,
      source: 'pexels' as const,
      type: 'video' as const,
      thumbnail: video.image,
      preview: video.image,
      full: best?.link || '',
      downloadUrl: best?.link || '',
      pageUrl: video.url || '',
      description: author,
      author,
      width: video.width || 0,
      height: video.height || 0
    }
  })

  return { items, total: data.total_results || 0, page, perPage }
}

async function searchPixabayPhotos(query: string, page: number, perPage: number, apiKey: string): Promise<MaterialSearchResult> {
  const url = `https://pixabay.com/api/?key=${apiKey}&q=${encodeURIComponent(query)}&page=${page}&per_page=${perPage}&lang=zh&image_type=photo&safesearch=true`
  const data = (await fetchJSON(url)) as any

  const items: MaterialItem[] = (data.hits || []).map((photo: any) => ({
    id: `pixabay-${photo.id}`,
    source: 'pixabay' as const,
    type: 'photo' as const,
    thumbnail: photo.previewURL,
    preview: photo.webformatURL,
    full: photo.largeImageURL,
    downloadUrl: photo.fullHDURL || photo.largeImageURL,
    pageUrl: photo.pageURL || '',
    description: photo.tags || '',
    author: photo.user || '',
    width: photo.imageWidth,
    height: photo.imageHeight
  }))

  return { items, total: data.totalHits || 0, page, perPage }
}

async function searchPixabayVideos(query: string, page: number, perPage: number, apiKey: string): Promise<MaterialSearchResult> {
  const url = `https://pixabay.com/api/videos/?key=${apiKey}&q=${encodeURIComponent(query)}&page=${page}&per_page=${perPage}&lang=zh&safesearch=true`
  const data = (await fetchJSON(url)) as any

  const items: MaterialItem[] = (data.hits || []).map((video: any) => {
    const videos = video.videos || {}
    const best = videos.large || videos.medium || videos.small || videos.tiny
    return {
      id: `pixabay-v-${video.id}`,
      source: 'pixabay' as const,
      type: 'video' as const,
      thumbnail: '',
      preview: '',
      full: best?.url || '',
      downloadUrl: best?.url || '',
      pageUrl: video.pageURL || '',
      description: video.tags || video.name || '',
      author: video.user || '',
      width: best?.width || 0,
      height: best?.height || 0
    }
  })

  return { items, total: data.totalHits || 0, page, perPage }
}

export function registerMaterialsIPC(): void {
  ipcMain.handle('material:search', async (_, source: 'unsplash' | 'pexels' | 'pixabay', mediaType: 'photo' | 'video', query: string, page: number, perPage: number) => {
    try {
      const settings = await readSettings()
      const keys = settings.materialsApiKeys
      let result: MaterialSearchResult
      if (source === 'unsplash') {
        if (!keys.unsplash) return { items: [], total: 0, page, perPage, missingApiKey: true }
        result = await searchUnsplash(query, page, perPage, keys.unsplash)
      } else if (source === 'pexels') {
        if (!keys.pexels) return { items: [], total: 0, page, perPage, missingApiKey: true }
        result = mediaType === 'video' ? await searchPexelsVideos(query, page, perPage, keys.pexels) : await searchPexelsPhotos(query, page, perPage, keys.pexels)
      } else {
        if (!keys.pixabay) return { items: [], total: 0, page, perPage, missingApiKey: true }
        result = mediaType === 'video' ? await searchPixabayVideos(query, page, perPage, keys.pixabay) : await searchPixabayPhotos(query, page, perPage, keys.pixabay)
      }
      if (page === 1) prefetchDownloadUrls(result.items)
      return result
    } catch (e: any) {
      console.error(`[material:search] ${source} error:`, e.message)
      return { items: [], total: 0, page, perPage }
    }
  })

  ipcMain.handle('material:download', async (event, source: 'unsplash' | 'pexels' | 'pixabay', type: 'photo' | 'video', downloadUrl: string, id: string) => {
    try {
      const vaultPath = getVaultPath()
      const dir = join(vaultPath, 'assets', source)
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true })
      }

      const ext = type === 'video' ? extFromUrl(downloadUrl, '.mp4') : extFromUrl(downloadUrl, '.jpg')
      const filename = `${source}_${id}${ext}`
      const filePath = join(dir, filename)

      if (existsSync(filePath)) {
        return `assets/${source}/${filename}`
      }

      const settings = await readSettings()
      const keys = settings.materialsApiKeys
      const headers: Record<string, string> = {}
      if (source === 'pexels') {
        headers['Authorization'] = keys.pexels
      } else if (source === 'unsplash') {
        headers['Authorization'] = `Client-ID ${keys.unsplash}`
      }

      const buffer = await downloadBuffer(downloadUrl, event.sender, headers)
      writeFileSync(filePath, buffer)

      return `assets/${source}/${filename}`
    } catch (e: any) {
      console.error('[material:download] error:', e.message)
      return null
    }
  })
}
