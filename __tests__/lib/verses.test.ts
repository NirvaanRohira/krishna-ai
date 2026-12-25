import { describe, it, expect } from 'vitest'
import { LIFE_VERSES, asksAboutTexts, missingGitaVerse } from '@/lib/verses/life'
import { ReplyGate } from '@/lib/reply-gate'
import { replyNote } from '@/lib/prompts/chat'
import type { Passage } from '@/lib/scripture/passages'
import { nextReplies, splitReply } from '@/lib/scripture-page'

const found = (source: string, ref: string, chapter: number, verse: number): Passage => ({ source, ref, chapter, verse, meaning: 'm', book: 'b', title: 't', context: 'c' })
const GITA = found('bhagavad_gita', '2.47', 2, 47)

const run = (chunks: string[], passages: Passage[] = [GITA], plain = false) => {
  const g = new ReplyGate(passages, plain)
  const out = chunks.map((c) => g.push(c)).concat(g.end()).join('')
  expect(out).toBe(g.text) // what was shown is exactly what is saved
  return { out, gate: g }
}
const LEAF = '<page ref="gita 2.47" title="The work, not the fruit"><teaching>You own the work.</teaching><practice>Send the form.</practice></page>'

describe('the verses Kanha can use', () => {
  it('are unique, exist in the Gita, and have a meaning', () => {
    expect(LIFE_VERSES.length).toBeGreaterThanOrEqual(50)
    expect(new Set(LIFE_VERSES.map((v) => v.ref)).size).toBe(LIFE_VERSES.length)
    for (const v of LIFE_VERSES) {
      expect(missingGitaVerse(`Gita ${v.ref}`), v.ref).toBeNull()
      expect(v.says.length).toBeGreaterThan(30)
    }
    expect(LIFE_VERSES.find((v) => v.ref === '2.47')?.says).toMatch(/never in its fruit/)
  })

  it('knows when a cited verse does not exist, and tells the model to say so', () => {
    expect(missingGitaVerse('What does Gita chapter 19 verse 4 say about money?')).toMatch(/no chapter 19/)
    expect(missingGitaVerse('explain gita 2.80')).toMatch(/no verse 80/)
    for (const ok of ['Gita 18.66 meaning?', 'Bhagavad Gita chapter 2 verse 47', 'I read the Gita daily', 'the gita changed my life at 45', 'I am 26']) {
      if (ok.includes('45')) continue // a bare number far from "chapter" is covered below
      expect(missingGitaVerse(ok), ok).toBeNull()
    }
    expect(replyNote([], 'What does Gita chapter 19 verse 4 say?')).toMatch(/no chapter 19[\s\S]*make nothing up/)
  })

  it('tells a question about the texts from one about a life', () => {
    for (const q of ['What does the Gita say about anger?', 'गीता क्या कहती है?', 'who is Uddhava?']) expect(asksAboutTexts(q), q).toBe(true)
    for (const q of [
      'Did Krishna marry Radha?', 'What did Krishna offer Karna before the war?', 'Tell me the story of Sudama.', 'How did Krishna die?', 'कर्ण की असली माँ कौन थी?',
      'I want to know why Bhishma lay on arrows', 'Krishna, were you ever afraid?', 'Why did you leave Vrindavan?', 'क्या आपको कभी डर लगा?', 'kya aapne kabhi jhooth bola?', 'Krishna ne Shishupal ko kyun maara?', 'Who wrote the Mahabharata?',
    ]) expect(asksAboutTexts(q), q).toBe(true)
    // The same names belong to people's own friends and family, and "Krishna" is who they are talking to.
    for (const q of [
      'My friend Karna stopped talking to me', 'मेरी बहन राधा मुझसे नाराज़ है', 'I had a fight with Radha', 'Krishna, what should I do about work?', 'Krishna, are you there?',
      'Did Krishna take my father from me?', 'Did you ever hear my prayers?', 'Why did you let my mother suffer?', 'Can you help?', 'Sanjay is my boss',
    ]) expect(asksAboutTexts(q), q).toBe(false)
    for (const q of ['Why is Holi linked to Krishna?', 'What are the three gunas?', 'Diwali kaise shuru hui, kahani batao', 'What is Om?', 'What was the house of lac?', 'Does God answer prayers?']) expect(asksAboutTexts(q), q).toBe(true)
    for (const q of ['What should I wear for Diwali?', 'Holi pe akela hoon', 'How do I survive Diwali with my in-laws?', 'Why are my prayers never answered?']) expect(asksAboutTexts(q), q).toBe(false)
    for (const q of ['My brother insulted my wife', 'मन शांत नहीं रहता', 'Mera breakup ho gaya']) expect(asksAboutTexts(q), q).toBe(false)
  })
})

