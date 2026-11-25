// vault 下的系统目录名。
// 这些目录原为带点的隐藏目录（.assets/.data/.history/.templates/.trash），
// 为兼容「不同步隐藏文件」的云盘，改为不带点的普通目录。
// 笔记索引、文件树、文件监听等遍历逻辑需通过 isSystemDir() 跳过它们，
// 否则 history/templates/trash 里的 .md 会被误当成笔记索引/搜索。
export const SYSTEM_DIR_NAMES = new Set(['assets', 'data', 'history', 'templates', 'trash'])

/** 名称是否应被 vault 遍历逻辑跳过：隐藏文件（. 开头，如 .DS_Store）或系统目录 */
export function isSystemDir(name: string): boolean {
  return name.startsWith('.') || SYSTEM_DIR_NAMES.has(name)
}
