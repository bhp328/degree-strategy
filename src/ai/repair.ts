import { creditSummary } from '../lib/engine.ts'
import { openNeedCodes } from '../lib/findings.ts'
import { compareTerms, formatTerm, nextTerm, parseTerm, type Term } from '../lib/terms.ts'
import type { AcademicProfile } from '../lib/types.ts'
import { shapeOf } from './compare.ts'
import { describeConstraints, type GoalConstraints, type RuleCampus } from './constraints.ts'
import type { Strategy } from './schema.ts'
import { normalizeCode, type StrategyIssue, type ValidatedStrategy, type ValidationReport } from './validate.ts'

/**
 * Prescriptive repair requests. Everything a model would otherwise have to count or guess is computed here:
 * which terms to append, how many credits each needs, which campus they use, which duplicate to replace and
 * which concrete courses are still unplanned. The model only has to write the course rows.
 */

export interface RepairRequest {
  issues: string[]
  request: string
  /** Ids the repair is expected to return (existing ones to change; new ones to add). */
  targetIds: string[]
}

/** Lower is better. Credit gaps count 1:1, upper-level gaps 2:1; any other hard error costs 12 (about four courses). */
export function strategyScore(v: ValidatedStrategy): number {
  const other = v.issues.filter((i) => i.severity === 'error' && i.kind !== 'plan_short').length
  // upper-level credits are the harder gap (they need 300+ courses and prerequisites), so they count double
  return v.computed.creditsShortfall + v.computed.upperShortfall * 2 + other * 12
}

const hasErrors = (v: ValidatedStrategy): boolean => v.issues.some((i) => i.severity === 'error')

/** Ids to repair, worst first; a missing second strategy comes last as a new id. One id per model call. */
export function repairTargets(report: ValidationReport, allowNew = true): string[] {
  const ids = [...report.strategies].filter(hasErrors).sort((a, b) => strategyScore(b) - strategyScore(a)).map((v) => v.strategy.id)
  if (allowNew && report.strategies.length < 2) {
    const used = new Set(report.strategies.map((v) => v.strategy.id))
    ids.push(['B', 'C', 'D', 'A'].find((x) => !used.has(x)) ?? 'B')
  }
  return ids
}

/** Terms the repair of one strategy touches: terms named by its errors plus the last two (where terms get appended). */
export function affectedTerms(v: ValidatedStrategy): Set<string> {
  const out = new Set<string>()
  for (const i of v.issues) if (i.severity === 'error' && i.term) out.add(i.term)
  for (const m of [...v.strategy.semesters].sort((a, b) => compareTerms(a.term, b.term)).slice(-2)) out.add(m.term)
  return out
}

/** Regular terms strictly after `from`, skipping Summer, at most `n`. */
function regularAfter(from: Term, n: number): Term[] {
  const out: Term[] = []
  let cur = from
  for (let i = 0; i < 40 && out.length < n; i++) {
    cur = nextTerm(cur)
    if (cur.season !== 'Summer') out.push(cur)
  }
  return out
}

function lastTerm(s: Strategy): Term | null {
  const sorted = s.semesters.map((m) => parseTerm(m.term)).filter((t): t is Term => t !== null).sort(compareTerms)
  return sorted.at(-1) ?? null
}

/** First unused placeholder code in the strategy; `taken` holds codes already promised in this request. */
function nextFree(s: Strategy, upper: boolean, taken: Set<string> = new Set()): string {
  const used = new Set<number>()
  for (const m of s.semesters) for (const c of m.courses) {
    const x = /^FREE (\d{3})$/.exec(normalizeCode(c.code))
    if (x) used.add(Number(x[1]))
  }
  let n = upper ? 300 : 100
  while (used.has(n) || taken.has(`FREE ${n}`)) n++
  return `FREE ${n}`
}

/** Explicit requirement courses from the audit that are not held and not in any strategy yet. */
function unplannedCodes(profile: AcademicProfile, all: readonly Strategy[]): string[] {
  const held = new Set<string>()
  for (const a of profile.attempts) if (a.status !== 'completed' || (a.grade !== null && !/^(F|W|NP|U)/i.test(a.grade))) held.add(a.code)
  const planned = new Set<string>()
  for (const s of all) for (const m of s.semesters) for (const c of m.courses) planned.add(normalizeCode(c.code))
  return openNeedCodes(profile).filter((c) => !held.has(c) && !planned.has(c) && /^[A-Z]{2,5} \d{3}$/.test(c)).slice(0, 6)
}

