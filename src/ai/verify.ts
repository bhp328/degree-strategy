import { validatePlan, type PrereqMap } from '../lib/engine.ts'
import { gradePoints, isPassingGrade } from '../lib/grades.ts'
import { walkBlocks } from '../lib/match.ts'
import type { AcademicProfile } from '../lib/types.ts'
import { getPolicy, knownProgramCodes } from './knowledge.ts'
import type { AiFinding, Basis, Claim, Strategy } from './schema.ts'

/**
 * Code-side trust checks for AI-written text (findings and strategy pros/cons/risks).
 * The model may phrase things freely, but it must not contradict the student's own transcript:
 *  1. "prerequisite not met" claims about courses the student already passed or is taking are dropped;
 *  2. a risk about a course that is in neither the plan, the audit requirements nor the transcript is dropped;
 *  3. basis "official" needs a rule id (or policy id/title) from the knowledge that was sent, else it becomes "confirm".
 */

export interface DroppedItem {
  /** Where it came from: "finding" or "strategy A risk". */
  where: string
  text: string
  reason: 'prereq_already_met' | 'course_not_in_plan'
}

export interface VerifyResult {
  findings: AiFinding[]
  strategies: Strategy[]
  dropped: DroppedItem[]
  /** Items whose basis was lowered ("official" without a citation, or an unverifiable prerequisite claim). */
  downgraded: number
}

export interface VerifyInput {
  profile: AcademicProfile
  findings: readonly AiFinding[]
  strategies: readonly Strategy[]
  /** Policy ids that were sent to the model ("provided knowledge"). */
  policyIds: readonly string[]
  programId?: string
  prereqs: PrereqMap
  /** A future term used to ask the engine whether a course's prerequisites are met today. */
  probeTerm: string
}

const CODE_G = /\b([A-Z]{2,5})\s?(\d{3}[A-Z]?)\b/g

/** Course codes named in free text, normalised "SUBJ 123" (generic FREE placeholders are not courses). */
export function codesInText(text: string): string[] {
  const out: string[] = []
  for (const m of text.matchAll(CODE_G)) {
    const code = `${m[1]} ${m[2]}`
    if (m[1] !== 'FREE' && !out.includes(code)) out.push(code)
  }
  return out
}

const PREREQ_WORD = /선행|prereq/i
const UNMET_WORD =
  /미이수|미충족|미달|충족\s*(?:하지|되지|안|못)|이수\s*(?:하지|되지|안|못)|듣지\s*(?:않|못)|안\s*(?:들|듣)|누락|부족|선행[^.。]{0,14}없|missing|not\s+(?:yet\s+)?(?:been\s+)?(?:met|satisfied|completed|taken|fulfilled|passed)|unmet|haven'?t|hasn'?t|lack|without|incomplete/i
const GRADE_WORD = /성적|등급|학점\s*미만|이상\s*(?:의\s*)?성적|grade|minimum|min\s|C\s*or\s*better|C\s*이상|C-/i

/** True when the text says some prerequisite is not satisfied. */
export function claimsUnmetPrereq(text: string): boolean {
  return PREREQ_WORD.test(text) && UNMET_WORD.test(text)
}

interface Held {
  passed: Map<string, string | null>
  inProgress: Set<string>
}

function heldCourses(profile: AcademicProfile): Held {
  const passed = new Map<string, string | null>()
  const inProgress = new Set<string>()
  for (const a of profile.attempts) {
    if (a.status === 'in_progress') inProgress.add(a.code)
    else if (a.status === 'transfer' || a.status === 'test' || (a.status === 'completed' && isPassingGrade(a.grade))) {
      const prev = passed.get(a.code)
      if (prev === undefined || (gradePoints(a.grade) ?? 0) > (gradePoints(prev) ?? 0)) passed.set(a.code, a.grade)
    }
  }
  return { passed, inProgress }
}

function auditCodes(profile: AcademicProfile): Set<string> {
  const out = new Set<string>()
  walkBlocks(profile.requirements, (b) => {
    for (const c of b.courses) out.add(c.code)
    for (const o of [...b.stillNeeded.options, ...b.rules]) for (const c of o.codes) out.add(c)
  })
  return out
}

/** Codes a problem claim may legitimately be about: the plan, the audit, the transcript (and the program's key courses when there is no audit). */
function relevantCodes(profile: AcademicProfile, strategies: readonly Strategy[], programId: string | undefined, extra: readonly Strategy[] = []): Set<string> {
  const out = auditCodes(profile)
  for (const a of profile.attempts) out.add(a.code)
  for (const s of [...strategies, ...extra]) for (const m of s.semesters) for (const c of m.courses) out.add(c.code.trim().toUpperCase().replace(/\s+/g, ' '))
  if (!(profile.sources.audit === true && profile.requirements.length > 0)) for (const c of knownProgramCodes(programId)) out.add(c)
  return out
}

