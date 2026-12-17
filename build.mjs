// node build.mjs：把 src/index.html 里的标题字形和 SVG 拼进 index.html。
import { readFileSync as r, writeFileSync as w } from 'node:fs'
const at = p => new URL(p, import.meta.url)
const read = p => r(at(p), 'utf8').trim()
const glyphs = JSON.parse(read('src/glyphs.json'))
const used = new Set()
const id = c => 'g' + c.codePointAt(0).toString(16)
const title = s => {
  let i = 0
  const lines = s.split('/').map(line => '<span class="ln">' + [...line].map(c => {
    if (!glyphs[c]) throw new Error('缺字形：' + c + '（用 tools/glyphs.swift 重新生成）')
    used.add(c)
    return `<svg style="--i:${i++}"${c === '，' ? ' class="comma"' : ''}><use href="#${id(c)}"/></svg>`
  }).join('') + '</span>').join('')
  return `<span class="sr">${s.replaceAll('/', '')}</span><span aria-hidden="true">${lines}</span>`
}
let html = read('src/index.html').replace(/\{\{t:(.+?)\}\}/g, (_, s) => title(s))
const parts = {
  logo: read('src/logo.svg'), mascot: read('src/mascot.svg'), play: read('src/play.svg'), qr: read('src/qr.svg'),
  glyphs: [...used].map(c => `<symbol id="${id(c)}" viewBox="0 0 1000 1000"><path d="${glyphs[c].d}"/></symbol>`).join(''),
}
html = html.replace(/\{\{(\w+)\}\}/g, (_, k) => parts[k])
w(at('index.html'), html + '\n')
console.log('index.html', (html.length / 1024).toFixed(0) + ' KB')
