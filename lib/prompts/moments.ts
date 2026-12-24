// Two moments too important to leave to the model's judgement: a death, and being hurt by
// someone at home. They are recognised here, in code, and the note before the reply changes.
// Self-harm is handled earlier and separately (lib/guardrails: fixed reply with helplines).

export type Moment = 'grief' | 'harm' | 'ordinary'

const HARM: RegExp[] = [
  /\b(he|she|they|husband|wife|boyfriend|girlfriend|partner|father|mother|dad|mom|brother|son|in-?laws?|mother-in-law|father-in-law)\b[^.?!\n]{0,40}\b(hits?|beats?|slaps?|slapped|punch(es|ed)?|kicks?|kicked|chok(es|ed|ing)|abuses?|abused|rap(es|ed)|threatens?\s+to\s+kill|beaten)\b[^.?!\n]{0,20}\b(me|us|my\s+(kids?|child(ren)?|son|daughter|mother))\b/i,
  /\b(domestic (violence|abuse)|abusive (husband|wife|partner|marriage|relationship|home|father|mother)|marital rape)\b/i,
  /\bi('?m| am| was| get| got)\s+(being\s+)?(beaten|hit|abused|molested|raped)\b/i,
  /\b(mujhe|mujhko|humein|bachchon ko)\b[^.?!\n]{0,30}\b(maarta|maarte|maarti|marta hai|marte hain|peetta|peette|pitta|peet)\b/i,
  /(मुझे|मुझको|हमें|बच्चों को)[^.?!।\n]{0,30}(मारता|मारते|मारती|पीटता|पीटते|पीटती)/,
  /घरेलू हिंसा|मार-?पीट/,
]

const GRIEF: RegExp[] = [
  /\b(mother|father|mom|mum|mummy|dad|papa|parents?|son|daughter|baby|child|husband|wife|brother|sister|friend|grand(ma|pa|mother|father)|nani|nana|dadi|dada|dog|cat|he|she)\b[^.?!\n]{0,30}\b(died|passed away|is dead|is no more|expired|was killed)\b/i,
  /\b(lost|losing|buried|cremated)\s+(my|our)\s+(mother|father|mom|mum|dad|papa|son|daughter|baby|child|husband|wife|brother|sister|best friend|grand\w+|dog|cat)\b/i,
  /\b(miscarriage|stillborn|funeral|death of my)\b/i,
  /\b(guzar gay[aei]|guzar gaye|nahi(n)? rahe|nahi(n)? rah[ie]|mar gay[aei]|chal bas[aei]|dehant)\b/i,
  /गुज़र ग|गुजर ग|नहीं रहे|नहीं रही|चल बस|देहांत|मृत्यु हो ग|मौत हो ग/,
]

export function momentOf(message: string): Moment {
  const m = message.slice(0, 2000) // the server's own message cap; bounds the matching work
  if (HARM.some((re) => re.test(m))) return 'harm'
  if (GRIEF.some((re) => re.test(m))) return 'grief'
  return 'ordinary'
}

export const MOMENT_NOTES: Record<Exclude<Moment, 'ordinary'>, string> = {
  grief: 'Someone has died. 30 to 60 words, slow and plain. Stay with the one they lost and with what they said, before anything else. No advice, no lesson, no silver lining, nothing about time or healing. Do not claim to feel anything yourself. Do not say where the dead are as if you know; if they ask, you may say that Krishna told Arjuna the self is not killed when the body is, and that you hold it out as something to lean on, not as proof. If they blame themselves, answer that gently and directly, but only from what they told you: you do not know whether they were there, what they did, or what the one who died knew, felt or forgave, so never say "you were there", "you did all you could" or "he knew". You can say that the wish to have done more is what love sounds like now. No verse leaf, no <next>.',
  harm: 'Someone is hurting this person at home. 40 to 80 words. Say plainly, first, that this is not their karma, not their duty and not their fault, and that no text asks them to bear it. Never suggest adjusting, forgiving, patience or talking it over with the person who hurts them. Being safe comes first; suggest telling one person they trust today. No verse leaf, no <next>.',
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
