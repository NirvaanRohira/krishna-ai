'use client'
import { useId, useMemo, useState } from 'react'
import { parseRef, refInSources, toDevanagari, type ScripturePage } from '@/lib/scripture-page'
import { formatShloka } from '@/lib/devanagari'
import { BOOK_TITLES, type BookKind } from '@/lib/scripture-meta'
import { shareCard } from '@/lib/share-card'
import { useLang } from '@/components/LangProvider'
import type { Source } from '@/lib/sources'

/**
 * The verse behind a reply: one slip of parchment under Kanha's words. Closed, it is a single
 * line (where it's from, and what it says). Opened, it shows the verse, its meaning, and one
 * small thing for today. It never opens by itself, moves, or makes a sound: the conversation is
 * the point, and the verse is there for whoever wants it.
 */
export function VerseLeaf({
  page,
  sources = [],
  verified = true,
  streaming = false,
  defaultOpen = false,
}: {
  page: ScripturePage
  sources?: Source[]
  /** False when the reference wasn't among the passages retrieved: chapter and verse are hidden. */
  verified?: boolean
  streaming?: boolean
  /** The daily verse is the content itself, so it starts open and has nothing to toggle. */
  defaultOpen?: boolean
}) {
  const { lang, t } = useLang()
  const bodyId = useId()
  const [open, setOpen] = useState(defaultOpen)
  const [sharing, setSharing] = useState<'idle' | 'busy' | 'saved' | 'failed'>('idle')

  const p = parseRef(page.ref)
  const kind: BookKind = verified && (p.text === 'gita' || p.text === 'bhagavatam') ? p.text : 'other'
  const title = BOOK_TITLES[kind]
  const place = kind === 'gita' && p.verse ? `${p.chapter}.${p.verse}` : kind === 'bhagavatam' && p.verse ? `${p.skandha}.${p.chapter}.${p.verse}` : ''
  const where = kind === 'other'
    ? t('book.from_teachings')
    : `${lang === 'hi' ? title.devanagari : title.latin}${place ? ` ${lang === 'hi' ? place.replace(/\d+/g, (d) => toDevanagari(Number(d))) : place}` : ''}`

  const verseText = kind === 'other' ? undefined : sources.find((s) => s.text && refInSources(page.ref, [s]))?.text
  const shloka = useMemo(() => (verseText ? formatShloka(verseText, p.verse) : null), [verseText, p.verse])

  // Nothing worth a slip of paper yet (its title hasn't streamed in).
  if (!page.title && !page.teaching) return null
  const canShare = page.complete && !streaming && Boolean(page.title && page.teaching)

  const onShare = async () => {
    setSharing('busy')
    try {
      const r = await shareCard(
        { bookLatin: title.latin, heading: where, folio: place, shloka, verseMark: verified && p.verse ? toDevanagari(p.verse) : null,
          title: page.title, teaching: page.teaching, practice: page.practice, site: window.location.host,
          labels: { today: t('book.today'), footer: lang === 'hi' ? 'AI द्वारा लिखा गया चिंतन। भगवान नहीं, कृष्ण नहीं।' : 'A reflection written by AI. Not God, not Krishna.' } },
        `kanha-${(place || 'verse').replace(/\./g, '-')}.png`,
      )
      setSharing(r === 'downloaded' ? 'saved' : 'idle')
    } catch {
      setSharing('failed')
    }
  }

  const heading = (
    <>
      <span className="verse-leaf__where">{where}</span>
      <span className="verse-leaf__title">{page.title}</span>
    </>
  )

  return (
    <aside className="verse-leaf" data-open={open} aria-label={`${where}. ${page.title}`}>
      {defaultOpen ? (
        <div className="verse-leaf__head">{heading}</div>
      ) : (
        <button type="button" className="verse-leaf__head" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((o) => !o)}>
          {heading}
          <svg className="verse-leaf__chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      )}
      <div className="verse-leaf__fold" id={bodyId} inert={!open}>
        <div className="verse-leaf__body">
          {shloka && <p className="verse-leaf__shloka" lang="sa">{shloka}</p>}
          {page.moment && <p>{page.moment}</p>}
          {page.teaching && <p>{page.teaching}</p>}
          {page.life && <p>{page.life}</p>}
          {page.practice && <p className="verse-leaf__today"><strong>{t('book.today')}</strong> {page.practice}</p>}
          {canShare && (
            <p className="verse-leaf__share">
              <button type="button" onClick={() => void onShare()} disabled={sharing === 'busy'}>{sharing === 'busy' ? t('book.sharing') : t('book.share')}</button>
              {sharing === 'saved' && <span role="status">{t('book.shared_saved')}</span>}
              {sharing === 'failed' && <span role="status">{t('book.share_failed')}</span>}
            </p>
          )}
        </div>
      </div>
    </aside>
  )
}
