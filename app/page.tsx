import Link from 'next/link'
import { ThemeToggle } from '@/components/ThemeToggle'
import { LanguageToggle } from '@/components/LanguageToggle'
import { MessageBubble } from '@/components/MessageBubble'
import { getT } from '@/lib/i18n/server'

// What a conversation sounds like, shown as a labelled example.
const SAMPLE_SOURCES = [{
  text_source: 'bhagavad_gita',
  book_chapter: 3,
  verse: 35,
  text: 'śreyān svadharmo viguṇaḥ paradharmāt svanuṣṭhitāt\nsvadharme nidhanaṃ śreyaḥ paradharmo bhayāvahaḥ',
}]

const SAMPLE_EN = {
  user1: 'I’m torn between my duty and what I want.',
  kanha1: 'When you hear the word duty, whose voice is it in?',
  user2: 'My father’s. He built the business for me.',
  reply: `Then what you’re really carrying is his face, on the day you tell him.

He gave you a shop, friend. You owe him love for that, and the truth. You don’t owe him every morning of your life. Tell him over tea, not over the phone, and let him be upset. A father can survive hearing the truth. It’s the silence that ages him.
<page ref="bhagavad_gita chapter 3 verse 35" title="Your own path, even imperfectly">
<teaching>Krishna tells Arjuna that it is better to live your own calling imperfectly than to live someone else’s well.</teaching>
<practice>Write the first sentence you would say to him. Only the first.</practice>
</page>`,
}

const SAMPLE_HI = {
  user1: 'मैं अपने कर्तव्य और अपनी इच्छा के बीच उलझा हूँ।',
  kanha1: 'जब मन में “कर्तव्य” शब्द आता है, तो आवाज़ किसकी होती है?',
  user2: 'पिताजी की। उन्होंने यह व्यापार मेरे लिए खड़ा किया।',
  reply: `तो असल में आप उनका वह चेहरा ढो रहे हैं, जो उस दिन दिखेगा जब आप उन्हें बताएँगे।

उन्होंने आपको दुकान दी है, मित्र। बदले में प्यार बनता है, और सच बनता है। अपनी हर सुबह नहीं। फ़ोन पर नहीं, चाय पर बताइए, और उन्हें नाराज़ होने दीजिए। पिता सच सुनकर सँभल जाते हैं। उन्हें बूढ़ा चुप्पी करती है।
<page ref="bhagavad_gita chapter 3 verse 35" title="अपनी राह, अधूरी ही सही">
<teaching>कृष्ण अर्जुन से कहते हैं कि दूसरे की राह अच्छी तरह जीने से बेहतर है अपनी राह जीना, कमियों के साथ भी।</teaching>
<practice>वह पहला वाक्य लिखिए जो आप उनसे कहेंगे। सिर्फ़ पहला।</practice>
</page>`,
}

// The first viewport is the thesis: Krishna's likeness, the promise, and a real-shaped
// exchange (labelled as an example) so a visitor sees what an answer looks like.
export default async function Home() {
  const { lang, t } = await getT()
  const hiSample = lang === 'hi'
  const sample = hiSample ? SAMPLE_HI : SAMPLE_EN
  return (
    <main className="landing-page">
      <div className="landing-theme"><LanguageToggle /><ThemeToggle /></div>
      <section className="landing-hero">
        <div className="landing-figure settle-in">
          {/* The first thing anyone sees, so it loads first, at the size this screen needs:
              AVIF where supported (63 KB on most phones, vs 316 KB for the full WebP). */}
          <picture>
            <source
              type="image/avif"
              srcSet="/avatar/poster-divine-v2-480.avif 480w, /avatar/poster-divine-v2-720.avif 720w"
              sizes="(min-width: 900px) 41vh, 24vh"
            />
            <img
              src="/avatar/poster-divine-v2.webp"
              srcSet="/avatar/poster-divine-v2-480.webp 480w, /avatar/poster-divine-v2.webp 720w"
              sizes="(min-width: 900px) 41vh, 24vh"
              width={720}
              height={1440}
              fetchPriority="high"
              decoding="async"
              alt={t('home.image_alt')}
            />
          </picture>
        </div>

        <div className="landing-copy">
          <h1 className="landing-title settle-in">
            {hiSample ? 'कान्हा' : 'Kanha'}
            <span lang={hiSample ? 'en' : 'hi'}>{hiSample ? 'Kanha' : 'कान्हा'}</span>
          </h1>
          <p className="landing-lede settle-in">
            {t('home.lede_1')} <strong>{t('home.lede_strong')}</strong>{t('home.lede_2')}
          </p>

          <Link href="/chat" className="btn-primary landing-begin settle-in">
            {t('home.begin')}
          </Link>

          <p className="landing-disclaimer">
            {t('common.disclaimer')} <Link href="/pricing">{t('common.plans')}</Link> · <Link href="/privacy">{t('common.privacy')}</Link> · <Link href="/terms">{t('common.terms')}</Link>
          </p>
        </div>
      </section>

      <section className="landing-journey" aria-labelledby="journey-title">
        <h2 id="journey-title">{t('home.journey_title')}</h2>
        <p className="landing-journey-lede">{t('home.journey_lede')}</p>
        <figure className="landing-sample" aria-label={t('home.sample_label')}>
          <figcaption className="landing-sample-label">{t('home.sample_label')}</figcaption>
          <p className="msg-user">{sample.user1}</p>
          <p className="msg-assistant">{sample.kanha1}</p>
          <p className="msg-user">{sample.user2}</p>
          <div className="msg-assistant">
            <MessageBubble role="assistant" content={sample.reply} sources={SAMPLE_SOURCES} />
          </div>
        </figure>
      </section>
    </main>
  )
}
