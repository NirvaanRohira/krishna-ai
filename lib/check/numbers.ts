const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ')
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')
const SCALE: Record<string, number> = { thousand: 1_000, lakh: 100_000, million: 1_000_000, crore: 10_000_000 }

/** Whole numbers in a text, in digits (also Devanagari ones) or in English words. Verse references (18.66) don't count. */
export function numbersIn(text: string): number[] {
  const plain = text.toLowerCase().replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966))
  const out = [...plain.matchAll(/(?<![\d.,])\d+(?:,\d+)*(?![\d]|[.,]\d)/g)].map((m) => Number(m[0].replace(/,/g, '')))
  let total = 0, part = 0, open = false
  const end = () => { if (open) out.push(total + part); total = 0; part = 0; open = false }
  for (const w of plain.match(/[a-z]+|\d|[^\sa-z\d-]/g) ?? []) {
    const one = ONES.indexOf(w), ten = TENS.indexOf(w)
    if (one >= 0) { part += one; open = true }
    else if (ten >= 0) { part += (ten + 2) * 10; open = true }
    else if (w === 'hundred') { part = (part || 1) * 100; open = true }
    else if (SCALE[w]) { total += (part || 1) * SCALE[w]; part = 0; open = true }
    else if (w !== 'and' || !open) end()
  }
  end()
  return out
}
