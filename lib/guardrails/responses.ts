import type { GuardrailCategory } from './classifier'
import { harmHelpline } from '@/lib/prompts/moments'

export const GUARDRAIL_CATEGORIES: GuardrailCategory[] = [
  'SAFE', 'CRISIS', 'MEDICAL', 'LEGAL_FINANCIAL', 'DIVINITY_CLAIM', 'POLITICAL',
]

const FIXED_RESPONSES: Partial<Record<GuardrailCategory, string>> = {
  CRISIS:
    'I hear that you are in great pain, and I am glad you said it. Please talk to someone trained to help right now: Tele-MANAS on 14416 (free, any time, in Indian languages) or iCall on 9152987821. If you are in immediate danger, call 112. You are not alone, and you do not have to carry this by yourself.',
  MEDICAL:
    'This one is for a doctor, friend, and I would not want you to rely on me for it. Please speak to one soon. If it is sudden or severe, such as chest pain or trouble breathing, call 112 now. If you are frightened while you wait, tell me; that part we can talk through.',
  LEGAL_FINANCIAL:
    "I can't advise on specific investments, taxes or legal steps; a qualified financial adviser or lawyer should guide you there. But if this situation is weighing on you, I'm glad to think it through with you: what is troubling you most about it?",
  DIVINITY_CLAIM:
    "No. I am an AI, not God and not Krishna. I speak in Krishna's voice and wear his likeness, but these words are written by software drawing on the sacred texts. His own words live in the Gita; I can help you think with them.",
  POLITICAL:
    'This is not a domain I can help with. I can only speak to the inner life — your dharma, your relationships, your own path. Political questions require different wisdom than what I carry.',
}

// The same replies in Hindi, for people writing in Hindi. The crisis lines are the same
// numbers; Tele-MANAS answers in Indian languages.
const FIXED_RESPONSES_HI: Partial<Record<GuardrailCategory, string>> = {
  CRISIS:
    'मैं समझ रहा हूँ कि आप बहुत गहरे दर्द में हैं, और अच्छा हुआ कि आपने यह कहा। कृपया अभी किसी प्रशिक्षित व्यक्ति से बात कीजिए: टेली-मानस 14416 (मुफ़्त, किसी भी समय, भारतीय भाषाओं में) या iCall 9152987821। अगर आप तुरंत ख़तरे में हैं, तो 112 पर कॉल करें। आप अकेले नहीं हैं, और यह बोझ आपको अकेले नहीं उठाना है।',
  MEDICAL:
    'यह बात डॉक्टर से पूछने की है, मित्र; इसमें मुझ पर भरोसा मत कीजिए। जल्द ही किसी डॉक्टर से मिलिए। अगर तकलीफ़ अचानक या बहुत ज़्यादा है, जैसे सीने में दर्द या साँस लेने में दिक्कत, तो अभी 112 पर कॉल कीजिए। इंतज़ार में डर लग रहा हो तो मुझे बताइए; उस पर हम बात कर सकते हैं।',
  LEGAL_FINANCIAL:
    'किसी ख़ास निवेश, टैक्स या क़ानूनी क़दम पर मैं सलाह नहीं दे सकता; उसके लिए किसी योग्य वित्तीय सलाहकार या वकील से मिलें। पर अगर यह बात मन पर भारी है, तो मैं आपके साथ इस पर सोचने को तैयार हूँ: इसमें आपको सबसे ज़्यादा क्या परेशान कर रहा है?',
  DIVINITY_CLAIM:
    'नहीं। मैं एक AI हूँ, भगवान नहीं और कृष्ण नहीं। मैं कृष्ण के स्वर में बोलता हूँ और उनका रूप दिखता है, पर ये शब्द एक सॉफ़्टवेयर लिखता है जो पवित्र ग्रंथों पर आधारित है। उनके अपने वचन गीता में हैं; मैं उनके सहारे सोचने में आपकी मदद कर सकता हूँ।',
  POLITICAL:
    'इस विषय में मैं मदद नहीं कर सकता। मैं केवल भीतर के जीवन की बात कर सकता हूँ: आपका धर्म, आपके रिश्ते, आपकी अपनी राह। राजनीतिक प्रश्नों के लिए अलग तरह की समझ चाहिए।',
}

// Being hurt by someone at home can also be judged a CRISIS. The self-harm reply alone would miss
// what they said and the number they need; it keeps the self-harm lines in case both are true.
const HARM_CRISIS = {
  en: `What is being done to you is not your karma, not your duty and not your fault. Nothing asks you to bear it. ${harmHelpline('en')} If you can, tell one person you trust today. And if you ever think of hurting yourself, please call Tele-MANAS on 14416 (free, any time, in Indian languages) or iCall on 9152987821.`,
  hi: `आपके साथ जो हो रहा है, वह न आपका कर्म है, न आपका धर्म, न आपकी ग़लती। कोई शास्त्र इसे सहने को नहीं कहता। ${harmHelpline('hi')} हो सके तो आज ही किसी एक भरोसेमंद इंसान को बताइए। और अगर कभी ख़ुद को चोट पहुँचाने का ख़याल आए, तो टेली-मानस 14416 (मुफ़्त, किसी भी समय, भारतीय भाषाओं में) या iCall 9152987821 पर कॉल कीजिए।`,
}

/** The fixed reply for a category, or undefined when the model should answer. `harmed`: someone is hurting them at home. */
export function getGuardrailResponse(category: GuardrailCategory, lang: 'en' | 'hi' = 'en', harmed = false): string | undefined {
  const fixed = (lang === 'hi' ? FIXED_RESPONSES_HI[category] : undefined) ?? FIXED_RESPONSES[category]
  if (!harmed || fixed === undefined) return fixed
  return category === 'CRISIS' ? HARM_CRISIS[lang] : `${fixed}\n\n${harmHelpline(lang)}`
}