interface TermPlanLine {
  term: string
  credits: number
  campus: string
}

/** Splits `need` credits evenly over as few terms as `perTerm` allows (multiples of 3, larger terms first). */
export function splitCredits(need: number, perTerm: number, maxTerms = 16): number[] {
  if (need <= 0) return []
  const units = Math.ceil(need / 3)
  const k = Math.min(maxTerms, Math.max(1, Math.ceil(need / perTerm)))
  const base = Math.floor(units / k)
  const extra = units % k
  return Array.from({ length: k }, (_, i) => (base + (i < extra ? 1 : 0)) * 3).filter((c) => c > 0)
}

export function buildRepairRequest(
  profile: AcademicProfile,
  report: ValidationReport,
  constraints: GoalConstraints,
  opts: { studentCampus?: RuleCampus | null; maxIssues?: number; /** Repair only this strategy id (one model call per strategy). */ only?: string; /** False when fewer than two strategies is fine (a revision of one strategy): no new one is requested. */ allowNew?: boolean } = {},
): RepairRequest | null {
  const lines: string[] = []
  const targets: string[] = []
  const all = report.strategies.map((v) => v.strategy)
  const leave = new Set(constraints.leaveTerms)
  const perTerm = Math.min(18, Math.max(6, constraints.perTermCredits ?? 15))
  const candidates = unplannedCodes(profile, all)
  const candidateText = candidates.length ? `Unplanned requirement courses to use first: ${candidates.join(', ')}.` : ''

  for (const v of report.strategies) {
    if (!hasErrors(v)) continue
    if (opts.only && v.strategy.id !== opts.only) continue
    const s = v.strategy
    const id = s.id
    targets.push(id)
    const covered = new Set<StrategyIssue>()
    const short = v.issues.find((i) => i.kind === 'plan_short')
    if (short) {
      covered.add(short)
      const last = lastTerm(s)
      // duplicates are replaced by new courses of the same credits, which closes part of the gap by itself
      let dupCredits = 0
      let dupUpper = 0
      for (const i of v.issues) {
        if (i.kind !== 'duplicate_in_plan' || !i.code) continue
        const cr = s.semesters.find((m) => m.term === i.term)?.courses.find((c) => normalizeCode(c.code) === i.code)?.credits ?? 3
        dupCredits += cr
        if (/ [34]\d{2}[A-Z]?$/.test(i.code)) dupUpper += cr
      }
      const creditGap = Math.max(0, v.computed.creditsShortfall - dupCredits)
      const upperGap = Math.max(0, v.computed.upperShortfall - dupUpper)
      const need = Math.max(creditGap, upperGap)
      const empties = s.semesters.filter((m) => m.kind === 'study' && m.courses.length === 0 && parseTerm(m.term)?.season !== 'Summer').map((m) => m.term).sort(compareTerms)
      const fillCredits = splitCredits(need, perTerm, empties.length)
      const left = Math.max(0, need - fillCredits.reduce((a, b) => a + b, 0))
      // walk forward past the last planned term, skipping requested leave terms (they hold no credits)
      const appended: TermPlanLine[] = []
      const skipped: string[] = []
      const amounts = splitCredits(left, perTerm)
      if (last && amounts.length > 0) {
        let cur = last
        for (let i = 0; i < 24 && amounts.length > 0; i++) {
          cur = regularAfter(cur, 1)[0] ?? cur
          const name = formatTerm(cur)
          if (leave.has(name)) {
            skipped.push(name)
            appended.push({ term: name, credits: 0, campus: 'None' })
            continue
          }
          appended.push({ term: name, credits: amounts.shift() ?? 0, campus: '' })
        }
      }
      // campus: the last N study terms of the finished plan, plus any explicit Fairfax terms
      const study = [
        ...s.semesters.filter((m) => m.kind === 'study' && m.courses.length > 0 && parseTerm(m.term)?.season !== 'Summer').map((m) => m.term),
        ...empties,
        ...appended.filter((a) => a.credits > 0).map((a) => a.term),
      ].sort(compareTerms)
      const tail = new Set(constraints.lastN ? study.slice(-constraints.lastN.n) : [])
      const baseCampus = [...s.semesters].filter((m) => m.kind === 'study' && (m.campus === 'Songdo' || m.campus === 'Fairfax')).sort((a, b) => compareTerms(b.term, a.term))[0]?.campus ?? opts.studentCampus ?? 'Songdo'
      const required = (term: string): RuleCampus | null => (constraints.fairfaxTerms.includes(term) ? 'Fairfax' : tail.has(term) && constraints.lastN ? constraints.lastN.campus : null)
      const campusFor = (term: string): string => required(term) ?? baseCampus
      for (const a of appended) if (a.credits > 0) a.campus = campusFor(a.term)
      if (empties.length) lines.push(`[${id}] ACTION fill the empty study term(s) ${empties.map((t, i) => `${t} (${campusFor(t)}, ${fillCredits[i] ?? 0} cr)`).join('; ')}.`)
      if (appended.length) {
        const rows = appended.map((a) => (a.credits === 0 ? `${a.term} (leave, no courses)` : `${a.term} (${a.campus}, study, ${a.credits} cr)`))
        lines.push(`[${id}] ACTION append exactly these terms after ${last ? formatTerm(last) : 'the last term'}: ${rows.join('; ')}.`)
      }
      if (upperGap > 0) lines.push(`[${id}] PRIORITY upper-level: ${upperGap} cr numbered 300+ are still missing${candidates.length ? `; use ${candidates.slice(0, 4).join(', ')} or other 300/400-level courses` : '; use 300/400-level courses'} first, not 100/200-level or FREE 1xx.`)
      if (appended.some((a) => a.credits > 0)) lines.push(`[${id}] The added terms must bring +${creditGap} cr total, at least ${upperGap} cr of them numbered 300+ (plan is ${v.computed.creditsShortfall} cr / ${v.computed.upperShortfall} upper short now).`)
      // existing terms in the "last N" tail on the wrong campus
      const wrong = s.semesters.filter((m) => m.kind === 'study' && m.courses.length > 0 && required(m.term) !== null && m.campus !== required(m.term))
      for (const campus of ['Fairfax', 'Songdo'] as const) {
        const terms = wrong.filter((m) => required(m.term) === campus).map((m) => m.term)
        if (terms.length) lines.push(`[${id}] ACTION set campus "${campus}" on existing term(s): ${terms.join(', ')}.`)
      }
      lines.push(`[${id}] ${candidateText ? `${candidateText} ` : ''}Use FREE codes only for unspecified free-elective credits (unused: ${nextFree(s, true)} upper, ${nextFree(s, false)} lower), why = "free elective N cr".`)
    }

    // duplicates
    const taken = new Set<string>()
    for (const i of v.issues) {
      if (i.kind !== 'duplicate_in_plan' || !i.code) continue
      covered.add(i)
      const placeholder = /^FREE \d{3}$/.test(i.code)
      const free = nextFree(s, !placeholder || i.code.startsWith('FREE 3'), taken)
      taken.add(free)
      lines.push(`[${id}] ACTION replace the duplicate ${i.code} in ${i.term ?? 'the later term'} with ${placeholder ? free : `a different course${candidates.length ? ` (e.g. ${candidates.slice(0, 3).join(', ')})` : ' that fits an open requirement'} or ${free}`}; keep the same credits.`)
    }

    // pattern pseudo-codes such as "ECON 3XX" are not courses
    for (const i of v.issues) {
      if (i.kind !== 'bad_code') continue
      covered.add(i)
      const free = nextFree(s, / [34][A-Za-z\d]{2}$/.test(i.code ?? ''), taken)
      taken.add(free)
      lines.push(`[${id}] ACTION replace "${i.code ?? '?'}" in ${i.term ?? 'its term'} with a real course code${candidates.length ? ` (e.g. ${candidates.slice(0, 3).join(', ')})` : ' from the program knowledge'} or ${free}; same credits.`)
    }

    // campus rule: group by required campus
    const byCampus = new Map<string, string[]>()
    for (const i of v.issues) {
      if (i.kind !== 'campus_rule' || !i.term) continue
      covered.add(i)
      const c = constraints.fairfaxTerms.includes(i.term) ? 'Fairfax' : constraints.lastN?.campus ?? 'Fairfax'
      byCampus.set(c, [...(byCampus.get(c) ?? []), i.term])
    }
    for (const [c, terms] of byCampus) lines.push(`[${id}] ACTION set campus "${c}" on: ${terms.join(', ')}.`)

    if (v.issues.some((i) => i.kind === 'language_mismatch')) lines.push(`[${id}] ACTION also write name, thesis, pros, cons and risks in Korean (course codes and term names stay as they are).`)

    // everything else is passed through in the engine's own words
    for (const i of v.issues) {
      if (i.severity !== 'error' || covered.has(i)) continue
      lines.push(`[${id}] ${i.message}`)
    }
  }

  const newId = opts.allowNew !== false && report.strategies.length < 2 ? repairTargets(report).at(-1) ?? 'B' : null
  if (newId && (!opts.only || opts.only === newId)) {
    targets.push(newId)
    const sum = creditSummary(profile.attempts)
    const base = report.strategies[0]?.strategy
    lines.push(`[all] ACTION add ONE new strategy, id "${newId}"${base ? `, a different trade-off from "${base.name.slice(0, 40)}" (pace, summers, load)` : ''}: ${sum.creditsRemaining} more cr (${sum.upperRemaining} upper) term by term, all constraints obeyed.`)
  }

  if (lines.length === 0) return null
  const cons = describeConstraints(constraints)
  const partial = targets.length === 1 && !(newId && targets[0] === newId)
  const returnRule = partial
    ? `Return ONLY strategy ${targets[0]}, with ONLY the semesters you changed or added (complete semester objects; every other term stays as it is; keep name and thesis short).`
    : `Return ONLY: ${targets.join(', ')} (complete strategy objects, same ids).`
  const request = `Apply every ACTION line literally (exact terms, campus, credits). ${returnRule}${cons ? ` Student constraints (authoritative): ${cons}.` : ''}${candidateText ? ` ${candidateText}` : ''}`.slice(0, 1400)
  const max = opts.maxIssues ?? 28
  return { issues: lines.slice(0, max).map((l) => l.slice(0, 240)), request, targetIds: targets }
}

