// The two judgements a spoken conversation needs, kept free of browser code so they can be tested:
// has the person finished their turn, and is what the mic heard them, or Kanha's own voice?
// The Android app has the same rules in mobile/android/core (TurnTaking.kt).

/** After the recogniser has settled a phrase (it has already waited out a short silence itself). */
export const SETTLED_MS = 700
/** While the last words are still a guess, so a breath mid-sentence isn't taken for the end. */
export const UNSETTLED_MS = 1200
/** After "and", "because", "lekin", "um"…: they are plainly still thinking. */
export const UNFINISHED_MS = 2200

const words = (text: string): string[] => text.toLowerCase().normalize('NFC').match(/[\p{L}\p{M}\p{N}']+/gu) ?? []

// Words that nobody ends a thought on, in English, Hinglish and Hindi.
const UNFINISHED = new Set((
  'and but because so or if when that the a an to of with my is was i um uh umm uhh hmm er like ' +
  'aur lekin magar par kyunki kyonki ki ke ka agar toh jab matlab ya mera meri mere ' +
  'और लेकिन मगर पर क्योंकि कि के का की अगर तो जब मतलब या मेरा मेरी मेरे'
).split(' '))

/** True when the last word shows there is more to come. */
export function isUnfinished(text: string): boolean {
  const last = words(text).at(-1)
  return last !== undefined && UNFINISHED.has(last)
}

/** How long to wait in silence before taking the turn as finished. */
export function endOfTurnMs(text: string, settled: boolean): number {
  if (isUnfinished(text)) return UNFINISHED_MS
  return settled ? SETTLED_MS : UNSETTLED_MS
}

// Said while listening, not to take the floor.
const NODS = new Set('yes yeah yep ok okay hmm mm mhm right haan han ha ji hanji achha acha accha theek thik sahi हाँ हां जी अच्छा ठीक सही हम्म ओके'.split(' '))
// One of these is enough to stop him.
const HALT = new Set('stop wait ruko rukiye ruk bas suno suniye रुको रुकिए रुक बस सुनो सुनिए'.split(' '))

const DEVANAGARI = /\p{Script=Devanagari}/u

/** Words in `heard` that he has not just said himself. */
function ownWords(heard: string, spoken: string): string[] {
  const his = new Set(words(spoken))
  return words(heard).filter((w) => !his.has(w))
}

/** Mostly his own words coming back through the speaker. */
export function isEcho(heard: string, spoken: string): boolean {
  const all = words(heard)
  return all.length > 0 && ownWords(heard, spoken).length / all.length < 0.5
}

/**
 * Should these words, heard while he is speaking, stop him? Not for his own echo, nor for a "haan"
 * or "okay" that only shows someone is listening. When his words and the recogniser use different
 * scripts an echo can't be recognised by its words, so more of them are needed.
 */
export function takesTheFloor(heard: string, spoken: string): boolean {
  const own = ownWords(heard, spoken).filter((w) => !NODS.has(w))
  if (own.some((w) => HALT.has(w))) return true
  if (isEcho(heard, spoken)) return false
  const sameScript = !spoken || DEVANAGARI.test(spoken) === DEVANAGARI.test(heard)
  return own.length >= (sameScript ? 2 : 4)
}
