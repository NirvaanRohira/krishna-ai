/**
 * Tests the check itself: feeds it the replies in evals/check.json, which we wrote, through the private
 * trial page's route, and prints every false one it let through and every true one it stopped.
 *   TRIAL_KEY=… npx tsx scripts/eval_check.ts [https://site]
 * About a cent. The route allows 120 an hour.
 */
import { readFileSync } from 'node:fs'

type Pair = [question: string, reply: string]
type Result = { ok?: boolean; checked?: boolean; problems?: string[]; error?: string }

async function main() {
  const site = process.argv[2] ?? 'https://kanhacall.vercel.app'
  const key = process.env.TRIAL_KEY
  if (!key) throw new Error('Set TRIAL_KEY')
  const sets = JSON.parse(readFileSync('evals/check.json', 'utf8')) as { false: Pair[]; true: Pair[] }
  const queue = [...sets.false.map((p) => ({ p, right: false })), ...sets.true.map((p) => ({ p, right: true }))]
  const got: { p: Pair; right: boolean; r: Result }[] = []
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const res = await fetch(`${site}/api/trial`, {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-trial-key': key },
        body: JSON.stringify({ message: job.p[0], check: job.p[1] }), signal: AbortSignal.timeout(70_000),
      })
      got.push({ ...job, r: await res.json().catch(() => ({ error: String(res.status) })) as Result })
    }
  }))
  const failed = got.filter((g) => g.r.ok === undefined)
  const through = got.filter((g) => !g.right && g.r.ok)
  const stopped = got.filter((g) => g.right && g.r.ok === false)
  // Stopped because a checker didn't answer is safe, but it proves nothing about the checkers' judgement.
  const unread = got.filter((g) => g.r.checked === false)
  console.log(`false replies let through: ${through.length} of ${sets.false.length}`)
  for (const g of through) console.log(`  ${g.p.join(' | ')}`)
  console.log(`true replies stopped: ${stopped.length} of ${sets.true.length}`)
  for (const g of stopped) console.log(`  ${g.p.join(' | ')}\n     ${g.r.problems?.join('\n     ')}`)
  console.log(`not read by both checkers: ${unread.length}; no answer from the site: ${failed.length}`)
  for (const g of failed) console.log(`  ${g.p[0]}: ${JSON.stringify(g.r).slice(0, 160)}`)
}
main().catch((err) => { console.error(err); process.exit(1) })
