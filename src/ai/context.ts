import { formatTerm, nextPlanningTerm, nextTerms } from '../lib/terms.ts'
import { controlCharsRe } from '../lib/ctrl.ts'
import { cleanForAi, scrubText } from '../lib/deidentify.ts'
import { computeStanding, creditSummary, parseTerm, compareTerms } from '../lib/engine.ts'
import { computeFindings, openNeedCodes, type Finding } from '../lib/findings.ts'
import { walkBlocks } from '../lib/match.ts'
import type { AcademicProfile, CourseAttempt, RequirementBlock, StillNeededOption } from '../lib/types.ts'
import { codesIn } from './prereqs.ts'
import { parseGoalConstraints, regularTermsFrom } from './constraints.ts'
import { prereqMapFor, renderChains, renderPolicies, renderProgram, resolveProgram, selectPolicyIds, getProgram, KNOWLEDGE_CHECKED } from './knowledge.ts'
import type { AnalyzeRequest, ContextPayload } from './schema.ts'

/** Target for the rendered context (profile + knowledge), in estimated tokens. */
export const CONTEXT_TOKEN_BUDGET = 3000

/** Rough token estimate. Course codes and Korean text are token-dense, so this errs high (chars / 3). */
export function estimateTokens(s: string): number {
  return Math.ceil(s.length / 3)
}

/* ---------- compact course strings ---------- */

function shortTerm(term: string): string {
  const t = parseTerm(term)
  if (!t) return '-'
  return `${t.season === 'Spring' ? 'S' : t.season === 'Summer' ? 'U' : 'F'}${String(t.year).slice(2)}`
}

/** "CDS 101 A F25" (plus "4cr" when not 3 credits). */
export function compactCourse(a: Pick<CourseAttempt, 'code' | 'grade' | 'term' | 'credits' | 'status'>): string {
  const g = a.grade ?? (a.status === 'in_progress' ? 'IP' : a.status === 'transfer' || a.status === 'test' ? 'T' : '-')
  return `${a.code} ${g} ${shortTerm(a.term)}${a.credits !== 3 ? ` ${a.credits}cr` : ''}`
}

/* ---------- requirement lines ---------- */

function describeNeed(o: StillNeededOption): string {
  const what = o.codes.join('|')
  const pats = [...o.patterns, ...o.attributes].join(', ')
  const unit = o.unit === 'courses' ? 'crs' : 'cr'
  return `${o.mode === 'atMost' ? 'max' : 'min'} ${o.quantity} ${unit} of ${[what, pats].filter(Boolean).join(' + ') || '?'}`
}

function remainingLines(profile: AcademicProfile): { remaining: string[]; satisfied: string[] } {
  const pii = profile.pii
  const remaining: string[] = []
  const satisfied: string[] = []
  const walk = (blocks: readonly RequirementBlock[], path: string[]): void => {
    for (const b of blocks) {
      const title = cleanForAi(b.title, pii, 70)
      const here = [...path, title]
      if (b.status === 'complete') {
        satisfied.push(here.at(-1) ?? title)
        continue
      }
      const needs = b.stillNeeded.options.map(describeNeed)
      const taking = b.courses.filter((c) => c.state === 'in_progress' || c.state === 'registered' || c.state === 'planned').map((c) => `${c.code}(${c.state === 'planned' ? 'planned' : 'now'})`)
      const cr = b.creditsRequired ? ` ${b.creditsApplied ?? 0}/${b.creditsRequired}cr` : ''
      if (needs.length > 0 || b.children.length === 0) {
        const line = `${here.slice(-2).join(' > ')} [${b.status}${cr}]${needs.length ? `: ${needs.join('; ')}` : ''}${taking.length ? ` | taking ${taking.slice(0, 8).join(',')}` : ''}`
        remaining.push(line)
      }
      walk(b.children, here)
    }
  }
  walk(profile.requirements, [])
  return { remaining, satisfied }
}

/* ---------- term inference ---------- */

function inferTerms(profile: AcademicProfile, asOf: string): { current: string | null; next: string } {
  const inProg = profile.attempts.filter((a) => a.status === 'in_progress' && parseTerm(a.term)).map((a) => a.term)
  const current = inProg.sort(compareTerms).at(-1) ?? null
  const standing = computeStanding(profile.attempts)
  const base = current ?? standing.lastCompletedTerm
  const next = nextPlanningTerm(new Date(`${asOf}T00:00:00Z`), base)
  return { current, next }
}

/* ---------- payload ---------- */

export interface ContextOptions {
  /** YYYY-MM-DD. Defaults to today. */
  asOf?: string
  budgetTokens?: number
  lang?: 'ko' | 'en'
  /** Military service length (semesters) from the goal form, used when the goal text states none. */
  militaryTerms?: number
}

const clean = (s: string | undefined | null, profile: AcademicProfile, n: number): string => cleanForAi(s, profile.pii, n)