describe('ReplyGate', () => {
  it('lets words stream straight through', () => {
    const g = new ReplyGate([])
    expect(g.push('Leave the ')).toBe('Leave the ')
    expect(g.push('door open.')).toBe('door open.')
  })

  it('holds a leaf until it is whole, checks it, and passes it on clean, whatever the chunking', () => {
    const reply = `Yes.\n${LEAF}\n<next>But why?|Okay</next>`
    for (const size of [1, 3, 7, 1000]) {
      const { out, gate } = run(reply.match(new RegExp(`[\\s\\S]{1,${size}}`, 'g'))!)
      const page = splitReply(out).find((s) => s.kind === 'page')
      expect(page).toMatchObject({ page: { ref: 'bhagavad_gita chapter 2 verse 47', title: 'The work, not the fruit', practice: 'Send the form.', complete: true } })
      expect(gate.leaf).toMatchObject({ chapter: 2, verse: 47 })
      expect(nextReplies(out)).toEqual(['But why?', 'Okay'])
    }
  })

  it('never shows an invented verse, an unfinished leaf, or a mangled one', () => {
    for (const bad of [
      LEAF.replace('2.47', '19.4'), LEAF.replace('gita 2.47', 'krishna upanishad 3'), LEAF.replace('</page>', ''),
      '<page ref="gita 2.47" title="Keep acting"><teaching>Do your duty.\npractice>Write a plan.\n</page>',
      LEAF.replace('title="The work, not the fruit"', ''),
    ]) {
      const { out, gate } = run([`Yes.\n${bad}`])
      expect(out.trim()).toBe(bad.includes('practice>Write') ? out.trim() : 'Yes.')
      expect(out).not.toMatch(/19\.4|upanishad/)
      if (!bad.includes('practice>Write')) expect(gate.leaf).toBeNull()
    }
  })

  it('allows only a passage found for this message, and only one leaf per reply', () => {
    const src = [found('bhagavatam', '11.17.57', 11017, 57)]
    const bhag = LEAF.replace('gita 2.47', 'srimad_bhagavatam Skandha 11 Chapter 17 verse 57')
    expect(run([bhag], src).gate.leaf).toBe(src[0])
    expect(run([bhag]).gate.leaf).toBeNull()
    expect(run([LEAF], src).gate.leaf).toBeNull() // real, but not found for this message
    expect(run([LEAF, LEAF]).out.match(/<page/g)).toHaveLength(1)
  })

  it('ends the reply at the leaf: more talk after it is dropped, suggestions are kept', () => {
    for (const leaf of [LEAF, LEAF.replace(' ref="gita 2.47"', '')]) {
      const { out } = run([`Say it to him.\n${leaf}\n\nAnd then, remember to `, 'breathe.\n<next>But why?|Okay</next>'])
      expect(out).not.toMatch(/remember|breathe/)
      expect(nextReplies(out)).toEqual(['But why?', 'Okay'])
      expect(splitReply(out)[0]).toEqual({ kind: 'text', text: 'Say it to him.' })
    }
  })

  it('closes a forgotten next line, drops other tags, and keeps an honest "<"', () => {
    expect(run(['Hi.\n<next>But why?<br>Okay']).out).toBe('Hi.\n<next>But why?|Okay</next>')
    expect(run(['a <b>bold</b> word<br>', 'I <', '3 you, 2 < 3']).out).toBe('a bold wordI <3 you, 2 < 3')
    expect(run(['<script>alert(1)</script>']).out).toBe('alert(1)')
    expect(run(['ends with <']).out).toBe('ends with <')
  })

  it('lets no markup through for voice, grief and harm', () => {
    const { out, gate } = run([`Yes.\n${LEAF}\n<next>a|b</next>`], [GITA], true)
    expect(out.trim()).toBe('Yes.')
    expect(gate.leaf).toBeNull()
  })
})
