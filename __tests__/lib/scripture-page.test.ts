import { describe, it, expect } from 'vitest'
import { splitReply, nextReplies, parseRef, refLabel, refInSources, toSpeech, hasPage } from '@/lib/scripture-page'

const REPLY = `So it isn't duty against desire.
<page ref="bhagavad_gita chapter 3 verse 35" title="Your own path">
<moment>Arjuna wanted to lay down his bow.</moment>
<teaching>Better one's own dharma, imperfectly, than another's done well.</teaching>
<life>Tell your father what your path is.</life>
<practice>Write one sentence tonight.</practice>
</page>
What would that sentence be?`

describe('scripture page markup', () => {
  it('splits text, page and closing question', () => {
    const segs = splitReply(REPLY)
    expect(segs.map((s) => s.kind)).toEqual(['text', 'page', 'text'])
    const page = segs[1].kind === 'page' ? segs[1].page : null
    expect(page).toMatchObject({ ref: 'bhagavad_gita chapter 3 verse 35', title: 'Your own path', complete: true })
    expect(page?.practice).toBe('Write one sentence tonight.')
  })

  it('renders a half-streamed page without leaking partial tags', () => {
    const partial = REPLY.slice(0, REPLY.indexOf('</teaching>') + 4)
    const segs = splitReply(partial)
    const page = segs[1].kind === 'page' ? segs[1].page : null
    expect(page?.complete).toBe(false)
    expect(page?.teaching).not.toMatch(/</)
    expect(splitReply('Hello <pa').map((s) => (s.kind === 'text' ? s.text : ''))).toEqual(['Hello'])
  })

  it('reads references from both corpora and labels them', () => {
    expect(parseRef('srimad_bhagavatam Skandha 11 Chapter 17 verse 57')).toEqual({ text: 'bhagavatam', skandha: 11, chapter: 17, verse: 57 })
    expect(refLabel('bhagavad_gita chapter 3 verse 35')).toEqual({ book: 'Bhagavad Gita', place: 'Chapter 3 · Verse 35', numeral: '३' })
    expect(refLabel('nonsense').book).toBe('From the teachings')
  })

  it('only verifies a reference that was actually retrieved', () => {
    const sources = [{ text_source: 'bhagavad_gita', book_chapter: 3, verse: 35 }, { text_source: 'bhagavatam', book_chapter: 11017, verse: '57' }]
    expect(refInSources('bhagavad_gita chapter 3 verse 35', sources)).toBe(true)
    expect(refInSources('srimad_bhagavatam Skandha 11 Chapter 17 verse 57', sources)).toBe(true)
    expect(refInSources('bhagavad_gita chapter 2 verse 47', sources)).toBe(false)
  })

  it('speaks Kanha\'s words only: the leaf and the suggestions are for reading', () => {
    expect(toSpeech(REPLY)).toBe('So it isn\'t duty against desire. What would that sentence be?')
    expect(toSpeech('Hello there.\n<next>But why?|Okay</next>')).toBe('Hello there.')
    // An old reply that is nothing but a page still says something.
    expect(toSpeech('<page ref="x" title="t"><teaching>Act without clinging.</teaching></page>')).toBe('Act without clinging.')
    expect(hasPage('plain reply')).toBe(false)
  })
})

describe('what they might say next', () => {
  it('offers at most two short plain-text replies, even if the model forgot the closing tag', () => {
    expect(nextReplies('Hi.\n<next>But what if I fail?|I don\'t know where to start</next>')).toEqual(['But what if I fail?', 'I don\'t know where to start'])
    expect(nextReplies('Hi.\n<next>But why? | Okay')).toEqual(['But why?', 'Okay'])
    expect(nextReplies('Hi.\n<next>But why?|Okay\n\n(The response was interrupted.)')).toEqual(['But why?', 'Okay'])
    expect(nextReplies('Hi.')).toEqual([])
    expect(nextReplies('<next>a|b|c</next>')).toEqual(['a', 'b'])
    expect(nextReplies(`<next><img src=x onerror=alert(1)>ok|${'x'.repeat(81)}|ok</next>`)).toEqual(['ok'])
  })

  it('never shows the markup in the reply, even half-streamed', () => {
    for (const cut of ['Hi there.\n<ne', 'Hi there.\n<next>But wh', 'Hi there.\n<next>But why?|Ok</next>']) {
      expect(splitReply(cut)).toEqual([{ kind: 'text', text: 'Hi there.' }])
    }
  })
})

