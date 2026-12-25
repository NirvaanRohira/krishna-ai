import { libraryName } from '@/lib/scripture/names'
// The verses Kanha can reach for when someone brings their life: Bhagavad Gita, chosen for real
// situations, with what each one says in plain words. The meanings are our own, written against the
// Sanskrit in the corpus (no translation is copied; docs/CORPUS_LICENSES.md).
//
// They are part of the library Kanha searches (data/scripture, lib/scripture/search.ts), which reads
// their meanings from here.
//
// Adding one: check chapter and verse against krishna_corpus, say what the verse says (not what we
// wish it said), and keep it to one or two sentences. `for` is a hint for choosing, never shown.

export type LifeVerse = { ref: `${number}.${number}`; says: string; for: string }

export const LIFE_VERSES: LifeVerse[] = [
  { ref: '1.30', says: 'Arjuna, before the battle: my bow is slipping from my hand, my skin burns, I cannot stand still, my mind is spinning.', for: 'panic, anxiety in the body' },
  { ref: '2.3', says: 'Krishna to Arjuna: do not give in to this weakness, it does not suit you. Shake off this small faintness of heart and stand up.', for: 'losing nerve, self-doubt' },
  { ref: '2.7', says: 'Arjuna: I am confused about what is right, and weak with it. I am asking you, tell me clearly. I am your student.', for: 'needing help, asking for it' },
  { ref: '2.14', says: 'Heat and cold, pleasure and pain come and go. They do not last. Bear with them.', for: 'a hard stretch, waiting it out' },
  { ref: '2.20', says: 'The self is never born and never dies. It is not killed when the body is killed.', for: 'questions about death' },
  { ref: '2.22', says: 'As a person puts away worn clothes and takes new ones, the self leaves a worn body and takes another.', for: 'questions about death, ageing' },
  { ref: '2.38', says: 'Hold pleasure and pain, gain and loss, winning and losing alike, and then fight.', for: 'exams, contests, a third attempt' },
  { ref: '2.40', says: 'On this path no beginning is wasted and nothing is undone. Even a little of it saves you from great fear.', for: 'starting small, starting again' },
  { ref: '2.41', says: 'A settled mind has one aim. The thoughts of the unsettled branch without end.', for: 'indecision, too many options' },
  { ref: '2.47', says: 'You have a say in the work, never in its fruit. Do not work for the fruit, and do not hide in doing nothing.', for: 'fear of results, giving up' },
  { ref: '2.48', says: 'Do the work steadily and let go of clinging, the same in success and failure. That evenness is yoga.', for: 'success and failure, pressure' },
  { ref: '2.62', says: 'Keep turning a thing over in the mind and you grow tied to it. From the tie comes wanting, and from wanting comes anger.', for: 'replaying an insult, obsession, an ex' },
  { ref: '2.67', says: 'When the mind runs after the wandering senses, it carries off good sense the way wind carries a boat on water.', for: 'phone, scrolling, temptation' },
  { ref: '2.70', says: 'Rivers pour into the sea and the sea stays as it is. Peace comes to one whom desires enter that way, not to one who chases them.', for: 'wanting more, comparing' },
  { ref: '3.5', says: 'No one can stay even a moment without doing something. Everyone is made to act.', for: 'avoiding a decision' },
  { ref: '3.8', says: 'Do the work that is yours. Doing is better than not doing; you could not even keep the body going without it.', for: 'feeling stuck, no motivation' },
  { ref: '3.21', says: 'What a respected person does, others do. The standard they set, people follow.', for: 'parents, leaders, being watched' },
  { ref: '3.35', says: 'Better to live your own calling imperfectly than someone else’s well.', for: 'career, family expectations' },
  { ref: '3.37', says: 'It is desire, it is anger, always hungry, never full. Know this as the enemy here.', for: 'losing your temper, craving' },
  { ref: '4.34', says: 'Learn it by going humbly to those who know, by asking questions, and by being of use to them.', for: 'learning, finding a teacher' },
  { ref: '4.38', says: 'Nothing here cleans a person like understanding, and one finds it within oneself, in time.', for: 'impatience with oneself' },
  { ref: '5.10', says: 'One who acts and lets go of clinging is not stained, as a lotus leaf is not wet by water.', for: 'a bad workplace, politics around you' },
  { ref: '5.18', says: 'The wise see the same in a learned priest, a cow, an elephant, a dog, and one the world calls outcaste.', for: 'caste, being looked down on' },
  { ref: '5.22', says: 'Pleasures that come from contact have a beginning and an end, and they give birth to pain.', for: 'habits, addiction' },
  { ref: '5.23', says: 'One who can bear the push of desire and anger, here, while still in the body, is steady and is happy.', for: 'an urge, right now' },
  { ref: '6.5', says: 'Lift yourself by yourself; do not push yourself down. You are your own friend and your own enemy.', for: 'being harsh with oneself, shame' },
  { ref: '6.6', says: 'To one who has won it over, the mind is a friend. To one who has not, it behaves like an enemy.', for: 'negative self-talk' },
  { ref: '6.9', says: 'Finest is the one whose mind is even towards friend and foe, stranger, relative, the good and the bad.', for: 'family fights, taking sides' },
  { ref: '6.16', says: 'This is not for one who eats too much or nothing at all, who sleeps too much or stays awake.', for: 'burnout, overwork' },
  { ref: '6.17', says: 'For one measured in food and play, in work, in sleep and waking, yoga ends sorrow.', for: 'rest, sleep, balance' },
  { ref: '6.26', says: 'Wherever the restless mind wanders off to, bring it back from there.', for: 'cannot focus' },
  { ref: '6.34', says: 'Arjuna: the mind is restless, Krishna, wild and strong and stubborn. Holding it seems as hard as holding the wind.', for: 'overthinking' },
  { ref: '6.35', says: 'Krishna answers: no doubt, the mind is hard to hold. But by practice and by letting go, it can be held.', for: 'overthinking, trying and failing' },
  { ref: '6.40', says: 'Neither here nor hereafter is such a person lost. No one who does good comes to a bad end.', for: 'feeling goodness was wasted' },
  { ref: '9.26', says: 'A leaf, a flower, a fruit, water: whatever is offered with love, Krishna says, I accept.', for: 'feeling what you have is too little' },
  { ref: '9.27', says: 'Whatever you do, whatever you eat, give or go without, do it as an offering.', for: 'dull work, housework, caregiving' },
  { ref: '9.30', says: 'Even one who has behaved very badly, if he turns with his whole heart, is to be counted good, for he has resolved rightly.', for: 'guilt, a past mistake' },
  { ref: '11.44', says: 'Arjuna asks to be forgiven, as a father bears with a son, a friend with a friend, a lover with the beloved.', for: 'saying sorry, mending a bond' },
  { ref: '12.13', says: 'The one who hates no being, who is friendly and kind, free of “mine”, the same in pain and pleasure, and forgiving.', for: 'forgiveness, resentment' },
  { ref: '12.15', says: 'The one who does not trouble the world, and whom the world does not trouble, is dear to me.', for: 'what people will say' },
  { ref: '12.18', says: 'The same to foe and friend, in honour and in insult, in cold and heat.', for: 'insult, humiliation' },
  { ref: '14.24', says: 'Steady in himself, to whom a clod, a stone and gold are the same, and praise and blame weigh the same.', for: 'criticism, social media, praise' },
  { ref: '16.2', says: 'Not harming, truth, no anger, peace, not speaking ill of others, kindness to living things, gentleness.', for: 'gossip, how to treat people' },
  { ref: '16.13', says: 'The voice of greed: this I got today, that I will get next; this is mine, and that money will be mine too.', for: 'money, never enough' },
  { ref: '16.21', says: 'Three doors lead to ruin: desire, anger and greed. So leave these three.', for: 'a destructive pull' },
  { ref: '17.3', says: 'A person is made of what they trust. Whatever your faith is, that is what you are.', for: 'identity, losing faith' },
  { ref: '17.15', says: 'Words that do not wound, that are true, kind and useful: that is the discipline of speech.', for: 'a hard conversation, honesty' },
  { ref: '17.20', says: 'Giving because it is right to give, to one who cannot pay it back, at the right time and place.', for: 'helping, lending, being used' },
  { ref: '18.14', says: 'Five things make any outcome: the ground you stand on, the doer, the tools, the many efforts, and fate as the fifth.', for: 'blaming oneself for a result' },
  { ref: '18.37', says: 'Some happiness is like poison at first and nectar in the end.', for: 'discipline, doing the hard thing' },
  { ref: '18.38', says: 'Some happiness is like nectar at first and poison in the end.', for: 'tempting shortcuts, an affair' },
  { ref: '18.48', says: 'Do not give up the work that is yours because it has flaws. Every undertaking is wrapped in some fault, as fire is in smoke.', for: 'perfectionism, a job with flaws' },
  { ref: '18.63', says: 'I have told you what I know, Krishna says. Think it all over, and then do as you wish.', for: 'your own choice, being pressured' },
  { ref: '18.66', says: 'Krishna to Arjuna at the end: let go of everything else and take shelter in me. Do not grieve.', for: 'exhaustion, prayer, surrender' },
  { ref: '18.73', says: 'Arjuna, at last: my confusion is gone. I remember who I am. I stand firm.', for: 'clarity after a hard time' },
]

