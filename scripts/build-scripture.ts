/**
 * Turns data/scripture/*.txt into a SQL file that loads (or reloads) the scripture search tables.
 *   EMBED_URL=https://<project>.supabase.co/functions/v1/embed EMBED_KEY=… npx tsx scripts/build-scripture.ts > load.sql
 *   psql "$DATABASE_URL" -f load.sql
 * About 2,700 small embedding calls, free, a few minutes. docs/RUNBOOK.md, "Scripture search".
 *
 * A passage's vector is 0.6 x its own meaning + 0.4 x its meaning with the parent scene around it,
 * left un-normalised: normalising it lost 6 of the 60 test searches (evals/search.json).
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { contextual, parseScripture } from '../lib/scripture/parse'

const id = (source: string, ref: string) => `${source}/${ref}`

export async function buildSql(embed: (text: string) => Promise<number[]>): Promise<string> {
  const dir = join(process.cwd(), 'data/scripture')
  const sections = parseScripture(readdirSync(dir).filter((f) => f.endsWith('.txt')).sort().map((f) => readFileSync(join(dir, f), 'utf8')))
  const passages = sections.flatMap((s) => s.children.map((c) => ({
    id: id(c.source, c.ref), section_id: id(s.source, s.ref), ref: c.ref, meaning: c.meaning, helps: c.helps,
    book_chapter: c.chapter, verse_from: c.from, verse_to: c.to, contextual: contextual(s, c), embedding: '',
  })))
  const queue = [...passages]
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let p = queue.shift(); p; p = queue.shift()) {
      const [own, inScene] = await Promise.all([embed(p.helps ? `${p.meaning} (${p.helps})` : p.meaning), embed(p.contextual)])
      p.embedding = JSON.stringify(own.map((x, i) => Number((0.6 * x + 0.4 * inScene[i]).toFixed(6))))
    }
  }))
  const rows = {
    scripture_sections: sections.map((s) => ({ id: id(s.source, s.ref), text_source: s.source, book: s.book, ref: s.ref, title: s.title, context: s.context })),
    scripture_passages: passages,
  }
  const load = Object.entries(rows).map(([table, list]) => {
    const cols = Object.keys(list[0]).join(', ')
    return `insert into public.${table} (${cols}) select ${cols} from json_populate_recordset(null::public.${table}, $rows$${JSON.stringify(list)}$rows$);`
  })
  // One transaction: people searching meanwhile see the old library or the new one, never half.
  return ['begin;', 'delete from public.scripture_passages;', 'delete from public.scripture_sections;', ...load, 'commit;', ''].join('\n')
}

async function remoteEmbed(text: string): Promise<number[]> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(process.env.EMBED_URL!, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-embed-key': process.env.EMBED_KEY! },
      body: JSON.stringify({ text }),
    })
    if (res.ok) return ((await res.json()) as { embedding: number[] }).embedding
    if (attempt === 4 || res.status < 500) throw new Error(`embed ${res.status} for: ${text.slice(0, 60)}`)
    await new Promise((r) => setTimeout(r, 1000 * attempt))
  }
}

if (process.argv[1]?.endsWith('build-scripture.ts')) {
  if (!process.env.EMBED_URL || !process.env.EMBED_KEY) throw new Error('Set EMBED_URL and EMBED_KEY')
  buildSql(remoteEmbed).then((sql) => process.stdout.write(sql), (err) => { console.error(err); process.exit(1) })
}