type Text = { title?: string; text: string }
const full = (x: Text): string => `${x.title ?? ''} ${x.text}`

/** What to do with one statement; `keep` may carry a lowered basis. */
type Verdict = { keep: true; basis?: Basis } | { keep: false; reason: DroppedItem['reason'] }

export function verifyAiText(inp: VerifyInput): VerifyResult {
  const { profile } = inp
  const held = heldCourses(profile)
  const isHeld = (c: string): boolean => held.passed.has(c) || held.inProgress.has(c)
  const relevant = relevantCodes(profile, inp.strategies, inp.programId)
  const allowedPolicies = new Set(inp.policyIds.filter((id) => getPolicy(id)))
  const dropped: DroppedItem[] = []
  let downgraded = 0

  /** Is a prerequisite problem real for `code` today? null when the engine has no prerequisite data for it. */
  const prereqProblem = (code: string): boolean | null => {
    if (!(code in inp.prereqs)) return null
    const v = validatePlan(profile, [{ term: inp.probeTerm, kind: 'study', courses: [{ code, credits: 3 }] }], { prereqs: inp.prereqs })
    return v.issues.some((i) => i.kind === 'prereq' && i.code === code)
  }

  const citesRule = (x: Text & { ruleId?: string }): boolean => {
    const id = (x.ruleId ?? '').trim()
    if (id && (allowedPolicies.has(id) || id === inp.programId)) return true
    const lower = full(x).toLowerCase()
    for (const pid of allowedPolicies) {
      if (lower.includes(pid)) return true
      const title = getPolicy(pid)?.title.toLowerCase()
      if (title && lower.includes(title)) return true
    }
    return false
  }

  const judge = (x: Text & { basis: Basis; ruleId?: string }, problem: boolean): Verdict => {
    const text = full(x)
    const codes = codesInText(text)
    let basis: Basis | undefined
    if (claimsUnmetPrereq(text) && codes.length > 0) {
      const sat = codes.filter(isHeld)
      const unsat = codes.filter((c) => !isHeld(c))
      const gradeIssue = GRADE_WORD.test(text) && sat.some((c) => (gradePoints(held.passed.get(c) ?? null) ?? 4) < 2)
      if (!gradeIssue) {
        if (unsat.length === 0) return { keep: false, reason: 'prereq_already_met' }
        if (sat.length > 0) {
          // "<course> needs <already passed course>": check the course's real prerequisites with the engine
          const checks = unsat.map(prereqProblem)
          if (checks.every((c) => c === false)) return { keep: false, reason: 'prereq_already_met' }
          if (checks.some((c) => c === null) && !checks.some((c) => c === true)) basis = 'confirm'
        }
      }
    }
    if (problem && codes.length > 0 && !codes.some((c) => relevant.has(c))) return { keep: false, reason: 'course_not_in_plan' }
    if (x.basis === 'official' && !citesRule(x)) basis = 'confirm'
    return basis ? { keep: true, basis } : { keep: true }
  }

  const findings: AiFinding[] = []
  for (const f of inp.findings) {
    const v = judge({ title: f.title, text: f.detail, basis: f.basis, ruleId: f.ruleId }, f.kind === 'risk')
    if (!v.keep) {
      dropped.push({ where: 'finding', text: f.title, reason: v.reason })
      continue
    }
    if (v.basis && v.basis !== f.basis) downgraded++
    findings.push(v.basis ? { ...f, basis: v.basis } : f)
  }

  const claims = (id: string, label: string, list: readonly Claim[], problem: boolean): Claim[] => {
    const out: Claim[] = []
    for (const c of list) {
      const v = judge({ text: c.text, basis: c.basis, ruleId: c.ruleId }, problem)
      if (!v.keep) {
        dropped.push({ where: `strategy ${id} ${label}`, text: c.text, reason: v.reason })
        continue
      }
      if (v.basis && v.basis !== c.basis) downgraded++
      out.push(v.basis ? { ...c, basis: v.basis } : c)
    }
    return out
  }
  const strategies = inp.strategies.map((s) => ({
    ...s,
    pros: claims(s.id, 'pro', s.pros, false),
    cons: claims(s.id, 'con', s.cons, true),
    risks: claims(s.id, 'risk', s.risks, true),
  }))
  return { findings, strategies, dropped, downgraded }
}
