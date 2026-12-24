// @vitest-environment node
import { expect, it } from 'vitest'
import { freshDb } from '../db/pg'
import { buildSql } from '@/scripts/build-scripture'

it('the reload file fills the search tables, and can be run again', async () => {
  const sql = await buildSql(async () => Array(384).fill(0.05))
  const db = await freshDb()
  await db.exec(sql)
  await db.exec(sql)
  const { rows } = await db.query('select (select count(*)::int from scripture_sections) sections, (select count(*)::int from scripture_passages where embedding is not null) passages')
  expect(rows).toEqual([{ sections: 208, passages: 1393 }])
}, 60_000)
