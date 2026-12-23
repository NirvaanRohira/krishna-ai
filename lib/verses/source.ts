import type { SupabaseClient } from '@supabase/supabase-js'
import type { RRFResult } from '@/lib/retrieval/rrfMerge'
import type { ReplyGate } from '@/lib/reply-gate'

/**
 * The corpus row for the verse a reply carries, so the leaf can show its Sanskrit and the reviewer
 * can check it. Never throws: without it the leaf still shows the reference and the meaning.
 */
export async function leafSource(supabase: SupabaseClient, leaf: NonNullable<ReplyGate['leaf']>): Promise<RRFResult | null> {
  if (leaf.text !== 'gita' || !leaf.chapter || !leaf.verse) return null
  const base = { text_source: 'bhagavad_gita', book_chapter: leaf.chapter, verse: leaf.verse, theme_tags: [], score: 1 }
  try {
    const { data } = await supabase
      .from('krishna_corpus')
      .select('id, text')
      .eq('text_source', 'bhagavad_gita').eq('book_chapter', leaf.chapter).eq('verse', leaf.verse)
      .limit(1).maybeSingle()
    if (data) return { ...base, id: data.id as number, text: String(data.text ?? '') }
  } catch { /* show it without the Sanskrit */ }
  return { ...base, id: 0, text: '' }
}
