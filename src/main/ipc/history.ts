import { ipcMain } from 'electron'
import { readdir, readFile, writeFile, mkdir, rm } from 'fs/promises'
import { existsSync } from 'fs'
import { join } from 'path'
import { getVaultPath } from './settings'

const MAX_VERSIONS = 10

function getNoteHistoryDir(relativePath: string): string {
  const vaultPath = getVaultPath()
  return join(vaultPath, 'history', relativePath)
}

async function saveHistorySnapshot(relativePath: string, content: string): Promise<void> {
  const historyDir = getNoteHistoryDir(relativePath)
  if (!existsSync(historyDir)) {
    await mkdir(historyDir, { recursive: true })
  }

  const files = await readdir(historyDir)
  const snapshots = files
    .filter(f => f.endsWith('.md'))
    .map(f => parseInt(f))
    .filter(n => !Number.isNaN(n))
    .sort((a, b) => a - b)

  // 内容去重:与最新一份快照相同则跳过,避免重复保存产生冗余快照
  if (snapshots.length > 0) {
    const latest = snapshots[snapshots.length - 1]
    try {
      const prev = await readFile(join(historyDir, `${latest}.md`), 'utf-8')
      if (prev === content) return
    } catch {
      // 读取失败按内容不同处理,继续写入
    }
  }

  const timestamp = Date.now()
  const snapshotPath = join(historyDir, `${timestamp}.md`)
  await writeFile(snapshotPath, content, 'utf-8')
  snapshots.push(timestamp)

  while (snapshots.length > MAX_VERSIONS) {
    const oldest = snapshots.shift()!
    await rm(join(historyDir, `${oldest}.md`))
  }
}

async function listHistory(relativePath: string): Promise<{ id: string; timestamp: number }[]> {
  const historyDir = getNoteHistoryDir(relativePath)
  if (!existsSync(historyDir)) return []

  const files = await readdir(historyDir)
  return files
    .filter(f => f.endsWith('.md'))
    .map(f => {
      const ts = parseInt(f)
      return { id: ts.toString(), timestamp: ts }
    })
    .sort((a, b) => b.timestamp - a.timestamp)
}

async function readHistorySnapshot(relativePath: string, id: string): Promise<string | null> {
  const snapshotPath = join(getNoteHistoryDir(relativePath), `${id}.md`)
  if (!existsSync(snapshotPath)) return null
  return readFile(snapshotPath, 'utf-8')
}

async function clearHistory(relativePath: string): Promise<void> {
  const historyDir = getNoteHistoryDir(relativePath)
  if (existsSync(historyDir)) {
    await rm(historyDir, { recursive: true, force: true })
  }
}

async function clearAllHistory(): Promise<void> {
  const vaultPath = getVaultPath()
  const historyBase = join(vaultPath, 'history')
  if (existsSync(historyBase)) {
    await rm(historyBase, { recursive: true, force: true })
  }
}

interface HistoryFileSummary {
  path: string
  versionCount: number
}

async function listAllHistory(): Promise<HistoryFileSummary[]> {
  const vaultPath = getVaultPath()
  const historyBase = join(vaultPath, 'history')
  if (!existsSync(historyBase)) return []
  const result: HistoryFileSummary[] = []
  async function scan(dir: string, noteRelPath: string) {
    const entries = await readdir(dir, { withFileTypes: true })
    const mdFiles = entries.filter(e => e.isFile() && e.name.endsWith('.md'))
    if (mdFiles.length > 0) {
      result.push({ path: noteRelPath, versionCount: mdFiles.length })
    }
    for (const entry of entries) {
      if (entry.isDirectory()) {
        const newPrefix = noteRelPath ? `${noteRelPath}/${entry.name}` : entry.name
        await scan(join(dir, entry.name), newPrefix)
      }
    }
  }
  await scan(historyBase, '')
  return result.sort((a, b) => a.path.localeCompare(b.path))
}

export { saveHistorySnapshot }

export function registerHistoryIPC(): void {
  ipcMain.handle('history:list', async (_, relativePath: string) => {
    return listHistory(relativePath)
  })
  ipcMain.handle('history:list-all', async () => {
    return listAllHistory()
  })
  ipcMain.handle('history:read', async (_, relativePath: string, id: string) => {
    return readHistorySnapshot(relativePath, id)
  })
  ipcMain.handle('history:clear', async (_, relativePath: string) => {
    await clearHistory(relativePath)
    return true
  })
  ipcMain.handle('history:clear-all', async () => {
    await clearAllHistory()
    return true
  })
}
