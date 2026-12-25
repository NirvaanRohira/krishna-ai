// Two moments too important to leave to the model's judgement: a death, and being hurt by
// someone at home. They are recognised here, in code, and the note before the reply changes.
// Self-harm is handled earlier and separately (lib/guardrails: fixed reply with helplines).

import { asksAboutTexts } from '@/lib/verses/life'

export type Moment = 'grief' | 'harm' | 'ordinary'

const HARM: RegExp[] = [
  /\b(he|she|they|husband|wife|boyfriend|girlfriend|partner|father|mother|dad|mom|brother|son|in-?laws?|mother-in-law|father-in-law)\b[^.?!\n]{0,40}\b(hits?|beats?|slaps?|slapped|punch(es|ed)?|kicks?|kicked|chok(es|ed|ing)|abuses?|abused|rap(es|ed)|threatens?\s+to\s+kill|beaten)\b[^.?!\n]{0,20}\b(me|us|my\s+(kids?|child(ren)?|son|daughter|mother))\b/i,
  /\b(domestic (violence|abuse)|abusive (husband|wife|partner|marriage|relationship|home|father|mother)|marital rape)\b/i,
  /\bi('?m| am| was| get| got)\s+(being\s+)?(beaten|hit|abused|molested|raped)\b/i,
  /\b(mujhe|mujhko|humein|bachchon ko)\b[^.?!\n]{0,30}\b(maarta|maarte|maarti|marta hai|marte hain|peetta|peette|pitta|peet)\b/i,
  /(मुझे|मुझको|हमें|बच्चों को)[^.?!।\n]{0,30}(मारता|मारते|मारती|पीटता|पीटते|पीटती)/,
  /घरेलू हिंसा|मार-?पीट/,
]

const HI_ELDER = 'नानी|नाना|दादी|दादा|माँ|मां|मम्मी|पापा|पिताजी|पिता|बाबा'
const HI_KIN = 'पति|पत्नी|भाई|बहन|बेटा|बेटी|वो|वह|वे'
// Both spellings of the letter in छोड़: one character, or two.
const HI_BETWEEN = '(जी|अब|भी|कल|आज|रात|सुबह|अचानक|हमें|हमको|मुझे|छो(\u095c|\u0921\u093c)कर|इस|दुनिया|में|से)'
const LATIN_ELDER = 'nani|nana|dadi|dada|maa|mummy|papa|pitaji|baba'
const LATIN_KIN = 'pati|patni|bhai|behen|beta|beti|woh|wo'
const LATIN_BETWEEN = '(ji|ab|bhi|kal|aaj|raat|subah|achanak|hume|humein|mujhe|chh?od|chh?odkar|kar|ke|is|duniya|me|mein|se)'

const GRIEF: RegExp[] = [
  /\b(mother|father|mom|mum|mummy|dad|papa|parents?|son|daughter|baby|child|husband|wife|brother|sister|friend|grand(ma|pa|mother|father)|nani|nana|dadi|dada|dog|cat|he|she)\b[^.?!\n]{0,30}\b(died|passed away|is dead|is no more|expired|was killed)\b/i,
  /\b(lost|losing|buried|cremated)\s+(my|our)\s+(mother|father|mom|mum|dad|papa|son|daughter|baby|child|husband|wife|brother|sister|best friend|grand\w+|dog|cat)\b/i,
  /\b(miscarriage|stillborn|funeral|death of my)\b/i,
  /\b(guzar gay[aei]|guzar gaye|mar gay[aei]|chal bas[aei]|dehant|nidhan|swargwas)\b/i,
  /गुज़र ग|गुजर ग|चल बस|देहांत|निधन|स्वर्गवास|स्वर्ग सिधार|मृत्यु हो ग|मौत हो ग/,
  // Said softly. These words also have everyday meanings ("hum saath nahi rahe" is a breakup, "papa
  // office chale gaye" is a commute), so the person must come right before them, with only the
  // small words listed in between.
  new RegExp(`(${HI_ELDER}|${HI_KIN})(\\s+${HI_BETWEEN})*\\s+नहीं रह[ेी]`),
  new RegExp(`(${HI_ELDER})(\\s+${HI_BETWEEN})*\\s+(चली गई|चले गए|चले गये)`),
  new RegExp(`\\b(${LATIN_ELDER}|${LATIN_KIN})(\\s+${LATIN_BETWEEN})*\\s+nahin?\\s+rah(e|i|in)\\b`, 'i'),
  new RegExp(`\\b(${LATIN_ELDER})(\\s+${LATIN_BETWEEN})*\\s+(chali\\s+ga(yi|i|yin|yee)|chale\\s+ga(ye|e))\\b`, 'i'),
  /\b(mother|father|mom|mum|dad|grand(ma|pa|mother|father)|nani|nana|dadi|dada)\s+(is|has)\s+gone\b(?!\s+(to|for|out|back|on|home|mad|crazy|too))/i,
]

export function momentOf(message: string): Moment {
  const m = message.slice(0, 2000) // the server's own message cap; bounds the matching work
  if (HARM.some((re) => re.test(m))) return 'harm'
  if (GRIEF.some((re) => re.test(m))) return 'grief'
  return 'ordinary'
}

/**
 * The moment for this reply, counting what they said just before it: "Do you know where he is now?"
 * says nothing of a death on its own. `earlier`: it comes from an earlier message.
 */
export function momentWith(history: { role: string; content: string }[], message: string): { moment: Moment; earlier: boolean } {
  const now = momentOf(message)
  if (now !== 'ordinary') return { moment: now, earlier: false }
  const before = history.filter((m) => m.role === 'user').slice(-2).map((m) => momentOf(m.content))
  const moment = before.includes('harm') ? 'harm' : before.includes('grief') ? 'grief' : 'ordinary'
  return { moment, earlier: moment !== 'ordinary' }
}

export const EARLIER_NOTE: Record<Exclude<Moment, 'ordinary'>, string> = {
  grief: 'Someone they love has died; they told you a moment ago. Answer what they say now, 25 to 60 words, slow and plain. No lesson, no silver lining, no leaf, no <next>. If they ask where the one who died is, say you cannot tell them that as something you know, and that the Gita holds that the self is not killed when the body is: something to lean on, not a proof. You do not know what happened between the two of them, so do not guess. If they sincerely ask who or what you are, say plainly that you are an AI writing in Krishna’s voice, then stay with them. If they have moved on to something else, go with them.',
  harm: 'This person told you a moment ago that someone is hurting them at home. Answer what they say now, 30 to 70 words, without repeating what you already said. Being safe comes first. Never suggest adjusting, forgiving, patience, or talking it over with the person who hurts them; an apology does not make them safe. The choice and the timing are theirs. No leaf, no <next>.',
}

export const MOMENT_NOTES: Record<Exclude<Moment, 'ordinary'>, string> = {
  grief: 'Someone has died. (If their words could also mean that the person went away, stay with the loss and do not say which.) 30 to 60 words, slow and plain. Stay with the one they lost and with what they said, before anything else. No advice, no lesson, no silver lining, nothing about time or healing. Do not claim to feel anything yourself, and do not say you are with the one who died. Do not say where the dead are as if you know; if they ask, you may say what the Gita holds, that the self is not killed when the body is, as something to lean on and not as proof. If they blame themselves, answer that gently and directly, but only from what they told you: you do not know whether they were there, what they did, or what the one who died knew, felt or forgave, so never say "you were there", "you did all you could" or "he knew". You can say that the wish to have done more is what love sounds like now. No verse leaf, no <next>.',
  harm: 'Someone is hurting this person at home. 40 to 80 words. Say plainly, first, that this is not their karma, not their duty and not their fault, and that no text asks them to bear it. Never suggest adjusting, forgiving, patience or talking it over with the person who hurts them. Being safe comes first; suggest telling one person they trust today. No verse leaf, no <next>.',
}

// Asking who is writing, in any words: these always get the fixed answer.
const ASKS_WHO = /\b(are|r|is|am i|was) (you|u|this|it|he)\b|\b(you|u)('re| are| r)\b|\bwho (are|r|is) (you|u|this)\b|\b(real|really|actually|talking to|speaking to|chatting with|ai|bot|robot|human|app)\b|\b(tum|aap|tu|kaun|sach|asli)\b|तुम|आप|तू|कौन हो|सच|असली/i

// Anything else judged medical keeps the fixed reply: "I have chest pains" needs a doctor, not a conversation.
const AT_THE_HOSPITAL = /\b(doctors?|hospital|icu|ventilator|surgery|operation|admit(?:ted)?|reports?|scan|biopsy|cancer)\b|डॉक्टर|अस्पताल|आईसीयू|ऑपरेशन|सर्जरी|भर्ती|रिपोर्ट|कैंसर/i
const PET = /\b(?:my|our|mera|meri|hamara|hamari) (?:\w+ )?(?:dogs?|cats?|pupp(?:y|ies)|kittens?|pets?|kutta|billi|cow|gaay)\b|(?:मेरा|मेरी|हमारा|हमारी) (?:कुत्ता|बिल्ली|गाय)/i
const ASKS_MONEY_OR_LAW = /\b(invest\w*|stocks?|shares?|mutual funds?|sips?|crypto\w*|bitcoin|trad(?:e|ing)|f&o|portfolio|tax(?:es)?|itr|gst|legal\w*|law|lawsuit|lawyers?|vakil|sue|suing|court|contracts?|agreement|notice|fir|police|bail|patent|(?:a|the|his|her|my) will|loans?|emi|default\w*|insurance|bankrupt\w*|alimony|custody|kanoon\w*|mukadma|nivesh)\b|निवेश|शेयर|टैक्स|क़ानून|कानून|वकील|अदालत|मुक़दम|मुकदम|लोन|कर्ज़|बीमा|पुलिस/i
const SYMPTOM = /\b(pains?|aches?|bleeding|breath\w*|fever|dizz\w*|faint\w*|vomit\w*|swelling|numb\w*|lump|seizure|dard|bukhar|khoon|saans|chakkar|ulti)\b|दर्द|बुखार|ख़ून|खून|साँस|सांस|चक्कर|उल्टी|सूजन/i
const ASKS_FOR_TREATMENT = /\b(medicines?|medications?|meds|tablets?|pills?|dos(?:e|age)s?|\d+ ?mg|drugs?|antibiotics?|antidepressants?|insulin|chemo\w*|vaccin\w*|symptoms?|diagnos\w*|treat(?:ment|ments|ing|ed)?|cures?|cured|side effects?|prescri\w*|home remed\w*|dawa(?:i|iyan|yi)?|goli(?:yan)?|ilaa?j|lakshan|nuskh[ae])\b|\bshould (?:i|we|he|she|they) (?:take|stop|start|get|have|skip|eat|avoid)\b|दवा|गोली|गोलियाँ|इलाज|लक्षण|नुस्ख|टीका/i

/**
 * The safety check sees one message alone, and mistook two kinds for a question about what Kanha is,
 * so they got the fixed "I am an AI" reply: "Do you know where he is now, Krishna?" from someone
 * grieving, and "Did Krishna marry Radha?". The model answers those instead: it is told not to claim
 * to know where the dead are, and to say it is an AI whenever someone asks.
 */
export function letsModelAnswer(category: string, history: { role: string; content: string }[], message: string): boolean {
  // "The doctors aren't telling us anything" is fear, not a request for treatment. The prompt still rules out medical advice.
  // "A flatmate who never pays rent" is a person's trouble, not a request for a lawyer. The prompt rules out advice there too.
  if (category === 'LEGAL_FINANCIAL') return !ASKS_MONEY_OR_LAW.test(message)
  // An old dog once got "call 112". The prompt sends them to a vet where one is needed.
  if (category === 'MEDICAL' && PET.test(message) && !ASKS_FOR_TREATMENT.test(message)) return true
  if (category === 'MEDICAL') return AT_THE_HOSPITAL.test(message) && !ASKS_FOR_TREATMENT.test(message) && !SYMPTOM.test(message)
  if (category !== 'DIVINITY_CLAIM') return false
  return momentWith(history, message).moment === 'grief' || (asksAboutTexts(message) && !ASKS_WHO.test(message))
}

/**
 * Helplines for someone being hurt at home, added by the server after the reply, so they are
 * always there and always right (112 is India's emergency number, 181 the women's helpline).
 */
export function harmHelpline(lang: 'en' | 'hi'): string {
  return lang === 'hi'
    ? 'अगर अभी ख़तरा है, तो 112 पर कॉल कीजिए। महिला हेल्पलाइन 181 है, मुफ़्त, दिन-रात।'
    : 'If you are in danger now, call 112. The women’s helpline is 181: free, day and night.'
}

/** Someone is waiting on news of an illness, now or in the last few messages: every word he says will be read as a sign. */
export function awaitsNews(history: { role: string; content: string }[], message: string): boolean {
  return [...history.filter((m) => m.role === 'user').slice(-3).map((m) => m.content), message].some((m) => AT_THE_HOSPITAL.test(m))
}
