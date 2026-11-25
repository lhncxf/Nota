#!/usr/bin/env node
// 一次性迁移脚本：把 vault 的带点系统目录（.assets/.data/.history/.templates/.trash）
// 改名为不带点的普通目录（assets/data/history/templates/trash），并批量修复笔记里的
// 图片路径引用（.assets/ → assets/）。
//
// 用法：
//   node scripts/migrate-vault.mjs                                 # 预览，默认 iCloud vault
//   node scripts/migrate-vault.mjs --vault "<绝对路径>"             # 指定 vault 预览
//   node scripts/migrate-vault.mjs --vault "<绝对路径>" --apply     # 真正执行
//
// ⚠️ 执行前请自行备份 vault（脚本不自动复制，避免图片等大文件双倍占用磁盘）。

import { readdir, readFile, writeFile, rename } from 'fs/promises'
import { existsSync } from 'fs'
import { join, extname } from 'path'
import { homedir } from 'os'

const RENAMES = [
  ['.assets', 'assets'],
  ['.data', 'data'],
  ['.history', 'history'],
  ['.templates', 'templates'],
  ['.trash', 'trash']
]

// 笔记扫描时跳过这些目录（系统目录 + 隐藏文件），只处理真正的笔记
const SKIP_DIRS = new Set(['assets', 'data', 'history', 'templates', 'trash'])

function defaultVaultPath() {
  return join(homedir(), 'Library', 'Mobile Documents', 'com~apple~CloudDocs', 'Nota')
}

function parseArgs() {
  const args = process.argv.slice(2)
  let vault = null
  let apply = false
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--vault') vault = args[++i]
    else if (args[i] === '--apply') apply = true
  }
  return { vault: vault || defaultVaultPath(), apply }
}

async function walkMd(dir, out = []) {
  let entries
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch {
    return out
  }
  for (const e of entries) {
    if (e.name.startsWith('.') || SKIP_DIRS.has(e.name)) continue
    const full = join(dir, e.name)
    if (e.isDirectory()) {
      await walkMd(full, out)
    } else if (e.isFile() && extname(e.name).toLowerCase() === '.md') {
      out.push(full)
    }
  }
  return out
}

async function main() {
  const { vault, apply } = parseArgs()
  console.log(`vault 路径: ${vault}`)
  console.log(`模式: ${apply ? '执行（--apply）' : '预览（dry-run，加 --apply 才真正执行）'}`)
  if (!existsSync(vault)) {
    console.error(`✗ vault 路径不存在: ${vault}`)
    console.error('  请用 --vault "<绝对路径>" 指定你的笔记库位置')
    process.exit(1)
  }
  if (apply) {
    console.log('⚠️  请确认已备份 vault！3 秒后开始...')
    await new Promise((r) => setTimeout(r, 3000))
  }

  // 1. 重命名系统目录
  console.log('\n[1/2] 重命名系统目录:')
  for (const [oldName, newName] of RENAMES) {
    const oldPath = join(vault, oldName)
    const newPath = join(vault, newName)
    if (!existsSync(oldPath)) {
      console.log(`  - ${oldName}：不存在，跳过`)
      continue
    }
    if (existsSync(newPath)) {
      console.log(`  ! ${oldName} → ${newName}：目标已存在，跳过（请手动处理冲突）`)
      continue
    }
    console.log(`  ${oldName} → ${newName}`)
    if (apply) await rename(oldPath, newPath)
  }

  // 2. 修复笔记图片路径
  console.log('\n[2/2] 扫描笔记，修复图片路径（.assets/ → assets/）:')
  const mdFiles = await walkMd(vault)
  let changed = 0
  for (const file of mdFiles) {
    const content = await readFile(file, 'utf-8')
    if (!content.includes('.assets/')) continue
    const fixed = content.replace(/\.assets\//g, 'assets/')
    if (fixed !== content) {
      console.log(`  ${file.slice(vault.length + 1)}`)
      if (apply) await writeFile(file, fixed, 'utf-8')
      changed++
    }
  }
  console.log(`  共 ${changed} 篇笔记需修改`)

  console.log(apply ? '\n✓ 迁移完成' : '\n以上为预览，确认无误后加 --apply 重新执行。')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
