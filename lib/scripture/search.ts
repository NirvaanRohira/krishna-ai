import type { SupabaseClient } from '@supabase/supabase-js'
import { log } from '@/lib/log'
import { momentOf } from '@/lib/prompts/moments'
import { understand, type Kind } from '@/lib/scripture/understand'
import type { Passage } from '@/lib/scripture/passages'
import { namedGitaVerse } from '@/lib/verses/life'

// Finds the verses that speak to a message: by meaning and by keyword, over our plain-words account
// of the saved books (supabase/migrations/20261223000000_scripture_search.sql). Nothing here throws:
// a reply without a verse is fine, a failed reply is not.

const DIMENSIONS = 384
const EMBED_TIMEOUT_MS = 2_500
const SEARCH_TIMEOUT_MS = 3_000
const MAX_QUERY_CHARS = 600

/** English text to a vector, by the small model inside our own Supabase project. */
async function embed(text: string): Promise<number[] | null> {
  const key = process.env.EMBED_KEY
  if (!key) return null
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/embed`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-embed-key': key },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(EMBED_TIMEOUT_MS),
    })
    if (!res.ok) throw new Error(`embed ${res.status}`)
    const { embedding } = await res.json() as { embedding?: unknown }
    if (!Array.isArray(embedding) || embedding.length !== DIMENSIONS || !embedding.every((x) => Number.isFinite(x))) throw new Error('bad embedding')
    return embedding as number[]
  } catch (err) {
    log.warn('search', 'embedding failed, using keywords only', {}, err)
    return null
  }
}

type Row = {
  text_source: string; book: string; ref: string; meaning: string
  section_title: string; section_context: string; book_chapter: number | null; verse_from: number | null
}

export async function searchScripture(supabase: SupabaseClient, query: string, count: number): Promise<{ passages: Passage[]; byMeaning: boolean }> {
  const text = query.trim().slice(0, MAX_QUERY_CHARS)
  if (!text) return { passages: [], byMeaning: false }
  const vector = await embed(text)
  try {
    const { data, error } = await supabase
      .rpc('match_scripture', { query_text: text, query_embedding: vector && JSON.stringify(vector), match_count: count })
      .abortSignal(AbortSignal.timeout(SEARCH_TIMEOUT_MS))
    if (error) throw error
    return {
      byMeaning: vector !== null,
      passages: ((data ?? []) as Row[]).map((r) => ({
        source: r.text_source, ref: r.ref, meaning: r.meaning, book: r.book, title: r.section_title,
        context: r.section_context, chapter: r.book_chapter, verse: r.verse_from,
      })),
    }
  } catch (err) {
    log.error('search', 'search failed', {}, err)
    return { passages: [], byMeaning: false }
  }
}

/** "What does Gita 2.47 mean?" names its verse, and numbers can't be found by meaning. */
async function namedVerse(supabase: SupabaseClient, message: string): Promise<Passage[]> {
  const named = namedGitaVerse(message)
  if (!named?.verse) return []
  const { data } = await supabase
    .from('scripture_passages')
    .select('ref, meaning, book_chapter, verse_from, section:scripture_sections!inner(text_source, book, title, context)')
    .eq('section.text_source', 'bhagavad_gita')
    .eq('book_chapter', named.chapter).lte('verse_from', named.verse).gte('verse_to', named.verse)
    .limit(1).maybeSingle()
  if (!data) return []
  const s = data.section as unknown as { text_source: string; book: string; title: string; context: string }
  return [{ source: s.text_source, ref: data.ref, meaning: data.meaning, book: s.book, title: s.title, context: s.context, chapter: data.book_chapter, verse: data.verse_from }]
}

/** What kind of message this is, and the passages that may help answer it. */
export async function passagesFor(
  supabase: SupabaseClient,
  message: string,
  history: { role: 'user' | 'assistant'; content: string }[],
): Promise<{ kind: Kind; passages: Passage[] }> {
  // A death, or being hurt at home: no verses, whatever they say.
  if (momentOf(message) !== 'ordinary') return { kind: 'heart', passages: [] }
  try {
    const started = Date.now()
    const { kind, search } = await understand(message, history)
    if (!search) return { kind, passages: [] }
    const [named, found] = await Promise.all([
      namedVerse(supabase, message).catch(() => []),
      searchScripture(supabase, search, kind === 'texts' ? 6 : 4),
    ])
    const passages = [...named, ...found.passages.filter((p) => !named.some((n) => n.source === p.source && n.ref === p.ref))]
    // Counts only: never the message or the search words.
    log.info('search', 'passages found', { kind, found: passages.length, byMeaning: found.byMeaning, ms: Date.now() - started })
    return { kind, passages }
  } catch (err) {
    log.error('search', 'search failed', {}, err)
    return { kind: 'heart', passages: [] }
  }
}