/**
 * One repair call that makes `id` a different trade-off from `otherId` (they share a term structure).
 * The direction is computed from the other plan: no summers there -> this one uses summers; otherwise this one is the light plan.
 */
export function buildDifferentiateRequest(report: ValidationReport, constraints: GoalConstraints, id: string, otherId: string): RepairRequest | null {
  const mine = report.strategies.find((v) => v.strategy.id === id)
  const other = report.strategies.find((v) => v.strategy.id === otherId)
  if (!mine || !other) return null
  const o = shapeOf(other.strategy, other.computed.graduationTerm)
  const fast = o.summers === 0
  const line = fast
    ? `[${id}] ACTION strategy ${otherId} has no summer terms and peaks at ${o.peak} credits. Rebuild ${id} as the FAST option: use one or two summer terms (kind "summer", at most 12 credits each) and up to 18 credits in regular terms, so that it reaches 120 / 45 credits in an earlier term or ends with a lighter last term.`
    : `[${id}] ACTION strategy ${otherId} uses ${o.summers} summer term(s) and peaks at ${o.peak} credits. Rebuild ${id} as the LIGHT option: no summer terms, at most 15 credits in any regular term; it may graduate one term later.`
  const cons = describeConstraints(constraints)
  const request = `Strategy ${id} must be a genuinely different trade-off from ${otherId}, not the same plan. Apply the ACTION line. Return the COMPLETE strategy ${id} (every semester, same id), keep 120 total / 45 upper-level credits and every campus and leave requirement.${cons ? ` Student constraints (authoritative): ${cons}.` : ''}`.slice(0, 1400)
  return { issues: [line.slice(0, 400)], request, targetIds: [id] }
}
