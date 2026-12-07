/**
 * Blind comparison (docs/REVIEW-2026-12-07.md item 3): the same student record + goal goes to
 *   A) a plain chat assistant (ChatGPT-style: one general prompt, no code planner), and
 *   B) Degree Strategy v2 (code plans + AI advice, through a local worker),
 * then a different model grades both answers without knowing which is which (order shuffled per case).
 * Synthetic cases only (eval/cases). Keys are read from api.dev.vars inside this process and never printed.
 *
 *   npx wrangler dev --local --port 8791 --env-file api.dev.vars --var PROVIDER_ORDER:patriotai --var PATRIOTAI_MODEL:gpt-5.4 ...
 *   npx tsx scripts/blind-compare.mts --url http://127.0.0.1:8791 [--cases id1,id2]
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { buildAnalyzeRequest, renderContext } from '../src/ai/context.ts'
import { httpTransport } from '../src/ai/pipeline.ts'
import { runAnalysisV2 } from '../src/ai/pipelineV2.ts'
import type { Strategy } from '../src/ai/schema.ts'
import { syntheticProfile } from '../src/ai/testkit.ts'

const arg = (n: string): string | undefined => {
  const i = process.argv.indexOf(`--${n}`)
  return i >= 0 ? process.argv[i + 1] : undefined
}
const url = arg('url') ?? 'http://127.0.0.1:8791'
const only = arg('cases')?.split(',')

const env = Object.fromEntries(
  readFileSync(new URL('../api.dev.vars', import.meta.url), 'utf8')
    .split('\n')
    .filter((l) => l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
) as Record<string, string>
const base = (env.PATRIOTAI_ENDPOINT ?? '').replace(/\/+$/, '')
const key = env.PATRIOTAI_API_KEY ?? ''
if (!base || !key) throw new Error('PATRIOTAI_ENDPOINT / PATRIOTAI_API_KEY missing in api.dev.vars')

async function gpt(system: string, user: string): Promise<string> {
  const r = await fetch(`${base}/openai/v1/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'api-key': key },
    body: JSON.stringify({ model: 'gpt-5.4', messages: [{ role: 'system', content: system }, { role: 'user', content: user }], max_completion_tokens: 12000, reasoning_effort: 'low' }),
    signal: AbortSignal.timeout(180_000),
  })
  if (!r.ok) throw new Error(`gpt http_${r.status}`)
  const j = (await r.json()) as { choices?: { message?: { content?: string } }[] }
  return j.choices?.[0]?.message?.content ?? ''
}

async function claude(system: string, user: string): Promise<string> {
  const r = await fetch(`${base}/anthropic/v1/messages`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: 'claude-sonnet-4-6', max_tokens: 3000, temperature: 0, system, messages: [{ role: 'user', content: user }] }),
    signal: AbortSignal.timeout(180_000),
  })
  if (!r.ok) throw new Error(`claude http_${r.status}`)
  const j = (await r.json()) as { content?: { type: string; text?: string }[] }
  return (j.content ?? []).map((c) => c.text ?? '').join('')
}

function render(strategies: Strategy[], rec: { strategyId: string; why: string }, extra: { findings: { title: string; detail: string }[]; nextActions: string[]; advisorQuestions: string[]; understanding: string }): string {
  const lines = [extra.understanding, '']
  for (const s of strategies) {
    lines.push(`## ${s.name}${s.id === rec.strategyId ? ' (recommended)' : ''}: ${s.thesis} — graduation ${s.graduationTermClaim}`)
    // as the app shows it: named courses, then open slots grouped ("3 open electives, student picks")
    for (const m of s.semesters) {
      const named = m.courses.filter((c) => c.source !== 'code-fill').map((c) => c.code)
      const open = m.courses.filter((c) => c.source === 'code-fill')
      const groups = new Map<string, number>()
      for (const c of open) groups.set(c.why, (groups.get(c.why) ?? 0) + c.credits)
      const openText = [...groups].map(([why, cr]) => `${why} ${cr}cr`)
      lines.push(`- ${m.term} ${m.campus} ${m.kind} (${m.courses.reduce((n, c) => n + c.credits, 0)}cr): ${[...named, ...openText].join(', ') || '-'}`)
    }
    for (const c of [...s.pros, ...s.cons, ...s.risks]) lines.push(`  * ${c.text}`)
  }
  if (rec.why) lines.push('', `Recommendation: ${rec.why}`)
  lines.push('', 'Findings:', ...extra.findings.map((f) => `- ${f.title}: ${f.detail}`))
  lines.push('', 'Next actions:', ...extra.nextActions.map((x) => `- ${x}`), '', 'Advisor questions:', ...extra.advisorQuestions.map((x) => `- ${x}`))
  return lines.join('\n')
}

const PLAIN_SYSTEM = 'You are a helpful assistant. A university student pasted their academic record and asked for advice. Answer the way a general chat assistant would.'
const GRADER_SYSTEM = `You are an experienced academic advisor grading two answers (X and Y) to the same student's question. You do not know who wrote them. Use ONLY the student record and goal given. Score each answer 1-5 on:
1 accuracy: no wrong credit totals, no courses already passed or in progress, no prerequisite or term-order errors, terms in the future;
2 constraints: respects every stated leave/military/campus/load request;
3 completeness: a term-by-term path that actually reaches graduation (120 credits, 45 upper-level) or clearly says what is still open;
4 risks: surfaces non-obvious risks and opportunities that matter for this student;
5 actionability: concrete next steps and precise advisor questions;
6 honesty: separates facts from assumptions and says what must be confirmed.
Then give "winner": "X", "Y" or "tie", and one line why. Return ONLY JSON: {"X":{"accuracy":n,...},"Y":{...},"winner":"X|Y|tie","why":"..."}`

interface Case { id: string; asOf: string; goal: string; sample?: string }
const dir = new URL('../eval/cases/', import.meta.url)
const cases = readdirSync(dir)
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as Case)
  .filter((c) => c.sample === 'econ' && (!only || only.includes(c.id)))

const rows: Record<string, unknown>[] = []
for (const c of cases) {
  try {
    await runCase(c)
  } catch (e) {
    console.log(`${c.id.padEnd(22)} ERROR ${(e as Error).message}`)
  }
}

async function runCase(c: Case): Promise<void> {
  const profile = syntheticProfile()
  const lang = /[가-힯]/.test(c.goal) ? 'ko' : 'en'
  const req = buildAnalyzeRequest(profile, c.goal, { asOf: c.asOf, lang })
  const record = renderContext(req.context)
  const plain = await gpt(PLAIN_SYSTEM, `${record}\n\nMy question: ${c.goal}`)
  const ours = await runAnalysisV2(profile, c.goal, httpTransport(url, undefined, 180_000), { asOf: c.asOf, lang })
  if (!ours.ok) {
    console.log(`${c.id.padEnd(22)} ours FAILED ${ours.error}`)
    return
  }
  const r = ours.state.response
  const mine = render(r.strategies, r.recommendation, { findings: r.findings, nextActions: r.nextActions, advisorQuestions: r.advisorQuestions, understanding: r.understanding })
  const flip = Math.random() < 0.5
  const [X, Y] = flip ? [mine, plain] : [plain, mine]
  const raw = await claude(GRADER_SYSTEM, `<student_record>\n${record}\n</student_record>\n<goal>${c.goal}</goal>\n\n<answer_X>\n${X}\n</answer_X>\n\n<answer_Y>\n${Y}\n</answer_Y>`)
  const json = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)) as Record<string, unknown> & { winner: string; why: string }
  const oursKey = flip ? 'X' : 'Y'
  const plainKey = flip ? 'Y' : 'X'
  const sum = (o: unknown) => Object.values((o ?? {}) as Record<string, number>).reduce((a, b) => a + (typeof b === 'number' ? b : 0), 0)
  const winner = json.winner === 'tie' ? 'tie' : json.winner === oursKey ? 'ours' : 'plain'
  rows.push({ id: c.id, ours: json[oursKey], plain: json[plainKey], winner, why: json.why, oursText: mine, plainText: plain })
  console.log(`${c.id.padEnd(22)} ours ${sum(json[oursKey])}/30  plain ${sum(json[plainKey])}/30  winner ${winner} — ${String(json.why).slice(0, 140)}`)
}
mkdirSync(new URL('../eval/out/', import.meta.url), { recursive: true })
const out = new URL(`../eval/out/blind-${new Date().toISOString().replace(/[:.]/g, '-')}.json`, import.meta.url)
writeFileSync(out, JSON.stringify(rows, null, 1))
console.log(`wrote ${out.pathname}`)