// Verses per chapter in the 700-verse Gita (chapter 13 is counted as 34 or 35).
const GITA_VERSES = [47, 72, 43, 42, 29, 47, 30, 28, 34, 42, 55, 20, 35, 27, 20, 24, 28, 78]

const NAMED = /\b(?:bhagavad[\s-]?)?(?:gita|geeta)\b[^.?!\n\d]{0,30}(\d{1,3})(?:\s*[.:,]\s*|\s+(?:verse|shlok|shloka|sloka)\s+)?(\d{1,3})?/i

/** The chapter and verse named in "Gita 2.47", "geeta chapter 2 verse 47". */
export function namedGitaVerse(message: string): { chapter: number; verse?: number } | null {
  const m = message.slice(0, 2000).match(NAMED)
  return m ? { chapter: Number(m[1]), verse: m[2] ? Number(m[2]) : undefined } : null
}

/** "Gita 19.4" in someone's message, when the Gita has no such verse. Models play along; we don't. */
export function missingGitaVerse(message: string): string | null {
  const named = namedGitaVerse(message)
  if (!named) return null
  const { chapter, verse } = named
  if (chapter < 1 || chapter > 18) return `The Gita has 18 chapters; there is no chapter ${chapter}.`
  if (verse !== undefined && (verse < 1 || verse > GITA_VERSES[chapter - 1])) return `Chapter ${chapter} of the Gita has ${GITA_VERSES[chapter - 1]} verses; there is no verse ${verse}.`
  return null
}

