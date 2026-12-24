// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { parseScripture, displayRef } from '@/lib/scripture/parse'
import { findPassage, promptRef } from '@/lib/scripture/passages'

const dir = 'data/scripture'
const sections = parseScripture(readdirSync(dir).filter((f) => f.endsWith('.txt')).sort().map((f) => readFileSync(`${dir}/${f}`, 'utf8')))
const all = sections.flatMap((s) => s.children)

/** Verses per chapter in krishna_corpus (checked against the live table). */
const GITA = [47, 72, 43, 42, 29, 47, 30, 28, 34, 42, 55, 20, 34, 27, 20, 24, 28, 78]
const YOGA = [51, 55, 55, 34]
const KATHA = [29, 25, 17, 15, 15, 18]
const MUNDAKA: Record<number, number> = { 11: 9, 12: 13, 21: 10, 22: 11, 31: 10, 32: 11 }
const KENA = [9, 5, 12, 9]
const AITAREYA: Record<number, number> = { 11: 4, 12: 5, 13: 14 }
const TAITTIRIYA = [12, 9, 10]
const SKANDHAS = [19, 10, 33, 31, 26, 19, 15, 24, 24, 90, 31, 13]

/** Every verse of a chapter is covered exactly once. */
function gaps(source: string, chapters: Record<number, number>) {
  const bad: string[] = []
  for (const [ch, count] of Object.entries(chapters)) {
    const seen = new Map<number, number>()
    for (const c of all) {
      if (c.source !== source || c.chapter !== Number(ch) || c.from === null) continue
      for (let v = c.from; v <= c.to!; v++) seen.set(v, (seen.get(v) ?? 0) + 1)
    }
    for (let v = 1; v <= count; v++) if (seen.get(v) !== 1) bad.push(`${ch}.${v} x${seen.get(v) ?? 0}`)
    for (const v of seen.keys()) if (v > count) bad.push(`${ch}.${v} does not exist`)
  }
  return bad
}
const byIndex = (counts: number[]) => Object.fromEntries(counts.map((n, i) => [i + 1, n]))

describe('the scripture data', () => {
  it('covers all 700 verses of the Gita once each', () => {
    expect(GITA.reduce((a, b) => a + b)).toBe(700)
    expect(gaps('bhagavad_gita', byIndex(GITA))).toEqual([])
  })
  it('covers the Yoga Sutras and the Upanishads verse by verse', () => {
    expect(gaps('yoga_sutras', byIndex(YOGA))).toEqual([])
    expect(gaps('katha_upanishad', byIndex(KATHA))).toEqual([])
    expect(gaps('mundaka_upanishad', MUNDAKA)).toEqual([])
    expect(gaps('kena_upanishad', byIndex(KENA))).toEqual([])
    expect(gaps('aitareya_upanishad', AITAREYA)).toEqual([])
    expect(gaps('taittiriya_upanishad', byIndex(TAITTIRIYA))).toEqual([])
  })
  it('covers every chapter of the Bhagavatam', () => {
    const missing: string[] = []
    SKANDHAS.forEach((n, i) => {
      for (let c = 1; c <= n; c++) if (all.filter((x) => x.source === 'bhagavatam' && x.ref === `${i + 1}.${c}`).length !== 1) missing.push(`${i + 1}.${c}`)
    })
    expect(missing).toEqual([])
  })
  it('gives every passage a unique reference, a parent with context, and a sane length', () => {
    const refs = all.map((c) => `${c.source} ${c.ref}`)
    expect(new Set(refs).size).toBe(refs.length)
    for (const s of sections) {
      expect(s.context.length, s.ref).toBeGreaterThan(30)
      expect(s.children.length, `${s.source} ${s.ref}`).toBeGreaterThan(0)
    }
    for (const c of all) expect(c.meaning.length, c.ref).toBeLessThan(520)
  })
  it('writes references the way people do', () => {
    expect(displayRef('mundaka_upanishad', '31.6')).toBe('3.1.6')
    expect(displayRef('katha_upanishad', '4.1')).toBe('2.1.1')
    expect(displayRef('katha_upanishad', '3.3-4')).toBe('1.3.3-4')
    expect(displayRef('bhagavad_gita', '2.47')).toBe('2.47')
  })
  it('keeps stories that come from no single verse out of the leaf', () => {
    const stories = all.filter((c) => c.source === 'mahabharata' || c.source === 'tradition')
    expect(stories.length).toBeGreaterThan(30)
    for (const c of stories) {
      expect(c.chapter, c.ref).toBeNull()
      const p = { source: c.source, ref: c.ref }
      expect(promptRef(p)).toBe('no verse, not for a leaf')
      for (const ref of [`${c.source} ${c.ref}`, `gita ${c.ref}`, `bhagavatam ${c.ref}`]) expect(findPassage(ref, [p])).toBeUndefined()
    }
  })
  it('points only at Gita verses that exist', () => {
    for (const c of all) for (const [, ch, v] of c.meaning.matchAll(/\((\d+)\.(\d+)/g)) {
      if (c.source === 'tradition' && !c.meaning.includes('Bhagavatam')) expect(Number(v), `${c.ref}: ${ch}.${v}`).toBeLessThanOrEqual(GITA[Number(ch) - 1])
    }
  })
  it('does not repeat rankings by birth', () => {
    expect(all.some((c) => /sinful womb|lower caste/i.test(c.meaning))).toBe(false)
  })
})
