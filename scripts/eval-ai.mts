/**
 * Synthetic-only AI quality eval. Runs the real pipeline (context -> worker -> validation -> repair)
 * against a locally running worker and prints one row per case. Never sends real student data.
 *
 *   npx wrangler dev --local --ip 127.0.0.1 --port 8787 --env-file api.dev.vars --var PROVIDER_ORDER:gemini,groq
 *   npm run eval -- [--url http://127.0.0.1:8787] [--cases id1,id2] [--tag label] [--spacing 8] [--no-repair] [--consent] [--pipeline v2]
 *
 * Metrics are computed here from the engine and the case's own `expect` block, independent of the
 * pipeline's validators, so numbers stay comparable across pipeline changes. Output JSON goes to eval/out/.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { buildProfile } from '../src/lib/profile.ts'
import { AUDIT_TEXT, TRANSCRIPT_TEXT } from '../src/lib/fixtures.ts'
import { validatePlan } from '../src/lib/engine.ts'
import { compareTerms, normalizeTerm } from '../src/lib/terms.ts'
import { prereqMapFor, resolveProgram } from '../src/ai/knowledge.ts'
import { httpTransport, runAnalysis, type Transport } from '../src/ai/pipeline.ts'
import { runAnalysisV2 } from '../src/ai/pipelineV2.ts'
import type { ApiResult } from '../src/ai/schema.ts'

interface Case {
  id: string
  sample: 'econ'
  asOf: string
  goal: string
  expect: { leaveTerms?: string[]; lastNFairfax?: number; nextTermStudy?: boolean }
}

const arg = (name: string): string | undefined => {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 ? process.argv[i + 1] : undefined
}
const flag = (name: string): boolean => process.argv.includes(`--${name}`)

const url = arg('url') ?? 'http://127.0.0.1:8787'
const tag = arg('tag') ?? 'run'
const spacingMs = Number(arg('spacing') ?? '8') * 1000
const only = arg('cases')?.split(',')
const casesDir = new URL('../eval/cases/', import.meta.url)
const cases: Case[] = readdirSync(casesDir)
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => JSON.parse(readFileSync(new URL(f, casesDir), 'utf8')) as Case)
  .filter((c) => c.sample === 'econ') // stored cases from scripts/export-cases.mts carry a context instead
  .filter((c) => !only || only.includes(c.id))

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** Retries one provider throttle (waits the advertised reset, at most 60 s), like the browser client. */
function withRetryAfter(inner: Transport, log: { calls: number; providers: string[]; throttled: number }): Transport {
  async function call<T>(f: () => Promise<ApiResult<T>>): Promise<ApiResult<T>> {
    for (let attempt = 0; ; attempt++) {
      log.calls++
      const r = await f()
      if (r.ok) {
        log.providers.push(`${r.meta.provider}/${r.meta.model}`)
        return r
      }
      const wait = Math.max(0, ...(r.failed ?? []).map((a) => (a as { retryAfterSeconds?: number }).retryAfterSeconds ?? 0))
      if (r.error === 'provider_rate_limit' || (r.failed?.length && r.failed.every((a) => a.reason === 'http_429'))) {
        log.throttled++
        if (attempt === 0 && wait > 0 && wait <= 30) {
          await sleep(wait * 1000 + 250)
          continue
        }
      }
      return r
    }
  }
  return { analyze: (req) => call(() => inner.analyze(req)), revise: (req) => call(() => inner.revise(req)), advise: (req) => call(() => (inner.advise as NonNullable<Transport['advise']>)(req)) }
}