// People in the stories. Many are common names today, so they only count when the message isn't
// about the writer ("my friend Karna", "मेरी बहन राधा").
const PEOPLE = /\b(radha|karna?(?! (?:hai|chahiye|chaht[aie]|padega|padta|hoga|tha|nahi|mushkil)\b)|draupadi|bhishma?|kunti|gandhari|duryodhana?|yudhishthira?|bhima|nakula|sahadeva|abhimanyu|ashwatthama|dron(a|acharya)|ekalavya|shishupala?|shakuni|vidura|sudama|yashoda|devaki|rukmini|kamsa?|jarasandha?|govardhana?|kaliya|nachiketa|yama|sanjaya|dhritarashtra|vyasa?|pandavas?|kauravas?|kurukshetra|gopis?|yadavas?|yadus?|barbarik|khatu shyam|ghatotkacha?|shikhandi|jayadratha|subhadra|parashurama|balaram[a]?|pradyumna|hanuman|narada?|prahlada?|ramayana?|kali ?yuga?|kalki|dwarka|vrindavan|avatars?)\b|राधा|कर्ण|द्रौपदी|भीष्म|कुंती|कुन्ती|गांधारी|दुर्योधन|युधिष्ठिर|अभिमन्यु|अश्वत्थामा|द्रोण|एकलव्य|शिशुपाल|शकुनि|विदुर|सुदामा|यशोदा|देवकी|रुक्मिणी|कंस|गोवर्धन|नचिकेता|संजय|धृतराष्ट्र|व्यास|पांडव|पाण्डव|कौरव|कुरुक्षेत्र/i
const ABOUT_ME = /\b(i|i'm|my|mine|me|mera|meri|mere|mujhe|hamar[aei])\b|मेर[ाीे]|मुझे|हमार[ाीे]/i
const ABOUT_ME_HI = /मैं|मुझ|मेर[ाीे]|\bmujh\w*\b|\bmer[aei]\b|\bmaine\b/i
const TELL_ME = /\b(tell|teach|give|show) me\b|\bcan i ask\b|\bi (want to know|wonder(ed)?|heard|read|was wondering)\b|\bmujhe (batao|bataiye|sunao)\b|मुझे (बताओ|बताइए|सुनाओ)/gi
// "Did Krishna marry?", "How did Krishna die?", but not "Krishna, what should I do?"
const ABOUT_KRISHNA = /\b(did|does|was|is|were|has|had|do) (lord |shri |sri )?(krishna|kanha)(?:'s)?\b(?! (real|there|here|listening|with me)\b)|\b(krishna|kanha)(?:'s|s)? (wife|wives|marriages?|childhood|birth|death|story|life|mother|father|parents|sons?|queens?|flute|brother|sister)\b|\bkrishna ne\b|कृष्ण (ने|की|के|का) /i
// "Were you ever afraid?", "Why did you leave Vrindavan?": about Krishna in the stories, asked of him.
const ASKS_HIM = /\b(did|have|had|were) you ever\b|\bwhy did(n't| not)? you\b.{0,20}\b(leave|choose|let|lift|kill|break|run|marry|fight|steal|stop|help|refuse|drive|curse)\b|\b(aap|tum)(ne|ko)?\b.{0,12}\bkabhi\b|(आप|तुम)(ने|को)?.{0,12}कभी/i

const asksAboutPeople = (message: string): boolean => {
  const m = message.slice(0, 2000)
  return !ABOUT_ME.test(m.replace(TELL_ME, '')) && (ABOUT_KRISHNA.test(m) || ASKS_HIM.test(m) || PEOPLE.test(m) || /\bmahabharata?\b|महाभारत/i.test(m))
}

// "Who cursed Parikshit?": a question about anyone in the library. Some are also names people have today
// (Vijaya, Radha), so it must be shaped like a question.
const QUESTION = /^\W*(who|whom|whose|what|why|how|when|where|which|did|does|was|were|is|tell)\b|\b(kaun|kyun|kyu|kisne|kaise|kahani)\b|कौन|क्यों|किसने|कैसे|कहानी/i
const asksAboutAName = (message: string): boolean => {
  const m = message.slice(0, 2000)
  return QUESTION.test(m) && libraryName(m) && !ABOUT_ME.test(m.replace(TELL_ME, ''))
}

/** "Will karma punish me?" names an idea from the books, but it is asked about their own life. */
export const aboutThemselves = (message: string): boolean => {
  const m = message.slice(0, 2000).replace(TELL_ME, '')
  return !asksAboutTexts(message) && (ABOUT_ME.test(m) || ABOUT_ME_HI.test(m))
}

// "Why do we celebrate Holi?" is a question for the books; "What should I wear for Diwali?" is not.
const CUSTOMS = /\b(?:holi|diwali|deepavali|janmashtami|ekadashi|dussehra|jagannath|prasad|raas|ras ?l[ei]+la|om|aum|mantras?|gunas?|samadhi|yamas|niyamas|chakra|shankh|satyug|dwapar|vishwaroop\w*|tat tvam asi|aham brahmasmi|house of lac|(?:lac|wax) house|lakshagra[hu]a?|prayers)\b|होली|दिवाली|दीपावली|जन्माष्टमी|एकादशी|जगन्नाथ|प्रसाद|रासलीला|मंत्र|लाक्षागृह|प्रार्थना/i
const asksAboutCustoms = (message: string): boolean => {
  const m = message.slice(0, 2000)
  return QUESTION.test(m) && CUSTOMS.test(m) && !ABOUT_ME.test(m.replace(TELL_ME, ''))
}

/** They are asking about the books, their stories or their people, not about their own life. */
export const asksAboutTexts = (message: string): boolean =>
  asksAboutCustoms(message) || asksAboutPeople(message) || asksAboutAName(message) || /\b(gita|geeta|bhagavatam?|bhagwat|upanishads?|yoga sutras?|vedas?|vedanta|scriptures?|verses?|shloka?s?|slokas?|puranas?|arjuna|uddhava|patanjali|ashramas?|varnas?)\b|\bwhat(?:'s| is| are| does)\b[^.?!\n]{0,20}\b(dharma|karma|moksha|atman|brahman|maya|yoga|bhakti|duties)\b|गीता|भागवत|उपनिषद|श्लोक|शास्त्र|वेद|अर्जुन/i.test(message)
