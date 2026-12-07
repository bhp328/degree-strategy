/** Test helper: an in-memory SQLite (node:sqlite) behind the D1Like interface, with the real migrations applied. */
import { readFileSync, readdirSync } from 'node:fs'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import type { D1Like, D1StatementLike } from './env.ts'

export function memoryD1(): D1Like & { raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:')
  const dir = new URL('../migrations/', import.meta.url)
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) raw.exec(readFileSync(new URL(f, dir), 'utf8'))
  const statement = (sql: string, values: SQLInputValue[] = []): D1StatementLike => ({
    bind: (...v: unknown[]) => statement(sql, v as SQLInputValue[]),
    run: async () => ({ meta: { changes: Number(raw.prepare(sql).run(...values).changes) } }),
    first: async <T,>() => (raw.prepare(sql).get(...values) as T | undefined) ?? null,
    all: async <T,>() => ({ results: raw.prepare(sql).all(...values) as T[] }),
  })
  return { raw, prepare: (sql: string) => statement(sql) }
}
