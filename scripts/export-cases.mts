/**
 * Owner-only, offline: exports opted-in cases from D1 into eval-case JSON files (eval sets / few-shot examples).
 * No fine-tuning. Output goes to a git-ignored folder; review before reusing anything.
 *
 *   node scripts/export-cases.mts --local [--persist-to .wrangler/state]      read the local D1 via wrangler
 *   node scripts/export-cases.mts --remote                                     read production D1 (owner, after login)
 *   node scripts/export-cases.mts --json dump.json [--feedback fb.json]        read `wrangler d1 execute --json` output
 *   options: --out eval/out/stored-cases   --min-rating 4
 *
 * Each file: { id, source: 'stored', asOf, lang, goal, context, expect: {}, reference: { strategies, rating, feedback } }.
 * `context` is the same minimized payload the AI received, so a runner can send it as-is (POST /api/analyze body:
 * { goal, lang, context }). `expect` is left empty for the owner to fill (see eval/cases/*.json for the keys).
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const arg = (name: string): string | undefined => {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 ? process.argv[i + 1] : undefined
}
const flag = (name: string): boolean => process.argv.includes(`--${name}`)

type Row = Record<string, unknown>

/** Rows from `wrangler d1 execute --json` output ([{ results: [...] }]) or a plain array of rows. */
export function rowsOf(json: unknown): Row[] {
  if (Array.isArray(json)) {
    if (json.every((x) => x && typeof x === 'object' && Array.isArray((x as { results?: unknown }).results))) return json.flatMap((x) => (x as { results: Row[] }).results)
    return json as Row[]
  }
  if (json && typeof json === 'object' && Array.isArray((json as { results?: unknown }).results)) return (json as { results: Row[] }).results
  return []
}

function query(sql: string): Row[] {
  const where = flag('remote') ? ['--remote'] : ['--local', ...(arg('persist-to') ? ['--persist-to', arg('persist-to')!] : [])]
  const out = execFileSync('npx', ['wrangler', 'd1', 'execute', 'degree-strategy', ...where, '--json', '--command', sql], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
  return rowsOf(JSON.parse(out))
}

const parse = (v: unknown): unknown => {
  try {
    return typeof v === 'string' ? JSON.parse(v) : v
  } catch {
    return null
  }
}

export function toEvalCase(row: Row, feedback: Row[]) {
  const context = parse(row.context) as { asOf?: string } | null
  return {
    id: `stored-${String(row.id).slice(0, 8)}`,
    source: 'stored' as const,
    asOf: context?.asOf ?? new Date(Number(row.created_at)).toISOString().slice(0, 10),
    lang: row.lang ?? null,
    goal: String(row.goal ?? ''),
    context,
    expect: {},
    reference: {
      programId: row.program_id ?? null,
      appVersion: row.app_version,
      rating: row.rating ?? null,
      strategies: parse(row.strategies),
      feedback: feedback.filter((f) => f.case_id === row.id).map((f) => ({ rating: f.rating ?? null, category: f.category ?? null, text: f.text ?? '' })),
    },
  }
}

const isMain = import.meta.url === `file://${process.argv[1]}`
if (isMain) {
  const minRating = Number(arg('min-rating') ?? '0')
  let cases: Row[]
  let feedback: Row[]
  const dump = arg('json')
  if (dump) {
    cases = rowsOf(JSON.parse(readFileSync(dump, 'utf8')))
    feedback = arg('feedback') ? rowsOf(JSON.parse(readFileSync(arg('feedback')!, 'utf8'))) : []
  } else if (flag('local') || flag('remote')) {
    const now = Date.now()
    cases = query(`SELECT * FROM cases WHERE expires_at > ${now} ORDER BY created_at`)
    feedback = query(`SELECT case_id, rating, category, text FROM feedback WHERE case_id IS NOT NULL AND expires_at > ${now}`)
  } else {
    console.error('Pass --local, --remote or --json <file>. See the header of this script.')
    process.exit(2)
  }
  const outDir = arg('out') ?? 'eval/out/stored-cases'
  mkdirSync(outDir, { recursive: true })
  const kept = cases.filter((r) => minRating <= 0 || Number(r.rating ?? 0) >= minRating).map((r) => toEvalCase(r, feedback))
  for (const c of kept) writeFileSync(join(outDir, `${c.id}.json`), `${JSON.stringify(c, null, 2)}\n`)
  writeFileSync(join(outDir, 'index.json'), `${JSON.stringify(kept.map((c) => ({ id: c.id, programId: c.reference.programId, rating: c.reference.rating, feedback: c.reference.feedback.length })), null, 2)}\n`)
  console.log(`exported ${kept.length} of ${cases.length} case(s) to ${outDir}`)
}