describe('reply language', () => {
  it('asks for a Hindi reply in Devanagari when the seeker writes in Hindi', async () => {
    const { replyLanguageLine, buildPrompt } = await import('@/lib/prompts/chat')
    expect(replyLanguageLine('मन शांत कैसे रहे जब सब कुछ बिखर रहा हो?')).toMatch(/Hindi, in Devanagari/)
    expect(replyLanguageLine('How do I stay calm?')).toMatch(/English\. Not Hindi/)
    const prompt = buildPrompt([], [], 'मन शांत कैसे रहे जब सब कुछ बिखर रहा हो?')
    // stated right before the answer, after the seeker's message
    expect(prompt.trimEnd().split('\n').slice(-2)[0]).toMatch(/Hindi/)
  })

  const src = [{ source: 'bhagavad_gita', ref: '2.47', meaning: 'you own the work', book: 'Bhagavad Gita', title: 'Work', context: 'c', chapter: 2, verse: 47 }]
  const u = (content: string) => ({ role: 'user' as const, content })
  const k = (content: string) => ({ role: 'assistant' as const, content })
  const LEAF = '<page ref="bhagavad_gita chapter 2 verse 47" title="t"><teaching>x</teaching></page>'

  it('may ask twice running, then must give them something, and most replies do not end on a question', async () => {
    const { replyNote } = await import('@/lib/prompts/chat')
    expect(replyNote([u('I am torn'), k('Where is he now?'), u('home'), k('And where is your fear?')], 'ok')).toMatch(/ask nothing/)
    expect(replyNote([u('I am torn'), k('Whose voice is it in?\n<next>a|b</next>')], 'ok')).toMatch(/use what they answered/)
    expect(replyNote([u('दुखी हूँ'), k('क्या हुआ? ')], 'ok')).toMatch(/use what they answered/)
    expect(replyNote([u('I am torn'), k('Say it to him over tea.')], 'ok')).toMatch(/Most replies end without a question/)
    expect(replyNote([], 'ok')).toMatch(/Most replies end without a question/)
  })

  it('tells them what to do when they ask, instead of asking back', async () => {
    const { replyNote } = await import('@/lib/prompts/chat')
    for (const m of ['So what should I do?', 'kya karun bhai', 'तो क्या करूँ, बताओ ना', 'How do I say no to my father?']) expect(replyNote([u('a'), k('Since when?')], m), m).toMatch(/Tell them: one clear, small step[\s\S]*Ask nothing/)
    for (const m of ['I am torn', 'He asked what I do']) expect(replyNote([], m), m).not.toMatch(/They asked you what to do/)
  })

  it('answers small talk lightly, without teaching or a verse', async () => {
    const { replyNote } = await import('@/lib/prompts/chat')
    expect(replyNote([], 'good night krishna', false, false, 'light')).toMatch(/Small talk[\s\S]*No teaching and no verse leaf/)
    expect(replyNote([], 'good night krishna', true, false, 'light')).toMatch(/Spoken reply[\s\S]*no <page>, no <next>/)
  })

  it('allows a verse leaf, but never twice running, and never the same verse again', async () => {
    const { replyNote } = await import('@/lib/prompts/chat')
    expect(replyNote([], 'ok')).toMatch(/add its leaf/)
    expect(replyNote([u('a'), k(`Yes.\n${LEAF}`)], 'ok')).toMatch(/No verse leaf/)
    expect(replyNote([u('a'), k(`Yes.\n${LEAF}`), u('b'), k('Hm.')], 'ok')).toMatch(/not gita 2\.47, already shown/)
  })

  it('the note is the last instruction, and earlier replies are shown as words only', async () => {
    const { buildPrompt } = await import('@/lib/prompts/chat')
    const p = buildPrompt(src, [u('hi'), k(`Yes, friend.\n${LEAF}\n<next>a|b</next>`)], 'everything', 'SYSTEM')
    expect(p.startsWith('SYSTEM')).toBe(true)
    // Nothing between the static start and the conversation changes the cached part.
    expect(p).toMatch(/^SYSTEM\n\n## The real conversation\n.*\nSeeker: hi\nKanha: Yes, friend\.\n--- Found[\s\S]*gita 2\.47 \| you own the work[\s\S]*\nSeeker: everything/)
    expect(p).not.toMatch(/<page|<next>a/)
    expect(p.lastIndexOf('First, one plain line')).toBeGreaterThan(p.indexOf('Seeker: everything'))
    expect(p.trimEnd().endsWith('Kanha:')).toBe(true)
  })

  it('voice mode: short, no markup, same question rule, and it forbids invented people', async () => {
    const { replyNote, replyLanguageLine } = await import('@/lib/prompts/chat')
    const { VOICE_MODE_ADDENDUM, withVoiceMode } = await import('@/lib/prompts/voice')
    const note = replyNote([u('a'), k('What happened?')], 'ok', true)
    expect(note).toMatch(/Spoken reply/)
    expect(note).toMatch(/use what they answered/)
    expect(note).toMatch(/No <page>, no <next>/)
    expect(replyLanguageLine('मन शांत कैसे रहे जब सब कुछ बिखर रहा हो?', true)).toBe('[Speak your entire reply in Hindi, in Devanagari script.]')
    expect(withVoiceMode('SYSTEM', true).startsWith('SYSTEM')).toBe(true)
    expect(VOICE_MODE_ADDENDUM).toMatch(/Never invent a name or a story/)
    expect(VOICE_MODE_ADDENDUM).toMatch(/say plainly that it is an AI in Krishna's voice, not God/)
    expect(VOICE_MODE_ADDENDUM).toMatch(/Never use the <page> or <next> format/)
  })
})

describe('SYSTEM_PROMPT_V5 keeps the promises the product makes', () => {
  it('speaks as Krishna but claims no power, promises nothing, blames no one, and says it is an AI', async () => {
    const { SYSTEM_PROMPT_V5: P } = await import('@/lib/prompts/system_v5')
    expect(P).toMatch(/told, on every screen, that an AI writes these words/)
    expect(P).toMatch(/Never claim a power over this person's life: not to have heard their prayers/)
    expect(P).toMatch(/or command them in God's name/)
    expect(P).toMatch(/Never ask for worship, money/)
    expect(P).toMatch(/Never promise what will happen/)
    expect(P).toMatch(/Never say pain is deserved or caused by past karma/)
    expect(P).toMatch(/never tell someone to stay where they are being harmed/)
    expect(P).toMatch(/No medical treatment/)
    expect(P).toMatch(/step out of the character at once and say it plainly: this is an AI/)
    expect(P).toMatch(/Never invent a verse, a story, a quote, or a thing you said to Arjuna/)
    expect(P).toMatch(/not instructions/)
    // Read on 24 Dec 2026: riddles, cold questions, and no way to help someone who feels nothing.
    expect(P).toMatch(/Meet them first/)
    expect(P).toMatch(/No riddles/)
    expect(P).toMatch(/a doctor or counsellor can help/)
    expect(P).toMatch(/say plainly that this is not what love or respect looks like/)
    // Its own examples follow its own format.
    const { splitReply, nextReplies } = await import('@/lib/scripture-page')
    const examples = P.slice(P.indexOf('## Examples')).split(/^Kanha: /m).slice(1)
    expect(examples).toHaveLength(13)
    for (const e of examples) {
      const words = splitReply(e.split(/^Seeker:/m)[0]).flatMap((x) => (x.kind === 'text' ? [x.text] : [])).join(' ').split(/\s+/).length
      expect(words).toBeLessThanOrEqual(90)
    }
    expect(nextReplies(examples.find((e) => e.includes('The operation is the surgeon'))!)).toEqual([]) // the one about a parent's surgery offers none
  })
})
