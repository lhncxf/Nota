import { join } from 'path'
import { mkdir } from 'fs/promises'
import { existsSync } from 'fs'

export function getICloudPath(): string {
  const homeDir = process.env.HOME || process.env.USERPROFILE || ''
  const iCloudBase = join(homeDir, 'Library', 'Mobile Documents', 'com~apple~CloudDocs')
  return join(iCloudBase, 'Nota')
}

export async function ensureVaultDir(vaultPath: string): Promise<string> {
  if (!existsSync(vaultPath)) {
    await mkdir(vaultPath, { recursive: true })
  }
  const assetsPath = join(vaultPath, 'assets')
  if (!existsSync(assetsPath)) {
    await mkdir(assetsPath, { recursive: true })
  }
  return vaultPath
}
