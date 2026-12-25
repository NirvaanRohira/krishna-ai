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
export async function embed(text: string): Promise<number[] | null> {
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

type Named = { ref: string; meaning: string; book_chapter: number | null; verse_from: number | null; section: unknown }

async function gitaVerse(supabase: SupabaseClient, chapter: number, verse: number): Promise<Passage[]> {
  const { data } = await supabase
    .from('scripture_passages')
    .select('ref, meaning, book_chapter, verse_from, section:scripture_sections!inner(text_source, book, title, context)')
    .eq('section.text_source', 'bhagavad_gita')
    .eq('book_chapter', chapter).lte('verse_from', verse).gte('verse_to', verse)
    .limit(1).maybeSingle<Named>()
  if (!data) return []
  const s = data.section as { text_source: string; book: string; title: string; context: string }
  return [{ source: s.text_source, ref: data.ref, meaning: data.meaning, book: s.book, title: s.title, context: s.context, chapter: data.book_chapter, verse: data.verse_from }]
}

/** "What does Gita 2.47 mean?" names its verse, and numbers can't be found by meaning. */
async function namedVerse(supabase: SupabaseClient, message: string): Promise<Passage[]> {
  const named = namedGitaVerse(message)
  return named?.verse ? gitaVerse(supabase, named.chapter, named.verse) : []
}

/** Every Gita verse a reply names by number, so the check can see what it really says. */
export async function gitaVerses(supabase: SupabaseClient, reply: string): Promise<Passage[]> {
  const refs = [...new Set([...reply.matchAll(/\b(\d{1,2})\.(\d{1,3})\b/g)].map((m) => `${+m[1]}.${+m[2]}`))].slice(0, 5)
  return (await Promise.all(refs.map((r) => gitaVerse(supabase, ...(r.split('.').map(Number) as [number, number]))))).flat()
}

const GITA = /\b(?:(?:in|from|by|of)\s+)?(?:the\s+)?(?:bhagavad[\s-]*)?(?:gita|geeta)\b(?:'s)?/gi
const FOR_LIFE = 4
const FOR_BOOKS = 10
const FROM_GITA = 7

/**
 * A question about the books needs the very verse, so it gets more passages. The word "Gita" pulls in
 * passages that talk about the Gita instead of its verses, so it is not searched for; it decides whose
 * passages come first. With that, "Is Rama mentioned in the Gita?" finds 10.31.
 */
async function searchBooks(supabase: SupabaseClient, search: string): Promise<{ passages: Passage[]; byMeaning: boolean }> {
  const bare = search.replace(GITA, ' ').replace(/\s+/g, ' ').trim()
  if (bare === search.trim() || !/[a-z]{3}.*\s.*[a-z]{3}/i.test(bare)) return searchScripture(supabase, search, FOR_BOOKS)
  const { passages, byMeaning } = await searchScripture(supabase, bare, 20)
  const gita = passages.filter((p) => p.source === 'bhagavad_gita').slice(0, FROM_GITA)
  const rest = passages.filter((p) => p.source !== 'bhagavad_gita').slice(0, FOR_BOOKS - gita.length)
  return { passages: [...gita, ...rest], byMeaning }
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
      kind === 'texts' ? searchBooks(supabase, search) : searchScripture(supabase, search, FOR_LIFE),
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
