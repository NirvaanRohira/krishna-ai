import { describe, expect, it } from 'vitest'
import { numbersIn } from '@/lib/check/numbers'
import { parseCheck } from '@/lib/check/verify'

describe('numbersIn', () => {
  it.each([
    ['16,108 in all, 16,100 more (10.90.29)', [16108, 16100]],
    ['sixteen thousand and one hundred more', [16100]],
    ['the hundred Kauravas and five Pandavas', [100, 5]],
    ['Gita 18.66 has 700 verses.', [700]],
    ['कुल १६,१०८ रानियाँ', [16108]],
    ['thirty-six years', [36]],
    ['no numbers and nothing', []],
  ])('%s', (text, want) => expect(numbersIn(text)).toEqual(want))
})

describe('a number the library does not have', () => {
  const library = ['Eight chief queens and 16,100 more: 16,108 in all.', 'The hundred Kauravas are sons of Gandhari.']
  const read = (reply: string, claim: string, question = '') => parseCheck(JSON.stringify({ lines: [{ n: 1, claim, verdict: 'backed', by: [1] }], answers: 'yes', softens: 'no', why: '' }), library, reply, question)!
  it('stops a sentence, even when its other number is right', () => {
    const r = read('Krishna ki kul 16,108 raniyan thi, solah sau ek sau se zyada.', 'Krishna had 16108 queens, more than 1600 100')
    expect(r.wrong.get(0)).toContain('1600')
    expect(r.missing.size).toBe(0) // so no second look can wave it through
  })
  it('lets the right number pass, in digits or in words', () => {
    expect(read('Krishna had 16,108 queens.', 'Krishna had sixteen thousand one hundred and eight queens').wrong.size).toBe(0)
    expect(read('Gandhari had a hundred sons.', 'Gandhari had 100 sons').wrong.size).toBe(0)
  })
  it('allows a number the person brought up', () => {
    expect(read('No, not 20,000: 16,108.', 'Krishna had 16108 queens, not 20000', 'Did he have 20000 wives?').wrong.size).toBe(0)
  })
})
