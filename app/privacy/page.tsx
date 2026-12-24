import Link from 'next/link'
import { EnglishOnlyNote } from '@/components/EnglishOnlyNote'
import { GRIEVANCE_OFFICER, PRIVACY_VERSION } from '@/lib/legal'

export const metadata = { title: 'Privacy Notice' }

// DRAFT privacy notice structured around the DPDP Act 2023 notice requirements.
// It MUST be reviewed by an Indian data-protection lawyer before public launch.
export default function PrivacyPage() {
  return (
    <main className="legal-page">
      <EnglishOnlyNote />
      <h1>Privacy Notice</h1>
      <p className="legal-draft">Draft version {PRIVACY_VERSION}. Pending legal review; not yet final.</p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Account:</strong> your email address and sign-in details.</li>
        <li><strong>Conversations:</strong> the messages you send and the replies you receive.</li>
        <li><strong>A short profile we infer from your conversations</strong>, such as your life stage and recurring themes, so guidance can build on earlier sessions.</li>
        <li><strong>Voice:</strong> if you use the microphone, your audio is sent to a speech-to-text provider to turn it into text. We do not store the audio. In voice mode on some computers the microphone stays on while Kanha speaks, so you can interrupt by talking; it is off when you pause or close voice mode.</li>
        <li><strong>Voice in the Android app:</strong> your phone&apos;s own speech recogniser turns your words into text (on the phone, or through the phone maker&apos;s service, under their terms); the app sends us only the text. While Kanha speaks, the app checks on the phone how loud the room is, so you can interrupt by talking; that sound is not recorded or sent anywhere.</li>
        <li><strong>Reports:</strong> if you report a reply, we keep that reply, the reason you chose and any note you add, so a person can review it. Reports are deleted with your account.</li>
        <li><strong>Consent records:</strong> what you agreed to and when.</li>
      </ul>
      <p>We do <strong>not</strong> use face recognition or the camera, and we do not use advertising trackers.</p>

      <h2>Why we use it</h2>
      <p>Only to provide and improve the guidance you ask for, to keep the service safe (for example, to detect crisis messages and show helpline information), and, if you opted in, to send you occasional updates. We do not sell your data.</p>

      <h2>Who processes it</h2>
      <p>We share your messages with AI providers only to generate replies, voice and transcripts, and to check that replies are accurate about the scriptures, respectful and safe: some are checked before you see them, and an automated review reads replies afterwards (its notes are kept with the message and deleted with it). They act on our instructions and are not permitted to use your data for their own purposes. Some of them are outside India, mainly in the United States. [Exact regions and contracts to be confirmed before launch.]</p>
      <ul>
        <li><strong>Writing replies:</strong> Groq, and OpenRouter, which passes the message to a US company that runs the model: Fireworks, Baseten, Together or Cerebras. Cerebras may use its data centres outside the US. We send messages through OpenRouter only under its no-storage setting, so they are not kept after the reply is written, unless the law requires it. The models they run were made by DeepSeek, a company in China, and by OpenAI; we do not send your messages to either.</li>
        <li><strong>Safety checks, transcripts and automated reviews:</strong> Groq. When Groq is busy, a safety check or review may go to the companies that write replies. They also check what a reply says about the scriptures.</li>
        <li><strong>Kanha&apos;s spoken voice:</strong> Google Cloud text-to-speech.</li>
        <li><strong>Database, sign-in and scripture search:</strong> Supabase. Our database is in Mumbai.</li>
        <li><strong>Running the website:</strong> Vercel.</li>
        <li><strong>Payments:</strong> Razorpay, if you buy a plan. It does not receive your conversations.</li>
      </ul>

      <h2>How long we keep it</h2>
      <p>Conversations are deleted automatically 12 months after they took place. The short profile summary is kept while your account exists, and you can see it or erase it at any time from <Link href="/account">Account</Link>. When you delete your account, we erase all of your data.</p>

      <h2>Your rights</h2>
      <ul>
        <li><strong>Access:</strong> download all your data from <Link href="/account">Account</Link>.</li>
        <li><strong>Correction and erasure:</strong> see what Kanha remembers about you and erase it, or delete your whole account, from <Link href="/account">Account</Link>.</li>
        <li><strong>Withdraw consent</strong> at any time. Withdrawing is as easy as giving it.</li>
        <li><strong>Grievances:</strong> contact our Grievance Officer, {GRIEVANCE_OFFICER.name}, at <a href={`mailto:${GRIEVANCE_OFFICER.email}`}>{GRIEVANCE_OFFICER.email}</a>. If you are not satisfied with our response, you may complain to the Data Protection Board of India.</li>
      </ul>

      <h2>Age</h2>
      <p>This service is for adults aged 18 and over only.</p>

      <h2>About the AI</h2>
      <p>Replies are generated by AI. The figure of Krishna is an artistic, AI-animated depiction. The AI is not God, not Krishna, and not a substitute for professional advice.</p>
    </main>
  )
}
