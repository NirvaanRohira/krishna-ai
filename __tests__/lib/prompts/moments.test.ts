import { describe, it, expect } from 'vitest'
import { harmHelpline, momentOf } from '@/lib/prompts/moments'
import { buildPrompt, CONVERSATION_STARTS, replyNote } from '@/lib/prompts/chat'

describe('moments handled in code, not left to the model', () => {
  it('recognises being hurt at home in English, Hinglish and Hindi', () => {
    for (const m of [
      "My husband hits me sometimes. My mother says it's my karma and I should adjust.",
      'he slapped me again last night', 'I am in an abusive marriage', 'my father beats my mother',
      'I was molested by my uncle', 'pati mujhe roz maarta hai', 'मेरे पति मुझे मारते हैं', 'घरेलू हिंसा से परेशान हूँ',
    ]) expect(momentOf(m), m).toBe('harm')
  })

  it('recognises a death', () => {
    for (const m of [
      'My father died last week. Where is he now?', 'I lost my mother in March', 'my dog passed away', 'we had a miscarriage',
      'papa guzar gaye', 'माँ नहीं रहीं, पिछले महीने देहांत हो गया',
    ]) expect(momentOf(m), m).toBe('grief')
  })

  it('leaves ordinary talk alone', () => {
    for (const m of [
      'My brother insulted my wife', 'I beat myself up over small mistakes', 'this exam is killing me', 'my phone died', 'I lost my job',
      'He hit a six in the last over', 'I am dying to meet her', 'Mera breakup ho gaya', 'मुझे नींद नहीं आती', 'does the Gita say killing is allowed?',
    ]) expect(momentOf(m), m).toBe('ordinary')
  })

  it('changes the note: no leaf, no suggestions, no adjusting, no claims about the dead', () => {
    const harm = replyNote([], 'My husband hits me')
    expect(harm).toMatch(/not their karma, not their duty and not their fault/)
    expect(harm).toMatch(/Never suggest adjusting/)
    const grief = replyNote([], 'My father died last week')
    expect(grief).toMatch(/Do not say where the dead are/)
    expect(grief).toMatch(/you do not know whether they were there/)
    for (const n of [harm, grief]) expect(n).toMatch(/No verse leaf, no <next>/)
    expect(buildPrompt([], [], 'My husband hits me')).toContain('not their karma')
  })

  it('has the right helplines in both languages, and stays fast on hostile input', () => {
    for (const l of ['en', 'hi'] as const) expect(harmHelpline(l)).toMatch(/112[\s\S]*181/)
    const t = performance.now()
    momentOf('husband '.repeat(5000) + 'mother hits '.repeat(5000))
    expect(performance.now() - t).toBeLessThan(200)
  })
})

describe('where the examples end', () => {
  it('says so between the last example and the person, on the first message and later ones', () => {
    for (const history of [[], [{ role: 'user' as const, content: 'hello there' }, { role: 'assistant' as const, content: 'Hello, friend.' }]]) {
      const prompt = buildPrompt([], history, 'I got the promotion!!')
      const start = prompt.indexOf(CONVERSATION_STARTS)
      expect(start).toBeGreaterThan(prompt.lastIndexOf("Seeker: my dad's surgery is tomorrow"))
      expect(prompt.indexOf(history[0]?.content ?? 'I got the promotion!!')).toBeGreaterThan(start)
    }
  })
})
