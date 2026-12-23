import type { Source } from '@/lib/sources'
import { splitReply, refInSources } from '@/lib/scripture-page'
import { VerseLeaf } from '@/components/VerseLeaf'
import { ThinkingDots } from '@/components/ThinkingDots'

interface MessageBubbleProps {
  role: 'user' | 'assistant'
  content: string
  streaming?: boolean
  sources?: Source[]
}

export function MessageBubble({ role, content, streaming = false, sources = [] }: MessageBubbleProps) {
  const isThinking = role === 'assistant' && streaming && content === ''
  const cls = [
    'message-bubble',
    `message-bubble--${role}`,
    streaming && !isThinking ? 'streaming' : '',
    isThinking ? 'message-bubble--thinking' : '',
  ].filter(Boolean).join(' ')

  return (
    <div className={cls}>
      {isThinking ? <ThinkingDots /> : role === 'user' ? content : (
        // Kanha's words, then (sometimes) the verse behind them as a small leaf.
        splitReply(content).map((seg, i) => seg.kind === 'text' ? (
          <div key={i} className="reply-text">
            {seg.text.split(/\n{2,}/).map((para, j) => <p key={j}>{para}</p>)}
          </div>
        ) : (
          <VerseLeaf
            key={i}
            page={seg.page}
            sources={sources}
            streaming={streaming}
            // Before the citations arrive (mid-stream, or history without them) trust the
            // reference; once they're known, only show chapter and verse if it was retrieved.
            verified={streaming || sources.length === 0 || refInSources(seg.page.ref, sources)}
          />
        ))
      )}
    </div>
  )
}
