// Where a reply starts to speak about the books. Everything from there on is held back and checked
// against the library before anyone sees it (lib/check/settle.ts). Noticing too much only costs a
// check; noticing too little lets a wrong story through, so these lists lean wide.

import { libraryName } from '@/lib/scripture/names'

const NAMES = /\b(gita|geeta|bhagav\w*|bhagwat|mahabharat\w*|ramayan\w*|upanishad\w*|purana?s?|vedas?|vedanta|yoga sutras?|patanjali|scriptures?|verses?|chapter|sh?loka?s?|arjuna?|radha|karn|draupadi|bhishma?|kunti|gandhari|duryodhana?|yudhishthira?|bhima?|nakula|sahadeva?|abhimanyu|ashwatthama|drona?|dronacharya|ekalavya|eklavya|shishupala?|shakuni|vidura?|sudama|uddhava?|yashoda|nanda?|devaki|vasudeva?|balaram\w*|rukmini|satyabhama|kamsa?|kansa?|jarasandha?|putana|indra|brahma|shiva|vishnu|rama?|sita|hanuman|narada?|prahlada?|dhruva?|kaliya|nachiketa|yama|sanjaya?|dhritarashtra|vyasa?|pandavas?|kauravas?|gopis?|govardhan\w*|gokul\w*|vrindavan\w*|mathura|dwarka|kurukshetra|hastinapur\w*|butter|makhan|flute|bansuri|chariot|charioteer|rath|conch\w*|dharma|karma|moksha|atman|avatar\w*)\b/i
const NAMES_HI = /गीता|भागवत|महाभारत|रामायण|उपनिषद|पुराण|वेद|योग सूत्र|पतंजलि|शास्त्र|श्लोक|अध्याय|अर्जुन|राधा|कर्ण|द्रौपदी|भीष्म|कुंती|कुन्ती|गांधारी|दुर्योधन|युधिष्ठिर|भीम|नकुल|सहदेव|अभिमन्यु|अश्वत्थामा|द्रोण|एकलव्य|शिशुपाल|शकुनि|विदुर|सुदामा|उद्धव|यशोदा|नंद बाबा|देवकी|वसुदेव|बलराम|रुक्मिणी|सत्यभामा|कंस|जरासंध|पूतना|इंद्र|इन्द्र|ब्रह्मा|शिव|विष्णु|राम|सीता|हनुमान|नारद|प्रह्लाद|ध्रुव|कालिय|नचिकेता|यमराज|संजय|धृतराष्ट्र|व्यास|पांडव|पाण्डव|कौरव|गोपी|गोपियाँ|गोवर्धन|गोकुल|वृंदावन|वृन्दावन|मथुरा|द्वारका|कुरुक्षेत्र|हस्तिनापुर|माखन|मक्खन|बाँसुरी|बांसुरी|रथ|सारथी|शंख|धर्म|कर्म|मोक्ष|आत्मा|अवतार|परीक्षित|सुभद्रा|घटोत्कच|शिखंडी|जयद्रथ|बर्बरीक|खाटू|परशुराम|नरकासुर|भौमासुर|गांडीव|गाण्डीव|उलूपी|शल्य|कृपाचार्य|सात्यकि|कृतवर्मा|शांतनु|सत्यवती|पांडु|पाण्डु|माद्री|रोहिणी|प्रद्युम्न|अनिरुद्ध|सांब|कल्कि|कलियुग|यादव|यमुना|इंद्रप्रस्थ|दुःशासन|दुशासन|विराट|रावण|लक्ष्मण|अयोध्या|वाल्मीकि|दुर्वासा|अक्रूर|गरुड़|शेषनाग|योगमाया|हिरण्यकशिपु|नरसिंह|वामन|गजेंद्र|शौनक|शुकदेव|मार्कंडेय|मैत्रेय|परमात्मा/

