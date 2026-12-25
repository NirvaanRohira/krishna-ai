import 'server-only'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { SupabaseClient } from '@supabase/supabase-js'
import { log } from '@/lib/log'
import { contextual, parseScripture } from '@/lib/scripture/parse'

// Keeps the search tables the same as data/scripture/*.txt, so a corrected or added line goes live with
// the release that carries it. Run by the daily job (app/api/cron), never by a person's request.
// It adds and corrects; it never deletes. What is in the tables but no longer in the files is only counted.

/** Two free embedding calls each; the job has about a minute. The rest follow at the next run. */
const MAX_PER_RUN = 150
const AT_ONCE = 6
const PAGE = 500

type SectionRow = { id: string; text_source: string; book: string; ref: string; title: string; context: string }
type PassageRow = {
  id: string; section_id: string; ref: string; meaning: string; helps: string
  book_chapter: number | null; verse_from: number | null; verse_to: number | null; contextual: string
}

export function libraryRows(dir = join(process.cwd(), 'data', 'scripture')): { sections: SectionRow[]; passages: PassageRow[] } {
  const parsed = parseScripture(readdirSync(dir).filter((f) => f.endsWith('.txt')).sort().map((f) => readFileSync(join(dir, f), 'utf8')))
  const id = (source: string, ref: string) => `${source}/${ref}`
  return {
    sections: parsed.map((s) => ({ id: id(s.source, s.ref), text_source: s.source, book: s.book, ref: s.ref, title: s.title, context: s.context })),
    passages: parsed.flatMap((s) => s.children.map((c) => ({
      id: id(c.source, c.ref), section_id: id(s.source, s.ref), ref: c.ref, meaning: c.meaning, helps: c.helps,
      book_chapter: c.chapter, verse_from: c.from, verse_to: c.to, contextual: contextual(s, c),
    }))),
  }
}

async function all<T>(admin: SupabaseClient, table: string, columns: string): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await admin.from(table).select(columns).order('id').range(from, from + PAGE - 1)
    if (error) throw error
    rows.push(...((data ?? []) as T[]))
    if ((data ?? []).length < PAGE) return rows
  }
}

const same = <T extends object>(a: T | undefined, b: T): boolean =>
  a !== undefined && (Object.keys(b) as (keyof T)[]).every((k) => a[k] === b[k])

/** Same mix as scripts/build-scripture.ts: 0.6 of the line on its own, 0.4 of it within its scene. */
async function vectorFor(p: PassageRow, embed: (text: string) => Promise<number[] | null>): Promise<string | null> {
  const [own, inScene] = await Promise.all([embed(p.helps ? `${p.meaning} (${p.helps})` : p.meaning), embed(p.contextual)])
  return own && inScene ? JSON.stringify(own.map((x, i) => Number((0.6 * x + 0.4 * inScene[i]).toFixed(6)))) : null
}

export async function syncLibrary(
  admin: SupabaseClient,
  embed: (text: string) => Promise<number[] | null>,
  library = libraryRows(),
): Promise<{ changed: number; saved: number; left: number; extra: number }> {
  const [sections, passages] = await Promise.all([
    all<SectionRow>(admin, 'scripture_sections', 'id, text_source, book, ref, title, context'),
    all<PassageRow>(admin, 'scripture_passages', 'id, section_id, ref, meaning, helps, book_chapter, verse_from, verse_to, contextual'),
  ])
  const oldSections = new Map(sections.map((s) => [s.id, s]))
  const oldPassages = new Map(passages.map((p) => [p.id, p]))

  const newSections = library.sections.filter((s) => !same(oldSections.get(s.id), s))
  if (newSections.length) {
    const { error } = await admin.from('scripture_sections').upsert(newSections)
    if (error) throw error
  }

  const changed = library.passages.filter((p) => !same(oldPassages.get(p.id), p))
  const queue = changed.slice(0, MAX_PER_RUN)
  let saved = 0
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let p = queue.shift(); p; p = queue.shift()) {
      const embedding = await vectorFor(p, embed)
      // Without its vector it could not be found by meaning, so it waits for the next run.
      if (!embedding) continue
      const { error } = await admin.from('scripture_passages').upsert({ ...p, embedding })
      if (error) log.error('library', 'could not save a passage', { id: p.id }, error)
      else saved++
    }
  }))

  const ids = new Set(library.passages.map((p) => p.id))
  const result = { changed: changed.length, saved, left: changed.length - saved, extra: passages.filter((p) => !ids.has(p.id)).length }
  log.info('library', 'search tables checked against the files', result)
  return result
}