export function buildContextPayload(profile: AcademicProfile, goal: string, opts: ContextOptions = {}): ContextPayload {
  const asOf = opts.asOf ?? new Date().toISOString().slice(0, 10)
  const program = resolveProgram(profile.student)
  const prereqs = prereqMapFor(program?.id).map
  const standing = computeStanding(profile.attempts)
  const sum = creditSummary(profile.attempts)
  const terms = inferTerms(profile, asOf)
  const { remaining, satisfied } = remainingLines(profile)
  const hasAudit = profile.sources.audit === true && profile.requirements.length > 0

  const byTerm = (a: CourseAttempt, b: CourseAttempt): number => compareTerms(a.term, b.term)
  const completed = profile.attempts.filter((a) => a.status === 'completed' && /^[A-Z]{2,5} [A-Z]?\d{3}[A-Z]?$/.test(a.code)).sort(byTerm)
  const inProg = profile.attempts.filter((a) => a.status === 'in_progress' && /^[A-Z]{2,5} [A-Z]?\d{3}[A-Z]?$/.test(a.code))
  const transfer = profile.attempts.filter((a) => (a.status === 'transfer' || a.status === 'test') && /^[A-Z]{2,5} [A-Z]?\d{3}[A-Z]?$/.test(a.code))

  // chains for what is still needed
  const want = new Set<string>(openNeedCodes(profile))
  if (program) for (const v of Object.values(program.keyCourses)) for (const c of Array.isArray(v) ? v : [v]) for (const x of codesIn(c)) want.add(x)
  const have = new Set(profile.attempts.filter((a) => a.status !== 'in_progress' && (a.grade === null || !['F', 'W'].includes(a.grade))).map((a) => a.code))
  for (const c of have) want.delete(c)
  const chains = renderChains(program?.id, want, 24).lines

  const findings: Finding[] = computeFindings(profile, { prereqs, lang: opts.lang ?? 'ko', startTerm: terms.next })
  const codeFindings = findings.slice(0, 6).map((f) => `[${f.severity}|${f.basis}] ${f.title}`.slice(0, 150))

  const mainBlock = (() => {
    let g: number | undefined
    walkBlocks(profile.requirements, (b) => {
      if (g === undefined && b.pgpa !== undefined && (b.kind === 'major' || b.kind === 'degree')) g = b.pgpa
    })
    return g
  })()

  const notes = profile.warnings.slice(0, 6).map((w) => clean(w.message, profile, 140))
  const military = parseGoalConstraints(goal, { asOf, nextTerm: terms.next, currentTerm: terms.current ?? undefined, militaryTerms: opts.militaryTerms }).military
  if (military) {
    const terms = military.start ? regularTermsFrom(military.start, military.terms) : []
    notes.unshift(
      `MILITARY LEAVE (code): ${military.terms} consecutive leave terms${terms.length ? `: ${terms.join(', ')}` : ''}${military.assumed ? '. Length ASSUMED (not stated): label as assumption' : ''}. No courses in them.`.slice(0, 160),
    )
  }
  if (!hasAudit) notes.unshift('No degree audit was provided: remaining requirements are UNKNOWN. Use only the program knowledge and mark requirement claims as estimate/confirm.')
  if (profile.sources.transcript !== true && profile.attempts.length === 0) notes.unshift('No transcript data: completed courses are unknown.')

  const student = profile.student
  const payload: ContextPayload = {
    asOf,
    student: {
      programId: program?.id,
      program: clean([...student.program, ...student.majors].join(' / ') || program?.name || 'unknown', profile, 160),
      concentration: clean([...student.program, ...student.majors, ...student.minors].join(' '), profile, 80) || undefined,
      catalogYear: student.catalogYear ? clean(student.catalogYear, profile, 30) : undefined,
      campus: student.campus ? clean(student.campus, profile, 40) : undefined,
      classStanding: student.classStanding ? clean(student.classStanding, profile, 30) : undefined,
    },
    standing: {
      gpa: standing.gpa,
      gpaHours: standing.gpaHours,
      earnedCredits: standing.earnedCredits,
      upperLevelCredits: standing.upperLevelCredits,
      inProgressCredits: standing.inProgressCredits,
      transferCredits: standing.transferCredits,
      creditsToGraduate: sum.creditsRemaining,
      upperToGraduate: sum.upperRemaining,
      lastCompletedTerm: standing.lastCompletedTerm,
      currentTerm: terms.current,
      nextTerm: terms.next,
      programGpa: mainBlock,
    },
    completed: completed.slice(-150).map(compactCourse),
    inProgress: inProg.slice(0, 30).map(compactCourse),
    transfer: transfer.slice(0, 60).map(compactCourse),
    remaining: remaining.slice(0, 80),
    satisfied: satisfied.slice(0, 40),
    chains: chains.map((c) => (c.length > 180 ? `${c.slice(0, 179)}…` : c)),
    exceptions: profile.exceptions.slice(0, 10).map((e) => clean(e, profile, 160)),
    notes: notes.filter(Boolean).slice(0, 10),
    codeFindings,
    policyIds: selectPolicyIds(goal, program?.id),
  }
  return fitBudget(payload, opts.budgetTokens ?? CONTEXT_TOKEN_BUDGET)
}

