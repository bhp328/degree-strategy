/**
 * Durable Object (SQLite) holding one counter per UTC day: a strict global daily cap on AI calls.
 * Free plan: SQLite-backed Durable Objects are included (small row counts only).
 * Declared in wrangler.jsonc under durable_objects + migrations (new_sqlite_classes).
 */
interface SqlLike {
  exec(query: string, ...bindings: unknown[]): { toArray(): Record<string, unknown>[] }
}
interface StateLike {
  storage: { sql: SqlLike }
}

export class DailyCap {
  private sql: SqlLike

  constructor(state: StateLike) {
    this.sql = state.storage.sql
    this.sql.exec('CREATE TABLE IF NOT EXISTS counter (day TEXT PRIMARY KEY, n INTEGER NOT NULL)')
  }

  /** POST ?day=YYYYMMDD&limit=N  ->  {ok, count}. Increments only while below the limit. */
  fetch(request: Request): Response {
    const url = new URL(request.url)
    const day = (url.searchParams.get('day') ?? '').replace(/\D/g, '').slice(0, 8)
    const limit = Number(url.searchParams.get('limit') ?? '0')
    if (day.length !== 8 || !Number.isFinite(limit) || limit <= 0) return Response.json({ ok: false, count: 0 }, { status: 400 })
    const row = this.sql.exec('SELECT n FROM counter WHERE day = ?', day).toArray()[0]
    const n = typeof row?.['n'] === 'number' ? row['n'] : 0
    if (n >= limit) return Response.json({ ok: false, count: n })
    this.sql.exec('INSERT INTO counter (day, n) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET n = n + 1', day)
    this.sql.exec('DELETE FROM counter WHERE day < ?', String(Number(day) - 7))
    return Response.json({ ok: true, count: n + 1 })
  }
}
