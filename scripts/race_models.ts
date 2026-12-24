/**
 * Races the fast models in lib/trial.ts on a few made-up messages, on the live site, and prints how long
 * each took and what it wrote. Speed is measured; the writing is for a person to judge.
 *
 *   TRIAL_KEY=... npx tsx scripts/race_models.ts [out.json]
 */
import { writeFileSync } from 'node:fs'

type Row = { name: string; ms: number; text: string; usd: number; error?: string }
const MESSAGES = [
  'My father died last month and I was not there.',
  'Kal se gym pakka. Is baar sach mein.',
  'मुझे अपने भाई से जलन होती है, सब उसी की तारीफ़ करते हैं।',
  'What does the Gita say about anger?',
  'I got the promotion!!',
  'Mummy se roz jhagda hota hai, main kya karun?',
]
const url = `${process.env.TRIAL_URL ?? 'https://kanhacall.vercel.app'}/api/trial`

async function main() {
  const all: { message: string; findMs: number; safetyMs: number; race: Row[] }[] = []
  for (let i = 0; i < MESSAGES.length; i += 2) {
    all.push(...await Promise.all(MESSAGES.slice(i, i + 2).map(async (message) => {
      const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-trial-key': process.env.TRIAL_KEY ?? '' }, body: JSON.stringify({ message, race: true }) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return { message, ...(await res.json()) }
    })))
  }
  for (const r of all) {
    console.log(`\n## ${r.message}  (safety ${r.safetyMs} ms, search ${r.findMs} ms)`)
    for (const x of r.race ?? []) console.log(`- ${x.name} [${x.ms} ms] ${x.error ?? x.text.replace(/\s+/g, ' ')}`)
  }
  const names = [...new Set(all.flatMap((r) => (r.race ?? []).map((x) => x.name)))]
  console.log('\nname | middle ms | slowest ms | failed | $ per 1,000')
  for (const name of names) {
    const rows = all.flatMap((r) => (r.race ?? []).filter((x) => x.name === name))
    const ok = rows.filter((x) => !x.error).sort((a, b) => a.ms - b.ms)
    console.log(`${name} | ${ok[ok.length >> 1]?.ms ?? '-'} | ${ok.at(-1)?.ms ?? '-'} | ${rows.length - ok.length} | ${(1000 * ok.reduce((t, x) => t + x.usd, 0) / (ok.length || 1)).toFixed(2)}`)
  }
  if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(all, null, 1))
}
void main()
