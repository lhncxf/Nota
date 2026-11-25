// highlight.js 语言注册与代码块行号包装
// 供阅读预览（render.ts）与编辑器实时预览共用
import hljs from 'highlight.js/lib/core'
import javascript from 'highlight.js/lib/languages/javascript'
import typescript from 'highlight.js/lib/languages/typescript'
import python from 'highlight.js/lib/languages/python'
import css from 'highlight.js/lib/languages/css'
import xml from 'highlight.js/lib/languages/xml'
import json from 'highlight.js/lib/languages/json'
import bash from 'highlight.js/lib/languages/bash'
import sql from 'highlight.js/lib/languages/sql'
import markdown from 'highlight.js/lib/languages/markdown'
import yaml from 'highlight.js/lib/languages/yaml'
import java from 'highlight.js/lib/languages/java'
import c from 'highlight.js/lib/languages/c'
import cpp from 'highlight.js/lib/languages/cpp'
import go from 'highlight.js/lib/languages/go'
import rust from 'highlight.js/lib/languages/rust'
import shell from 'highlight.js/lib/languages/shell'
import ini from 'highlight.js/lib/languages/ini'
import diff from 'highlight.js/lib/languages/diff'

const LANGUAGES: [string, any][] = [
  ['javascript', javascript],
  ['js', javascript],
  ['typescript', typescript],
  ['ts', typescript],
  ['python', python],
  ['py', python],
  ['css', css],
  ['html', xml],
  ['xml', xml],
  ['json', json],
  ['bash', bash],
  ['sh', shell],
  ['shell', shell],
  ['sql', sql],
  ['markdown', markdown],
  ['md', markdown],
  ['yaml', yaml],
  ['yml', yaml],
  ['java', java],
  ['c', c],
  ['cpp', cpp],
  ['go', go],
  ['rust', rust],
  ['ini', ini],
  ['diff', diff]
]

for (const [name, lang] of LANGUAGES) {
  hljs.registerLanguage(name, lang)
}

export { hljs }

/** 为高亮后的 HTML 追加行号 span（hljs-ln / hljs-cl），供阅读预览使用 */
export function wrapCodeLines(html: string): string {
  const lines = html.split('\n')
  return lines.map((line, i) =>
    `<span class="hljs-ln">${i + 1}</span><span class="hljs-cl">${line || ' '}</span>`
  ).join('\n')
}
