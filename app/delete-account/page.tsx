import Link from 'next/link'
import { GRIEVANCE_OFFICER } from '@/lib/legal'

export const metadata = { title: 'Delete your Kanha account' }

// Public, because Google Play asks for a page about deleting an account that opens without the app.
export default function DeleteAccountPage() {
  return (
    <main className="legal-page">
      <h1>Delete your Kanha account</h1>
      <p>You can delete your Kanha account and everything in it yourself, at any time. It happens at once and can’t be undone.</p>

      <h2>On this website</h2>
      <ol>
        <li>Open <Link href="/account">your account</Link> and sign in if asked.</li>
        <li>Under “Delete your account”, type <strong>DELETE MY ACCOUNT</strong> and press <strong>Permanently delete</strong>.</li>
      </ol>

      <h2>In the Android app</h2>
      <ol>
        <li>Open the <strong>You</strong> tab and tap <strong>Delete my account</strong>.</li>
        <li>Type <strong>DELETE MY ACCOUNT</strong> and confirm.</li>
      </ol>

      <h2>What is deleted</h2>
      <p>Your email address and sign-in, all conversations, what Kanha remembers about you, your reports and your plan. If you have a paid plan, the days left on it are lost.</p>
      <p>You don’t have to delete the account to erase what Kanha remembers: your account page has a separate button for that.</p>

      <h2>If you can’t sign in</h2>
      <p>Write to {GRIEVANCE_OFFICER.name} at {GRIEVANCE_OFFICER.email} from the email address you used for Kanha, and ask for your account to be deleted.</p>

      <h2 lang="hi">हिंदी में</h2>
      <p lang="hi">वेबसाइट पर <Link href="/account">अपना खाता</Link> खोलें, या ऐप में “आप” टैब खोलें। खाता मिटाने वाले हिस्से में DELETE MY ACCOUNT लिखें और पक्का करें। आपका ईमेल, सारी बातचीत और कान्हा को जो याद है, सब तुरंत और हमेशा के लिए मिट जाता है।</p>
      <p><Link href="/privacy">Privacy Notice</Link></p>
    </main>
  )
}
