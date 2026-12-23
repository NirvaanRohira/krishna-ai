'use client'
import { useEffect, useState } from 'react'
import { VerseLeaf } from '@/components/VerseLeaf'
import { DailyVerseToggle } from '@/components/DailyVerseToggle'
import { useLang } from '@/components/LangProvider'
import type { Source } from '@/lib/sources'

type Verse = { day: string; text_source: string; book_chapter: number; verse: number; title: string; moment: string; teaching: string; life: string; practice: string }

/**
 * Today's verse, where people already are: on the chat's first screen. A leaf to open, or to take
 * straight into a conversation.
 */
export function TodaysVerse({ onReflect, disabled }: { onReflect: (message: string) => void; disabled?: boolean }) {
  const { lang, t } = useLang()
  const [data, setData] = useState<{ verse: Verse | null; source?: Source } | null>(null)

  useEffect(() => {
    let live = true
    fetch(`/api/verse/today?lang=${lang}`)
      .then((r) => (r.ok ? r.json() : { verse: null }))
      .then((d) => { if (live) setData(d) })
      .catch(() => { if (live) setData({ verse: null }) })
    return () => { live = false }
  }, [lang])

  const v = data?.verse
  // While it loads, hold its place so the screen doesn't jump when it arrives.
  if (!data) {
    return (
      <section className="todays-verse todays-verse--loading" aria-busy="true" aria-label={t('verse.loading')}>
        <span className="skeleton skeleton--meta" />
        <span className="skeleton skeleton--title" />
      </section>
    )
  }
  if (!v) return null
  const where = lang === 'hi' ? `भगवद् गीता ${v.book_chapter}.${v.verse}` : `Bhagavad Gita ${v.book_chapter}.${v.verse}`
  const reflect = () =>
    onReflect(t('verse.reflect_message', { where, title: v.title }))

  return (
    <section className="todays-verse fade-up fade-up-delay-3" aria-label={t('verse.title')}>
      <h2 className="todays-verse__eyebrow">{t('verse.title')}</h2>
      <VerseLeaf
        page={{ ref: `bhagavad_gita chapter ${v.book_chapter} verse ${v.verse}`, title: v.title, moment: v.moment, teaching: v.teaching, life: v.life, practice: v.practice, complete: true }}
        sources={data?.source ? [data.source] : []}
      />
      <div className="todays-verse__actions">
        <button type="button" className="todays-verse__reflect" onClick={reflect} disabled={disabled}>{t('verse.reflect')}</button>
      </div>
      <DailyVerseToggle compact />
    </section>
  )
}
