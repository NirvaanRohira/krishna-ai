/**
 * Asks the questions in evals/accuracy.json on a running site, through the private trial page's route,
 * and prints each reply beside the right answer, for a person to grade. Made-up messages only.
 *   TRIAL_KEY=… npx tsx scripts/eval_accuracy.ts [cases|fresh] [https://site] > out.md
 * One model (the one people get), about a cent for the whole set. The route allows 120 an hour.
 */
import { readFileSync } from 'node:fs'

type Case = [question: string, right: string]
type Answer = { fixed?: string; found?: string[]; error?: string; replies?: { ms: number; text: string; error?: string }[] }

async function main() {
  const [set = 'cases', site = 'https://kanhacall.vercel.app'] = process.argv.slice(2)
  const key = process.env.TRIAL_KEY
  if (!key) throw new Error('Set TRIAL_KEY')
  const cases = (JSON.parse(readFileSync('evals/accuracy.json', 'utf8')) as Record<string, Case[]>)[set]
  const out: string[] = []
  const queue = cases.map((c, i) => ({ c, i }))
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const [message, right] = job.c
      const res = await fetch(`${site}/api/trial`, {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-trial-key': key },
        body: JSON.stringify({ message, only: 'dsus' }), signal: AbortSignal.timeout(70_000),
      })
      const a = await res.json().catch(() => ({ error: String(res.status) })) as Answer
      const r = a.replies?.[0]
      out[job.i] = `## ${message}\nRight: ${right}\nFound: ${a.found?.join('; ') ?? '-'}\n\n${r ? `[${r.ms}ms] ${r.error ?? r.text}` : `[fixed] ${a.fixed ?? a.error}`}\n`
    }
  }))
  console.log(out.join('\n'))
}
main().catch((err) => { console.error(err); process.exit(1) })