// He speaks as Krishna, so any "I did", "I told", "my mother" is a claim about Krishna's life.
const HIS_LIFE = /\bI (?:\w+ly |never |once |too |also |only |even )?(?:was|had|did(?:n['’]t)?|told|said|asked|stole|sat|stood|held|left|sent|went|gave|took|saw|knew|drove|fought|ran|let|chose|wept|spoke|taught|made|broke|came|kept|ate|swore|became|\w{3,}ed)\b|\bmy (?:mother|father|brother|sister|friend|friends|cousin|uncle|wife|wives|queens?|village|people|childhood|army|birth|death|flute|cows?)\b/i
const HIS_LIFE_HI = /मैंने|मैं(?: \S+){0,8} (?:था|गया|आया|हुआ|रहा|बैठा|चला)(?=[\s।,.!?]|$)|मेर[ीे] (?:माँ|मां|पिता|भाई|बहन|मित्र|सखा|दोस्त|पत्नी|रानी|सेना)|मुझे(?: \S+){0,6} (?:था|थी|थे|दिया|कहा)/
const HIS_LIFE_LATIN = /\b(?:maine|mai ne|main ne)\b|\bmain\b(?: \S+){0,8} (?:tha|gaya|aaya|hua|raha|baitha|chala)\b|\bmer[ie] (?:maa|ma|pita|bhai|behen|mitra|sakha|dost|patni|sena)\b|\bmujhe\b(?: \S+){0,6} (?:tha|thi|the|diya|kaha)\b/i
const LEAF = /<page\b/i
const VERSE = /\b\d{1,2}\.\d{1,3}\b/

const NEXT = /<next>[\s\S]*?(?:<\/next>|$)/gi

// Words written with a capital that name nobody in a story.
const ORDINARY = /^(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day$|^(?:January|February|March|April|May|June|July|August|September|October|November|December|Instagram|WhatsApp|Whatsapp|Google|YouTube|Facebook|Netflix|India|Indian|Hindi|English|Hinglish|Diwali|Holi|Monday)$/
/** A name in the middle of a sentence that they never used themselves: who is he telling them about? */
const strangeName = (text: string, theirs: string): boolean =>
  [...text.matchAll(/(?<=[a-z,;] )[A-Z][a-z]{2,}\b/g)].some(([w]) => !ORDINARY.test(w) && !theirs.toLowerCase().includes(w.toLowerCase()))

/** Does this piece of a reply say anything about the books, their people, or Krishna's own life? `theirs`: what was said before. */
export function mentionsBooks(text: string, theirs?: string): boolean {
  const t = text.replace(NEXT, ' ')
  if (libraryName(t) || (theirs !== undefined && strangeName(t, theirs))) return true
  return [NAMES, NAMES_HI, HIS_LIFE, HIS_LIFE_HI, HIS_LIFE_LATIN, LEAF, VERSE].some((re) => re.test(t))
}

const BOOK = 'gita|bhagavatam|mahabharata|ramayana|upanishads?|scriptures?|puranas?|epic|books?|texts?|stories|story|tellings?|verses?'
const DENIES = new RegExp(`\\b(?:${BOOK})\\b[^.?!]{0,30}\\b(?:never|nowhere|do(?:es)? not|do(?:es)?n['’]t|did not|didn['’]t|have no|has no|gives? no|(?:says?|tells?|gives?) nothing|silent)\\b|\\bit (?:says|tells|gives|names) (?:nothing|no|none)\\b|\\b(?:no|not one|not a single) (?:\\w+ )?(?:${BOOK})\\b`, 'i')
const DENIES_HI = /(?:गीता|भागवत|महाभारत|उपनिषद|ग्रंथ|ग्रन्थ|किताब|शास्त्र|पुराण|श्लोक)[^।?!]{0,60}नहीं[^।?!]{0,15}(?:कह|बता|लिख|मिल|ज़िक्र|जिक्र|आता|आती)/
const DENIES_LATIN = /\b(?:gita|bhagavatam|bhagwat|mahabharata?|upanishad|granth\w*|kitab\w*|shastra\w*|puran\w*|shlok\w*)\b[^.?!]{0,60}\bnahi\b[^.?!]{0,15}\b(?:keh|kah|bata|likh|mil|zikr|aata|aati)|\b(?:gita|bhagavatam|bhagwat|mahabharata?|upanishad|granth\w*|kitab\w*|shastra\w*|puran\w*)\b (?:mein|me|main) nahi\b/i
// What he himself has or knows is no claim about the books.
const HIS_OWN = /\bI (?:have|know|carry|hold)\b|\bI am not certain\b|\bhere\b|mere paas|mujhe|मेरे पास|मुझे/i

/** "The books never say …": a claim that is easily made and hard to know. */
export const saysBooksDoNot = (text: string): boolean =>
  (DENIES.test(text) || DENIES_HI.test(text) || DENIES_LATIN.test(text)) && !HIS_OWN.test(text)

// "Good night, Krishna" says his name to him. It is no question about the books.
const TO_HIM = /\b(?:(?:hey?|hare|jai|shri|shree|sri|lord) )*(?:krishna|kanha|kanhaiya|kishan)(?: ?ji)?\b|(?:हे |जय |श्री |हरे )*(?:कृष्ण|कृष्णा|कान्हा|कन्हैया)(?: ?जी)?/gi

/** The person's own message names the books or someone in them (other than Krishna, whom they are talking to). */
export const namesBooks = (message: string): boolean => {
  const m = message.replace(TO_HIM, ' ')
  return NAMES.test(m) || NAMES_HI.test(m) || libraryName(m)
}

const END = /[.!?।\n]["”’')\]]*(?=\s|<|$)/g

/** The end of the last whole sentence in `text`, or 0. The very end counts only when nothing can follow. */
function lastEnd(text: string): number {
  let at = 0
  for (const m of text.matchAll(END)) {
    const end = m.index + m[0].length
    if (end < text.length || m[0].includes('\n')) at = end
  }
  return at
}

export const sentences = (text: string): string[] => {
  const out: string[] = []
  let from = 0
  for (const m of text.matchAll(END)) { out.push(text.slice(from, m.index + m[0].length)); from = m.index + m[0].length }
  if (from < text.length) out.push(text.slice(from))
  return out
}

/**
 * Splits what has arrived so far: `free` is whole sentences that say nothing about the books and may be
 * shown, `rest` still waits, and `holding` is true once a sentence about the books has begun.
 */
export function release(text: string, done = false, theirs?: string): { free: string; rest: string; holding: boolean } {
  const upTo = done ? text.length : lastEnd(text)
  let free = ''
  for (const s of sentences(text.slice(0, upTo))) {
    if (mentionsBooks(s, theirs)) return { free, rest: text.slice(free.length), holding: true }
    free += s
  }
  return { free, rest: text.slice(free.length), holding: false }
}
