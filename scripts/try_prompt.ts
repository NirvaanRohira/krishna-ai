/**
 * Tries the prompt in this checkout on the model people get, before it is released. It sends the whole
 * prompt to the private trial page (nothing is checked against the books, nothing is saved).
 *
 *   TRIAL_KEY=... npx tsx scripts/try_prompt.ts conversations.json [found.json] [model]
 *
 * conversations.json: a list; each item is one message, or a list of one person's messages in order.
 * found.json (optional): { "<message>": { "kind": "heart", "found": ["bhagavad_gita 2.47"] } }.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { buildPrompt } from '../lib/prompts/chat'
import { parseScripture } from '../lib/scripture/parse'
import type { Passage } from '../lib/scripture/passages'
import { isSmallTalk, type Kind } from '../lib/scripture/understand'
import { asksAboutTexts } from '../lib/verses/life'

type Turn = { role: 'user' | 'assistant'; content: string }
const url = `${process.env.TRIAL_URL ?? 'https://kanhacall.vercel.app'}/api/trial`
const [file, foundFile, model] = process.argv.slice(2)
const found: Record<string, { kind?: Kind; found?: string[] }> = foundFile && foundFile !== '-' ? JSON.parse(readFileSync(foundFile, 'utf8')) : {}
const dir = 'data/scripture'
const library = new Map<string, Passage>(
  parseScripture(readdirSync(dir).filter((f) => f.endsWith('.txt')).map((f) => readFileSync(`${dir}/${f}`, 'utf8')))
    .flatMap((s) => s.children.map((c): [string, Passage] => [`${c.source} ${c.ref}`, { source: c.source, ref: c.ref, meaning: c.meaning, book: s.book, title: s.title, context: s.context, chapter: c.chapter, verse: c.from } as Passage])),
)

async function ask(prompt: string): Promise<{ text: string; ms: number; usd: number; error?: string }> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-trial-key': process.env.TRIAL_KEY ?? '' },
    body: JSON.stringify({ prompt, ...(model ? { model } : {}) }),
    signal: AbortSignal.timeout(40_000),
  })
  return res.ok ? res.json() : { text: '', ms: 0, usd: 0, error: `HTTP ${res.status}` }
}

async function main() {
  const all = (JSON.parse(readFileSync(file, 'utf8')) as (string | string[])[]).map((c) => (typeof c === 'string' ? [c] : c))
  const out: { message: string; text: string; ms: number; error?: string }[][] = all.map(() => [])
  let usd = 0
  const queue = all.map((c, i) => [c, i] as const)
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const [messages, i] = job
      const history: Turn[] = []
      for (const message of messages) {
        const f = found[message]
        const passages = (f?.found ?? []).flatMap((r) => library.get(r) ?? [])
        const kind = isSmallTalk(message) ? 'light' : f?.kind ?? (asksAboutTexts(message) ? 'texts' : 'heart')
        const r = await ask(buildPrompt(passages, history.slice(-8), message, undefined, { kind }))
        usd += r.usd
        out[i].push({ message, text: r.text, ms: r.ms, error: r.error })
        if (!r.text) break
        history.push({ role: 'user', content: message }, { role: 'assistant', content: r.text })
      }
    }
  }))
  for (const c of out) {
    console.log('='.repeat(60))
    for (const t of c) console.log(`>> ${t.message}\n   [${t.ms} ms] ${t.error ?? ''}${t.text.replace(/\s*\n\s*/g, ' / ')}`)
  }
  console.log(`about $${usd.toFixed(3)}`)
  writeFileSync(file.replace(/\.json$/, '.tried.json'), JSON.stringify(out, null, 1))
}

main().catch((err) => { console.error(err); process.exit(1) })