const rows: Record<string, unknown>[] = []
for (const [n, c] of cases.entries()) {
  if (n > 0) await sleep(spacingMs)
  const profile = buildProfile({ transcriptText: TRANSCRIPT_TEXT, auditText: AUDIT_TEXT })
  const prereqs = prereqMapFor(resolveProgram(profile.student)?.id).map
  const log = { calls: 0, providers: [] as string[], throttled: 0 }
  // --consent: synthetic cases only, lets consent-gated free providers (Gemini free key) run, like a student who ticked the box.
  const fetchFn: typeof fetch = flag('consent')
    ? (input, init) => fetch(input, { ...init, body: JSON.stringify({ ...(JSON.parse(String(init?.body ?? '{}')) as object), consent: true }) })
    : (...a) => fetch(...a)
  const transport = withRetryAfter(httpTransport(url, fetchFn, 100_000), log)
  const t0 = Date.now()
  const res = await (arg('pipeline') === 'v2' ? runAnalysisV2 : runAnalysis)(profile, c.goal, transport, { asOf: c.asOf, lang: /[가-힯]/.test(c.goal) ? 'ko' : 'en', repair: !flag('no-repair') })
  const latencyMs = Date.now() - t0
  if (!res.ok) {
    rows.push({ id: c.id, ok: false, error: res.error, calls: log.calls, throttled: log.throttled, latencyMs })
    console.log(`${c.id.padEnd(22)} FAILED ${res.error} (calls ${log.calls}, throttled ${log.throttled}, ${(latencyMs / 1000).toFixed(0)}s)`)
    continue
  }
  const strategies = res.state.response.strategies
  const korean = /[가-힯]/.test(c.goal)
  const per = strategies.map((s) => {
    const plan = s.semesters.map((m) => ({ term: normalizeTerm(m.term) || m.term, kind: m.kind, courses: m.kind === 'leave' ? [] : m.courses.map((x) => ({ code: x.code.trim().toUpperCase(), credits: x.credits })) }))
    const v = validatePlan(profile, plan, { prereqs })
    const study = s.semesters.filter((m) => m.kind === 'study' && m.courses.length > 0).sort((a, b) => compareTerms(a.term, b.term))
    const lastN = c.expect.lastNFairfax ? study.slice(-c.expect.lastNFairfax) : []
    const campusViol = c.expect.lastNFairfax ? (lastN.length < c.expect.lastNFairfax ? c.expect.lastNFairfax - lastN.length : lastN.filter((m) => m.campus !== 'Fairfax').length) : 0
    const leaveViol = (c.expect.leaveTerms ?? []).filter((t) => {
      const m = s.semesters.find((x) => normalizeTerm(x.term) === t)
      return !m || !(m.kind === 'leave' || m.kind === 'intern') || m.courses.length > 0
    }).length
    const all = s.semesters.flatMap((m) => m.courses.map((x) => x.code.trim().toUpperCase()))
    const ordered = s.semesters.filter((m) => m.kind !== 'leave' && m.kind !== 'intern' && m.courses.length > 0).sort((a, b) => compareTerms(a.term, b.term))
    const lastBig = ordered.slice(-2).filter((m) => m.courses.length > 6).length
    const placeholders = all.filter((x) => /^FREE \d{3}$/.test(x) || /자유|상급|선택|elective/i.test(x)).length
    return {
      id: s.id,
      short: v.creditsShortfall,
      upperShort: v.upperShortfall,
      dup: v.issues.filter((i) => i.kind === 'duplicate_in_plan').length,
      errors: v.issues.filter((i) => i.severity === 'error').length,
      campusViol,
      leaveViol,
      otherCampus: s.semesters.filter((m) => m.campus === 'Other').length,
      phReq: s.semesters.flatMap((m) => m.courses).filter((x) => /^FREE \d{3}$/.test(x.code.trim().toUpperCase()) && x.satisfies.length > 0).length,
      plan: s.semesters.map((m) => `${m.term} ${m.campus[0] ?? '?'}${m.kind[0] ?? '?'} ${m.courses.reduce((n, x) => n + x.credits, 0)}`).join(' | '),
      placeholders,
      courses: all.length,
      terms: s.semesters.length,
      lastBig,
      filled: s.semesters.flatMap((m) => m.courses).filter((x) => (x as { source?: string }).source === 'code-fill').reduce((n, x) => n + x.credits, 0),
      maxTerm: Math.max(0, ...s.semesters.map((m) => m.courses.reduce((n, x) => n + x.credits, 0))),
      nextTermStudy: c.expect.nextTermStudy ? Number(s.semesters.some((m) => normalizeTerm(m.term) === res.state.context.standing.nextTerm && m.kind === 'study' && m.courses.length > 0)) : null,
      summerOver: s.semesters.filter((m) => /^summer/i.test(m.term) && m.courses.reduce((n, x) => n + x.credits, 0) > 12).length,
      koName: korean && !/[가-힯]/.test(s.name) ? 1 : 0,
      koProse: korean ? [...s.pros, ...s.cons, ...s.risks].filter((x) => !/[가-힯]/.test(x.text)).length : 0,
    }
  })
  // independent trust metrics on the AI wording the app would show
  const held = new Set(profile.attempts.filter((a) => a.status !== 'completed' || (a.grade !== null && !/^(F|W|IN|NC)/.test(a.grade))).map((a) => a.code))
  const texts = [
    ...res.state.response.findings.map((f) => ({ text: `${f.title} ${f.detail}`, basis: f.basis as string, ruleId: (f as { ruleId?: string }).ruleId })),
    ...strategies.flatMap((s) => [...s.cons, ...s.risks].map((x) => ({ text: x.text, basis: x.basis as string, ruleId: (x as { ruleId?: string }).ruleId }))),
  ]
  const codesOf = (t: string) => [...t.matchAll(/\b([A-Z]{2,5}) ?(\d{3}[A-Z]?)\b/g)].map((m) => `${m[1]} ${m[2]}`)
  const falsePrereq = texts.filter((x) => /선행|prereq/i.test(x.text) && /미이수|미충족|부족|이수하지|못했|not (?:yet )?(?:been )?(?:met|completed|taken|satisfied)|missing|unmet/i.test(x.text) && codesOf(x.text).length > 0 && codesOf(x.text).every((c) => held.has(c))).length
  const officialNoCite = texts.filter((x) => x.basis === 'official' && !x.ruleId && !/[a-z]+-[a-z-]+/.test(x.text)).length
  const koFindings = korean ? res.state.response.findings.filter((f) => !/[가-힯]/.test(`${f.title}${f.detail}`)).length : 0
  const assumedMilitary = /군|입대|military/i.test(c.goal) ? res.state.response.findings.some((f) => f.basis === 'assumption' && /군|military/i.test(f.title)) : null
  const row = {
    id: c.id,
    ok: true,
    providers: [...new Set(log.providers)].join(','),
    calls: log.calls,
    throttled: log.throttled,
    latencyMs,
    repaired: res.state.repaired,
    repairRounds: (res.state as { repairRounds?: number }).repairRounds ?? (res.state.repaired ? 1 : 0),
    strategies: strategies.length,
    pipelineSevere: res.state.validation.severe.length,
    severe: res.state.validation.severe,
    per,
    falsePrereq,
    officialNoCite,
    koFindings,
    assumedMilitary,
    verification: (res.state as { verification?: unknown }).verification ?? null,
  }
  rows.push(row)
  const fmt = per.map((p) => `${p.id}: short ${p.short}/${p.upperShort}u dup${p.dup} err${p.errors} campusV${p.campusViol} leaveV${p.leaveViol} other${p.otherCampus} free${p.placeholders}/${p.courses} freeReq${p.phReq} lastBig${p.lastBig} koName${p.koName} koProse${p.koProse} filled${p.filled} maxTerm${p.maxTerm} nextTermStudy${p.nextTermStudy} summerOver${p.summerOver}`).join(' | ')
  const trust = `falsePrereq ${falsePrereq} officialNoCite ${officialNoCite} koFindings ${koFindings} militaryAssumptionShown ${assumedMilitary}`
  console.log(`${c.id.padEnd(22)} strat ${strategies.length} sev ${row.pipelineSevere} calls ${log.calls} (429 x${log.throttled}) ${(latencyMs / 1000).toFixed(0)}s ${row.providers} ${row.repaired ? `repaired(${row.repairRounds})` : 'no-repair'}\n   ${fmt}\n   ${trust}`)
  if (flag('plans')) for (const p of per) console.log(`   plan ${p.id}: ${p.plan}`)
}
mkdirSync(new URL('../eval/out/', import.meta.url), { recursive: true })
const out = new URL(`../eval/out/eval-${tag}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`, import.meta.url)
writeFileSync(out, JSON.stringify({ tag, url, at: new Date().toISOString(), rows }, null, 1))
console.log(`wrote ${out.pathname.replace(process.cwd(), '.')}`)
