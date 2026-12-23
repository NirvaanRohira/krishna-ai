import type { Metadata } from 'next'
import { ReplyTrial } from '@/components/ReplyTrial'

export const metadata: Metadata = { title: 'Reply trial', robots: { index: false, follow: false } }

export default function TrialPage() {
  return <ReplyTrial />
}
