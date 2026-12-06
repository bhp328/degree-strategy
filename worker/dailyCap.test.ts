import { DatabaseSync } from 'node:sqlite'
import { expect, test } from 'vitest'
import { DailyCap } from './dailyCap.ts'

function make(): DailyCap {
  const db = new DatabaseSync(':memory:')
  const sql = {
    exec(query: string, ...bindings: unknown[]) {
      const stmt = db.prepare(query)
      if (/^\s*select/i.test(query)) {
        const rows = stmt.all(...(bindings as never[])) as Record<string, unknown>[]
        return { toArray: () => rows }
      }
      stmt.run(...(bindings as never[]))
      return { toArray: () => [] }
    },
  }
  return new DailyCap({ storage: { sql } })
}
const take = async (c: DailyCap, q: Record<string, string>) => (await c.fetch(new Request(`https://cap.internal/take?${new URLSearchParams(q)}`, { method: 'POST' }))).json()

test('takes are atomic: a refused user take does not spend the global budget', async () => {
  const c = make()
  const base = { day: '20261206', globalLimit: '3', keyLimit: '4', units: '4' }
  expect(await take(c, { ...base, key: 'aaa' })).toEqual({ ok: true })
  expect(await take(c, { ...base, key: 'aaa' })).toEqual({ ok: false, reason: 'user' })
  expect(await take(c, { ...base, key: 'bbb' })).toEqual({ ok: true })
  expect(await take(c, { ...base, key: 'ccc' })).toEqual({ ok: true })
  expect(await take(c, { ...base, key: 'ddd' })).toEqual({ ok: false, reason: 'global' })
})

test('a new day starts fresh and bad input is rejected', async () => {
  const c = make()
  const base = { globalLimit: '1', keyLimit: '4', units: '4', key: 'aaa' }
  expect(await take(c, { ...base, day: '20261206' })).toEqual({ ok: true })
  expect(await take(c, { ...base, day: '20261206' })).toMatchObject({ ok: false })
  expect(await take(c, { ...base, day: '20261207' })).toEqual({ ok: true })
  expect(await take(c, { day: 'x', globalLimit: '1', keyLimit: '1', units: '1', key: 'a' })).toMatchObject({ ok: false, reason: 'bad_request' })
})