/** Shrinks the payload step by step until the rendered context fits the budget. */
export function fitBudget(payload: ContextPayload, budget: number): ContextPayload {
  const p: ContextPayload = { ...payload, ruleChars: payload.ruleChars ?? 420 }
  const fits = (): boolean => estimateTokens(renderContext(p)) <= budget
  // Academic constraints must survive token reduction. Compress wording before dropping evidence.
  const steps: (() => void)[] = [
    () => (p.ruleChars = 300),
    () => (p.ruleChars = 220),
    () => (p.ruleChars = 150),
  ]
  for (const step of steps) {
    if (fits()) break
    step()
  }
  return p
}

/* ---------- rendering (identical on client and worker) ---------- */

export function renderContext(c: ContextPayload): string {
  const s = c.standing
  const prog = getProgram(c.student.programId)
  const lines: string[] = []
  lines.push(`TODAY ${c.asOf} | current term: ${s.currentTerm ?? 'none (between terms)'} | next term: ${s.nextTerm} | last completed: ${s.lastCompletedTerm ?? 'none'}`)
  lines.push(
    `STUDENT: ${c.student.program}${c.student.catalogYear ? ` | catalog ${c.student.catalogYear}` : ''}${c.student.campus ? ` | campus ${c.student.campus}` : ''}${c.student.classStanding ? ` | ${c.student.classStanding}` : ''}`,
  )
  lines.push(
    `NUMBERS (computed by code, trust these): GPA ${s.gpa === null ? 'n/a' : s.gpa.toFixed(2)} (${s.gpaHours} GPA hrs)${s.programGpa !== undefined ? ` | program GPA ${s.programGpa.toFixed(2)}` : ''} | earned ${s.earnedCredits} cr (upper ${s.upperLevelCredits}, transfer/test ${s.transferCredits}) | in progress ${s.inProgressCredits} cr | still needed for 120/45: ${s.creditsToGraduate} cr total, ${s.upperToGraduate} cr upper-level`,
  )
  const need = Math.max(s.creditsToGraduate, s.upperToGraduate)
  const start = parseTerm(s.nextTerm)
  if (need > 0 && start) {
    const finish = (perTerm: number): string => {
      const n = Math.ceil(need / perTerm)
      return n <= 1 ? formatTerm(start) : formatTerm(nextTerms(start, n - 1, { includeSummer: false }).at(-1) ?? start)
    }
    lines.push(`PLAN LENGTH (computed by code): ${need} cr still needed = ${Math.ceil(need / 15)} regular terms at 15 cr, ending ${finish(15)} (${finish(18)} at the 18 cr maximum), fall/spring only; summers can end it earlier. A plan short of ${need} cr is incomplete; leave terms add to the length.`)
  }
  if (c.completed.length) lines.push(`COMPLETED (code grade term): ${c.completed.join('; ')}`)
  if (c.inProgress.length) lines.push(`IN PROGRESS: ${c.inProgress.join('; ')}`)
  if (c.transfer.length) lines.push(`TRANSFER/TEST: ${c.transfer.join('; ')}`)
  if (c.remaining.length) lines.push(`REMAINING REQUIREMENTS (from the student's degree audit):\n${c.remaining.map((r) => `- ${r}`).join('\n')}`)
  if (c.satisfied.length) lines.push(`ALREADY COMPLETE (audit): ${c.satisfied.join('; ')}`)
  if (c.exceptions.length) lines.push(`AUDIT EXCEPTIONS: ${c.exceptions.join(' | ')}`)
  if (c.notes.length) lines.push(`DATA NOTES: ${c.notes.join(' | ')}`)
  if (c.codeFindings.length) lines.push(`ALREADY FOUND BY CODE (do not repeat; add NEW ones):\n${c.codeFindings.map((f) => `- ${f}`).join('\n')}`)
  if (c.chains.length) lines.push(`PREREQUISITE CHAINS (catalog, for unfinished courses):\n${c.chains.map((x) => `- ${x}`).join('\n')}`)
  if (prog) lines.push(`PROGRAM KNOWLEDGE (checked ${KNOWLEDGE_CHECKED}; the student's audit overrides it):\n${renderProgram(prog.id, c.student.concentration)}`)
  const pol = renderPolicies(c.policyIds, c.ruleChars ?? 420)
  if (pol) lines.push(`POLICIES (Catalog 2026-27 / Mason Korea${c.student.catalogYear ? `; student's catalog year is ${c.student.catalogYear}, rules may differ` : ''}):\n${pol}`)
  return lines.join('\n')
}

/** Builds the request body for POST /api/analyze. */
export function buildAnalyzeRequest(profile: AcademicProfile, goal: string, opts: ContextOptions & { turnstileToken?: string } = {}): AnalyzeRequest {
  const cleanGoal = scrubText(goal, profile.pii)
    .replace(controlCharsRe(), ' ')
    .replace(/[ \t]+/g, ' ')
    .trim()
    .slice(0, 6000)
  return {
    goal: cleanGoal || '(no goal given)',
    lang: opts.lang ?? (/[가-힯]/.test(cleanGoal) ? 'ko' : 'en'),
    context: buildContextPayload(profile, cleanGoal, opts),
    turnstileToken: opts.turnstileToken,
  }
}
