/**
 * Synthetic-only v3 Strategy Document evaluation against the local Worker (`/api/strategy`, PatriotAI primary).
 * Never sends real student data. Output goes to eval/out/v3-latest.json (gitignored).
 *
 *   npm run eval:v3
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { buildProfile } from '../src/lib/profile.ts'
import { AUDIT_TEXT, TRANSCRIPT_TEXT } from '../src/lib/fixtures.ts'
import { SAMPLE_AUDIT, SAMPLE_GOAL_EXTRA, SAMPLE_TRANSCRIPT } from '../src/lib/sampleKorea.ts'
import { emptyConstraints, regularTermsFrom } from '../src/ai/constraints.ts'
import { runStrategyDoc, type DocTransport } from '../src/ai/strategyDoc.ts'
import type { ApiResult, StrategyDoc } from '../src/ai/schema.ts'
import { StrategyDocSchema } from '../src/ai/schema.ts'

const baseUrl = process.env.WORKER_URL ?? `http://127.0.0.1:${process.env.WORKER_PORT ?? '8787'}`

const transport: DocTransport = {
  async strategy(req): Promise<ApiResult<StrategyDoc>> {
    const res = await fetch(`${baseUrl}/api/strategy`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(req),
      signal: AbortSignal.timeout(90_000),
    })
    const body = (await res.json()) as Record<string, unknown>
    if (!res.ok || body.ok !== true) {
      return { ok: false, error: String(body.error ?? `http_${res.status}`), message: String(body.message ?? 'request failed') }
    }
    const parsed = StrategyDocSchema.safeParse(body.data)
    if (!parsed.success) return { ok: false, error: 'invalid', message: parsed.error.issues[0]?.message ?? 'invalid schema' }
    const meta = (body.meta ?? {}) as { provider?: string; model?: string; latencyMs?: number }
    return {
      ok: true,
      data: parsed.data,
      meta: { provider: meta.provider ?? 'unknown', model: meta.model ?? 'unknown', latencyMs: Number(meta.latencyMs ?? 0) },
    }
  },
}

const sampleProfile = buildProfile({ transcriptText: SAMPLE_TRANSCRIPT, auditText: SAMPLE_AUDIT })
const samplePreset = {
  ...emptyConstraints(),
  leaveTerms: regularTermsFrom('Fall 2027', 3),
  military: { terms: 3, assumed: true, start: 'Fall 2027' },
  lastN: { n: 2, campus: 'Fairfax' as const },
}
const sampleGoal = `Fall 2027부터 군복무로 3학기 휴학, 마지막 2학기는 Fairfax, GPA 올리기.\n${SAMPLE_GOAL_EXTRA.ko}`

const econProfile = buildProfile({ transcriptText: TRANSCRIPT_TEXT, auditText: AUDIT_TEXT })

const cases = [
  {
    id: 'sample-cds-ko',
    profile: sampleProfile,
    goal: sampleGoal,
    opts: {
      lang: 'ko' as const,
      preset: samplePreset,
      plan: 'light',
      life: { afterGrad: 'job-us' as const, usIntern: 'yes' as const, gpaGoal: 'scholarship' as const, budget: 'tight' as const, risk: 'safe' as const },
    },
  },
  {
    id: 'econ-fast-en',
    profile: econProfile,
    goal: 'Graduate as fast as possible with last two terms in Fairfax.',
    opts: {
      lang: 'en' as const,
      life: { afterGrad: 'job-kr' as const, gpaGoal: 'keep' as const, risk: 'bold' as const },
    },
  },
]

const results = []
for (const c of cases) {
  const t0 = Date.now()
  const out = await runStrategyDoc(c.profile, c.goal, transport, c.opts)
  const ms = Date.now() - t0
  if (!out.ok) {
    console.error(`[FAIL] ${c.id}: ${out.error} (${out.message})`)
    results.push({ id: c.id, ok: false, ms, error: out.error, message: out.message })
    continue
  }
  const row = {
    id: c.id,
    ok: true,
    ms,
    provider: out.provider,
    model: out.model,
    repaired: out.repaired,
    issueCount: out.check.issues.length,
    issues: out.check.issues,
    gradTerm: out.check.computed?.graduationTerm ?? out.doc.schedule.at(-1)?.term ?? null,
    keyLines: out.doc.keyLines,
    prioritiesCount: out.doc.priorities.length,
    scheduleTerms: out.doc.schedule.length,
    calendarCount: out.doc.calendar.length,
    advisorQuestionsCount: out.doc.advisorQuestions.length,
  }
  console.log(`[OK] ${c.id}: provider=${row.provider}/${row.model} grad=${row.gradTerm} issues=${row.issueCount} repaired=${row.repaired} (${ms}ms)`)
  results.push(row)
}

mkdirSync(new URL('../eval/out/', import.meta.url), { recursive: true })
writeFileSync(new URL('../eval/out/v3-latest.json', import.meta.url), JSON.stringify({ at: new Date().toISOString(), baseUrl, results }, null, 2))
console.log('Saved eval/out/v3-latest.json')
if (results.some((r) => !r.ok)) process.exit(1)
