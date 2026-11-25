import { ipcMain } from 'electron'
import { readFile, writeFile, unlink } from 'fs/promises'
import { existsSync } from 'fs'
import { join } from 'path'
import { scryptSync, randomBytes, timingSafeEqual } from 'crypto'
import { getDataDir } from './settings'

async function getLockFilePath(): Promise<string> {
  return join(getDataDir(), 'note-locks.json')
}

async function getPasswordFilePath(): Promise<string> {
  return join(getDataDir(), 'lock-password.json')
}

async function readLocks(): Promise<string[]> {
  const lockFile = await getLockFilePath()
  if (!existsSync(lockFile)) return []
  try {
    const data = JSON.parse(await readFile(lockFile, 'utf-8'))
    return Array.isArray(data) ? data : []
  } catch {
    return []
  }
}

async function writeLocks(locks: string[]): Promise<void> {
  await writeFile(await getLockFilePath(), JSON.stringify(locks, null, 2), 'utf-8')
}

function hashPassword(password: string, salt: string): string {
  const key = scryptSync(password, salt, 64)
  return key.toString('hex')
}

async function readPassword(): Promise<{ hash: string; salt: string } | null> {
  const file = await getPasswordFilePath()
  if (!existsSync(file)) return null
  try {
    return JSON.parse(await readFile(file, 'utf-8'))
  } catch {
    return null
  }
}

async function writePassword(hash: string, salt: string): Promise<void> {
  const file = await getPasswordFilePath()
  await writeFile(file, JSON.stringify({ hash, salt }, null, 2), 'utf-8')
}

async function verifyPassword(password: string): Promise<boolean> {
  const stored = await readPassword()
  if (!stored) return false
  const inputHash = hashPassword(password, stored.salt)
  try {
    return timingSafeEqual(Buffer.from(inputHash), Buffer.from(stored.hash))
  } catch {
    return false
  }
}

export function registerLockIPC(): void {
  ipcMain.handle('lock:get-all', async () => {
    return readLocks()
  })

  ipcMain.handle('lock:has-password', async () => {
    return (await readPassword()) !== null
  })

  ipcMain.handle('lock:set-password', async (_, password: string) => {
    const salt = randomBytes(32).toString('hex')
    const hash = hashPassword(password, salt)
    await writePassword(hash, salt)
    return true
  })

  ipcMain.handle('lock:verify-password', async (_, password: string) => {
    return verifyPassword(password)
  })

  ipcMain.handle('lock:lock', async (_, relativePath: string) => {
    const locks = await readLocks()
    if (!locks.includes(relativePath)) {
      locks.push(relativePath)
      await writeLocks(locks)
    }
    return { locks, locked: true }
  })

  ipcMain.handle('lock:unlock', async (_, relativePath: string) => {
    const locks = await readLocks()
    const index = locks.indexOf(relativePath)
    if (index >= 0) {
      locks.splice(index, 1)
      await writeLocks(locks)
    }
    return { locks, locked: false }
  })

  ipcMain.handle('lock:is-locked', async (_, relativePath: string) => {
    const locks = await readLocks()
    if (locks.includes(relativePath)) return true
    const parts = relativePath.split('/')
    for (let i = 1; i < parts.length; i++) {
      if (locks.includes(parts.slice(0, i).join('/'))) return true
    }
    return false
  })

  ipcMain.handle('lock:reset', async () => {
    const lockFile = await getLockFilePath()
    const pwFile = await getPasswordFilePath()
    if (existsSync(lockFile)) await unlink(lockFile)
    if (existsSync(pwFile)) await unlink(pwFile)
    return true
  })

  ipcMain.handle('lock:replace-all', async (_, paths: string[]) => {
    await writeLocks(paths)
    return true
  })
}
