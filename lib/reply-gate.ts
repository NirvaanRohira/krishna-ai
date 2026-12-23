import { splitReply } from '@/lib/scripture-page'
import { canonicalRef, findPassage, type Passage } from '@/lib/scripture/passages'

/**
 * Stands between the model and the person. Words pass straight through as they stream; markup is
 * held until it is whole and then checked, so what reaches the screen (website and app alike), the
 * voice and the database is always clean:
 *  - a verse leaf only if its verse is one of the passages found for this message, and the leaf is
 *    complete;
 *  - nothing more said after the leaf;
 *  - the suggestions line always closed;
 *  - any other tag dropped.
 * `plain` (voice, grief, harm) lets no markup through at all.
 */
export class ReplyGate {
  private held = ''
  /** A leaf has gone by after Kanha's words: the reply is over, only suggestions may follow. */
  private closed = false
  /** Everything that was let through: what to save. */
  text = ''
  /** The verse shown with this reply, if any. */
  leaf: Passage | null = null

  constructor(private readonly passages: Passage[], private readonly plain = false) {}

  push(chunk: string): string {
    this.held += chunk
    return this.let(this.drain(false))
  }

  end(): string {
    return this.let(this.drain(true))
  }

  /** Plain words, unless the reply already ended with its leaf. */
  private words(s: string): string {
    return this.closed ? '' : s
  }

  private let(out: string): string {
    this.text += out
    return out
  }

  private drain(done: boolean): string {
    let out = ''
    for (;;) {
      const i = this.held.indexOf('<')
      if (i < 0) { out += this.words(this.held); this.held = ''; return out }
      out += this.words(this.held.slice(0, i))
      this.held = this.held.slice(i)
      const h = this.held

      if (/^<page\b/i.test(h)) {
        const close = h.search(/<\/page>/i)
        if (close < 0) { if (done) this.held = ''; return out } // never finished: not shown
        const hadWords = (this.text + out).trim() !== ''
        out += this.page(h.slice(0, close + 7))
        if (hadWords) this.closed = true
        this.held = h.slice(close + 7)
      } else if (/^<next>/i.test(h)) {
        const m = h.match(/^<next>([\s\S]*?)<\/next>/i)
        if (!m && !done) return out
        const body = (m ? m[1] : h.slice(6)).replace(/<br\s*\/?>/gi, '|').split('\n')[0].replace(/<[^>]*>?/g, '').trim()
        if (body && !this.plain) out += `${this.closed ? '\n' : ''}<next>${body}</next>`
        this.held = m ? h.slice(m[0].length) : ''
      } else if (/^<\/?[a-z]/i.test(h)) {
        const end = h.indexOf('>')
        // A stray tag is dropped; something long that never closes was just a "<" in the text.
        if (end >= 0 && end < 200) this.held = h.slice(end + 1)
        else if (!done && h.length < 200) return out
        else { out += this.words('<'); this.held = h.slice(1) }
      } else if (h.length < 2 && !done) {
        return out // "<" at the very end: wait for what follows
      } else {
        out += this.words('<'); this.held = h.slice(1) // "<3", "a < b"
      }
    }
  }

  private page(raw: string): string {
    const seg = splitReply(raw).find((s) => s.kind === 'page')
    if (this.plain || this.leaf || !seg || seg.kind !== 'page') return ''
    const { ref, title, teaching, practice } = seg.page
    if (!title || !teaching || teaching.includes('<')) return ''
    const found = findPassage(ref, this.passages)
    if (!found) return ''
    this.leaf = found
    const clean = (s: string) => s.replace(/<[^>]*>?/g, '').replace(/\s+/g, ' ').trim()
    return `<page ref="${canonicalRef(found)}" title="${clean(title).replace(/"/g, '’')}"><teaching>${clean(teaching)}</teaching>${practice ? `<practice>${clean(practice)}</practice>` : ''}</page>`
  }
}
