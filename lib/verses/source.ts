import type { SupabaseClient } from '@supabase/supabase-js'
import type { Passage } from '@/lib/scripture/passages'

/** A row of krishna_corpus, as stored with a reply and sent to the browser. */
export type SourceRow = { id: number; text_source: string; book_chapter: number; verse: number; text: string }

/**
 * The corpus row for the verse a reply carries, so the leaf can show its Sanskrit and the reviewer
 * can check it. Never throws: without it the leaf still shows the reference and the meaning.
 */
export async function leafSource(supabase: SupabaseClient, leaf: Passage): Promise<SourceRow> {
  const base = { text_source: leaf.source, book_chapter: leaf.chapter ?? 0, verse: leaf.verse ?? 0 }
  if (leaf.chapter !== null && leaf.verse !== null) {
    try {
      const { data } = await supabase
        .from('krishna_corpus')
        .select('id, text')
        .eq('text_source', leaf.source).eq('book_chapter', leaf.chapter).eq('verse', leaf.verse)
        .limit(1).maybeSingle()
      if (data) return { ...base, id: data.id as number, text: String(data.text ?? '') }
    } catch { /* show it without the Sanskrit */ }
  }
  return { ...base, id: 0, text: '' }
}
