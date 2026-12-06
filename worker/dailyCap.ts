/**
 * Durable Object (SQLite): one counter row per UTC day and key.
 *   key "global"  calls across all users  (limit globalLimit)
 *   key "u:<hash>" units of one caller    (limit keyLimit; the hash is of day+IP, computed by the worker)
 * A take is atomic: when either limit would be exceeded nothing is incremented.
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
    this.sql.exec('CREATE TABLE IF NOT EXISTS usage (day TEXT NOT NULL, k TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, k))')
  }

  private get(day: string, k: string): number {
    const row = this.sql.exec('SELECT n FROM usage WHERE day = ? AND k = ?', day, k).toArray()[0]
    return typeof row?.['n'] === 'number' ? row['n'] : 0
  }

  private add(day: string, k: string, by: number): void {
    this.sql.exec('INSERT INTO usage (day, k, n) VALUES (?, ?, ?) ON CONFLICT(day, k) DO UPDATE SET n = n + ?', day, k, by, by)
  }

  /** POST ?day=YYYYMMDD&globalLimit=N&key=<hash>&keyLimit=N&units=N  ->  {ok, reason?}. */
  fetch(request: Request): Response {
    const q = new URL(request.url).searchParams
    const day = (q.get('day') ?? '').replace(/\D/g, '').slice(0, 8)
    const globalLimit = Number(q.get('globalLimit') ?? '0')
    const keyLimit = Number(q.get('keyLimit') ?? '0')
    const units = Number(q.get('units') ?? '1')
    const key = (q.get('key') ?? '').replace(/[^a-z0-9]/gi, '').slice(0, 32)
    if (day.length !== 8 || !(globalLimit > 0) || !(keyLimit > 0) || !(units >= 1 && units <= 100) || !key) return Response.json({ ok: false, reason: 'bad_request' }, { status: 400 })
    if (this.get(day, 'global') + 1 > globalLimit) return Response.json({ ok: false, reason: 'global' })
    if (this.get(day, `u:${key}`) + units > keyLimit) return Response.json({ ok: false, reason: 'user' })
    this.add(day, 'global', 1)
    this.add(day, `u:${key}`, units)
    this.sql.exec('DELETE FROM usage WHERE day < ?', String(Number(day) - 2))
    return Response.json({ ok: true })
  }
}
