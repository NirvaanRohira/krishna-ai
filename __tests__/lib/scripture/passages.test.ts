import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { canonicalRef, findPassage, passageBlock, promptRef, type Passage } from '@/lib/scripture/passages'
import { parseRef, refLabel, refInSources } from '@/lib/scripture-page'
import { displayRef, parseScripture } from '@/lib/scripture/parse'

const p = (source: string, ref: string, more: Partial<Passage> = {}): Passage => ({ source, ref, meaning: `m ${ref}`, book: source, title: 't', context: 'c', chapter: 1, verse: 1, ...more })

describe('references', () => {
  it('every passage in the library survives the trip: prompt, model, gate, saved chat, leaf', () => {
    const dir = 'data/scripture'
    const all = parseScripture(readdirSync(dir).filter((f) => f.endsWith('.txt')).map((f) => readFileSync(`${dir}/${f}`, 'utf8'))).flatMap((s) => s.children)
    expect(all.length).toBeGreaterThan(1300)
    for (const c of all) {
      if (c.source === 'mahabharata' || c.source === 'tradition') continue // told from no single verse, so never on a leaf
      const passage = p(c.source, displayRef(c.source, c.ref))
      expect(findPassage(promptRef(passage), [passage]), promptRef(passage)).toBe(passage)
      const canonical = canonicalRef(passage)
      expect(findPassage(canonical, [passage]), canonical).toBe(passage)
      expect(parseRef(canonical).text, canonical).not.toBe('other')
      expect(refLabel(canonical).place, canonical).not.toBe('')
    }
  })

  it('matches a verse inside a run, but not one outside it, in another chapter or in another book', () => {
    const run = p('bhagavad_gita', '6.11-12')
    for (const ref of ['gita 6.11', 'gita 6.12', 'gita 6.11-12', 'bhagavad_gita chapter 6 verse 11']) expect(findPassage(ref, [run]), ref).toBe(run)
    for (const ref of ['gita 6.13', 'gita 7.11', 'gita 6', 'katha upanishad 6.11', 'nothing', '']) expect(findPassage(ref, [run]), ref).toBeUndefined()
    expect(findPassage('bhagavatam 10.80.1', [p('bhagavatam', '10.80')])).toBeUndefined()
  })

  it('a saved Bhagavatam chapter is still recognised when the chat is opened again', () => {
    const src = [{ text_source: 'bhagavatam', book_chapter: 10080, verse: 0 }] as never
    expect(refInSources('srimad_bhagavatam 10.80', src)).toBe(true)
    expect(refInSources('srimad_bhagavatam 10.81', src)).toBe(false)
    expect(refInSources('yoga_sutras 1.33', [{ text_source: 'yoga_sutras', book_chapter: 1, verse: 33 }] as never)).toBe(true)
  })
})

describe('passageBlock', () => {
  it('gives each scene once, with its verses under it', () => {
    const block = passageBlock([p('bhagavad_gita', '2.62'), p('bhagavatam', '10.80', { title: 'Sudama' }), p('bhagavad_gita', '2.63')])
    expect(block.match(/\[bhagavad_gita, t: c\]/g)).toHaveLength(1)
    expect(block).toContain('gita 2.62 | m 2.62\ngita 2.63 | m 2.63')
    expect(block).toContain('Sudama: c]\nbhagavatam 10.80 | m 10.80')
  })
})
