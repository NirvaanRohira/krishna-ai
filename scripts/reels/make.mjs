// Makes the text-only reels: node scripts/reels/make.mjs <folder with the fonts> <output folder> [name…]
// 1080×1920, 30 frames a second. No figure, no voice; the music is the app's own (lib/ambient/score.ts),
// so nothing in them belongs to anyone else. "Written by an AI" stays on screen throughout.
// Fonts (open licence): TiroDevanagariHindi_400Regular, Mukta_400Regular, Mukta_600SemiBold (.ttf).
import { createServer } from 'node:http'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { createRequire, stripTypeScriptTypes } from 'node:module'

const { chromium } = createRequire(import.meta.url)('playwright')
const here = new URL('.', import.meta.url).pathname
const [fonts, out, ...only] = process.argv.slice(2)
const FPS = 30
const { reels } = JSON.parse(readFileSync(join(here, 'reels.json'), 'utf8'))
const score = stripTypeScriptTypes(readFileSync(join(here, '../../lib/ambient/score.ts'), 'utf8'), { mode: 'transform' })

const server = createServer((req, res) => {
  if (req.url === '/') return res.setHeader('Content-Type', 'text/html').end(readFileSync(join(here, 'reel.html')))
  if (req.url === '/score.js') return res.setHeader('Content-Type', 'text/javascript').end(score)
  const file = join(fonts, basename(req.url ?? ''))
  if (req.url?.startsWith('/font/') && existsSync(file)) return res.end(readFileSync(file))
  res.writeHead(404).end()
}).listen(0, '127.0.0.1')
await new Promise((r) => server.once('listening', r))
const browser = await chromium.launch()

async function make(reel) {
  const dir = join(out, reel.file); mkdirSync(dir, { recursive: true })
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } })
  await page.goto(`http://127.0.0.1:${server.address().port}/`)
  const { total, low, busy } = await page.evaluate((r) => window.setup(r), reel)
  if (low > 1500) throw new Error(`${reel.file}: the text reaches ${Math.round(low)}px, under Instagram's buttons`)
  // Only frames where something moves are drawn; the rest repeat the last one.
  const list = []; let last = ''
  for (let i = 0; i < Math.round(total * FPS); i++) {
    const t = i / FPS
    if (!last || busy.some(([a, b]) => t >= a && t <= b + 1.5 / FPS)) {
      await page.evaluate((x) => window.draw(x), t)
      last = `f${String(i).padStart(4, '0')}.jpg`
      await page.screenshot({ path: join(dir, last), type: 'jpeg', quality: 95 })
      list.push({ file: last, n: 1 })
    } else list.at(-1).n++
  }
  writeFileSync(join(dir, 'list.txt'), list.map((x) => `file '${x.file}'\nduration ${x.n / FPS}`).join('\n') + `\nfile '${last}'\n`)
  const pcm = await page.evaluate(async ([seconds, seed]) => {
    const { renderScore } = await import('/score.js')
    const b = await renderScore(seconds, seed)
    const [l, r] = [b.getChannelData(0), b.getChannelData(1)], n = new Int16Array(l.length * 2)
    for (let i = 0; i < l.length; i++) { n[2 * i] = Math.max(-1, Math.min(1, l[i])) * 32767; n[2 * i + 1] = Math.max(-1, Math.min(1, r[i])) * 32767 }
    const bytes = new Uint8Array(n.buffer); let s = ''
    for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768))
    return btoa(s)
  }, [Math.ceil(total) + 1, reel.seed])
  writeFileSync(join(dir, 'music.pcm'), Buffer.from(pcm, 'base64'))
  await page.close()
  const file = join(out, `${reel.file}.mp4`)
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'concat', '-i', join(dir, 'list.txt'), '-f', 's16le', '-ar', '44100', '-ac', '2', '-i', join(dir, 'music.pcm'),
    '-vf', `fps=${FPS},format=yuv420p`, '-af', `loudnorm=I=-20:TP=-2,afade=t=in:d=1,afade=t=out:st=${(total - 2).toFixed(2)}:d=2`, '-t', total.toFixed(2),
    '-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast', '-c:a', 'aac', '-ar', '48000', '-b:a', '160k', '-movflags', '+faststart', file])
  rmSync(dir, { recursive: true })
  console.log(reel.file, `${total.toFixed(1)} s, text ends at ${Math.round(low)}px`)
}
const wanted = reels.filter((r) => !only.length || only.includes(r.file))
for (let i = 0; i < wanted.length; i += 3) await Promise.all(wanted.slice(i, i + 3).map(make))
await browser.close(); server.close()
