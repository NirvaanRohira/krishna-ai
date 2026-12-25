import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { libraryRows, syncLibrary } from '@/lib/scripture/sync'

type Row = Record<string, unknown> & { id: string }

function db(sections: Row[], passages: Row[], fail = false) {
  const tables: Record<string, Map<string, Row>> = {
    scripture_sections: new Map(sections.map((r) => [r.id, r])),
    scripture_passages: new Map(passages.map((r) => [r.id, r])),
  }
  const writes: string[] = []
  const admin = {
    from: (t: string) => ({
      select: () => ({ order: () => ({ range: async (a: number, b: number) => ({ data: [...tables[t].values()].slice(a, b + 1), error: fail ? new Error('down') : null }) }) }),
      upsert: async (r: Row | Row[]) => { for (const x of [r].flat()) { tables[t].set(x.id, x); writes.push(x.id) } return { error: null } },
    }),
  } as unknown as SupabaseClient
  return { admin, tables, writes }
}
const embed = vi.fn(async (): Promise<number[] | null> => [1, 0.5])
const lib = libraryRows()

describe('keeping the search tables the same as the files', () => {
  it('writes nothing when nothing changed, however many rows there are', async () => {
    const { admin, writes } = db(lib.sections, lib.passages)
    expect(lib.passages.length).toBeGreaterThan(1000) // more than one page
    expect(await syncLibrary(admin, embed)).toEqual({ changed: 0, saved: 0, left: 0, extra: 0 })
    expect(writes).toEqual([])
    expect(embed).not.toHaveBeenCalled()
  })

  it('adds a new line and corrects a changed one, with their vectors, and deletes nothing', async () => {
    const old = lib.passages.slice(1).map((p, i) => (i === 0 ? { ...p, meaning: 'an old mistake' } : p))
    const { admin, tables, writes } = db(lib.sections.slice(1), [...old, { id: 'tradition/99.9', meaning: 'gone from the files' }])
    expect(await syncLibrary(admin, embed)).toEqual({ changed: 2, saved: 2, left: 0, extra: 1 })
    expect(writes.sort()).toEqual([lib.sections[0].id, lib.passages[0].id, lib.passages[1].id].sort())
    expect(tables.scripture_passages.get(lib.passages[1].id)).toMatchObject({ meaning: lib.passages[1].meaning, embedding: '[1,0.5]' })
    expect(tables.scripture_passages.has('tradition/99.9')).toBe(true)
  })

  it('leaves a line for the next run when it has no vector, and does a limited number at a time', async () => {
    embed.mockResolvedValueOnce(null)
    const { admin } = db(lib.sections, lib.passages.slice(1))
    expect(await syncLibrary(admin, embed)).toMatchObject({ changed: 1, saved: 0, left: 1 })
    const empty = db([], [])
    expect(await syncLibrary(empty.admin, embed)).toMatchObject({ saved: 150 })
  })

  it('writes nothing when it cannot read what is there', async () => {
    const { admin, writes } = db([], [], true)
    await expect(syncLibrary(admin, embed)).rejects.toThrow('down')
    expect(writes).toEqual([])
  })
})
