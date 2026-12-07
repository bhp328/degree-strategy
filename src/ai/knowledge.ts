import type { AcademicProfile } from '../lib/types.ts'
import policiesJson from '../knowledge/policies.json' with { type: 'json' }
import programsJson from '../knowledge/programs.json' with { type: 'json' }
import { buildPrereqMap, codesIn, type RawChain } from './prereqs.ts'

export interface Policy {
  id: string
  title: string
  rule: string
  appliesTo: string
  catalogYear: string
  checked: string
  confidence: string
  sourceUrl?: string
}

export interface Program {
  id: string
  name: string
  degreeCode: string
  fairfaxGate?: string
  totalCredits?: number
  semesters?: { ffx67?: { korea: number[]; fairfax: number[] }; ffx78?: { korea: number[]; fairfax: number[] } }
  keyCourses: Record<string, string | string[]>
  asteriskCourses?: string[]
  gradeRule?: string
  prereqChains: RawChain[]
  confidence: string
  partialReason?: string
  notes?: string
  concentrations?: { id: string; name: string; courses: string[]; koreaVsFairfax?: string }[]
}

export const POLICIES = policiesJson as unknown as Policy[]
export const PROGRAMS = (programsJson as unknown as { programs: Program[] }).programs
export const KNOWLEDGE_CHECKED = (programsJson as unknown as { meta: { checked: string } }).meta.checked

export function getPolicy(id: string): Policy | undefined {
  return POLICIES.find((p) => p.id === id)
}
export function getProgram(id: string | undefined): Program | undefined {
  return id ? PROGRAMS.find((p) => p.id === id) : undefined
}

/* ---------- which program is the student in? ---------- */

/** Matches the student's program strings (degree code in brackets first, then name keywords). */
export function resolveProgram(student: AcademicProfile['student']): Program | undefined {
  const text = [...student.program, ...student.majors, student.degree ?? '', student.college ?? ''].join(' | ').toUpperCase()
  for (const p of PROGRAMS) if (text.includes(p.degreeCode.toUpperCase())) return p
  const isBA = /\bBA\b|BACHELOR OF ARTS/.test(text)
  const isBS = /\bBS\b|BACHELOR OF SCIENCE/.test(text)
  const isBFA = /\bBFA\b|FINE ARTS/.test(text)
  const pick = (ids: string[]): Program | undefined => PROGRAMS.find((p) => ids.includes(p.id))
  if (/COMPUTATIONAL\s*(?:AND|&)\s*DATA|\bCDS\b/.test(text)) return pick(['cds-bs'])
  if (/ECONOMICS/.test(text)) return isBA ? pick(['econ-ba']) : isBS ? pick(['econ-bs']) : undefined
  if (/GLOBAL AFFAIRS|\bGLOA\b/.test(text)) return pick(['gloa-ba'])
  if (/CONFLICT/.test(text)) return isBA ? pick(['conf-ba']) : pick(['conf-bs'])
  if (/GAME DESIGN|\bGAME\b/.test(text) || isBFA) return pick(['game-bfa'])
  if (/BUSINESS|MANAGEMENT|ACCOUNTING|FINANCE|MARKETING/.test(text)) return pick(['business-bs'])
  return undefined
}

/* ---------- policy selection by topic ---------- */

const ALWAYS = ['degree-minimums', 'prerequisite-min-grades', 'fairfax-two-semester-rule', 'fairfax-eligibility']

const TOPICS: { re: RegExp; ids: string[] }[] = [
  { re: /leave|loa\b|military|army|enlist|conscript|service|sabbatical|gap|intern|휴학|군|입대|입영|인턴|복학/i, ids: ['leave-of-absence', 'military-leave', 'military-delayed-enlistment', 're-enrollment'] },
  { re: /\bcpt\b|\bopt\b|f-1|visa|work auth|미국\s*(?:인턴|취업)|비자/i, ids: ['cpt-oips-two-semester'] },
  { re: /fairfax|transition|main campus|페어팩스|편입학|교환|송도|songdo|campus/i, ids: ['fairfax-application', 'fairfax-plan-semesters', 'fairfax-eligibility', 'fairfax-two-semester-rule'] },
  { re: /repeat|retake|re-take|replace|improve|redo|재수강|다시 ?듣|성적 ?(?:개선|올)/i, ids: ['repeat-policy', 'gpa-calculation'] },
  { re: /gpa|grade|probation|warning|standing|protect|dean|평점|학점 ?(?:관리|보호)|학사경고|성적/i, ids: ['gpa-calculation', 'academic-standing', 'credit-load-restricted', 'grade-points'] },
  { re: /merit|scholar|장학/i, ids: ['deans-merit-conditional'] },
  { re: /summer|여름|계절/i, ids: ['summer-term-mason-korea', 'credit-load', 'tuition-credit-band'] },
  { re: /overload|heavy|credits? (?:per|a) (?:term|semester)|\b1[5-9]\b ?(?:credits|cr)|too many|load|부담|과부하|초과|많이 ?듣/i, ids: ['credit-load', 'credit-load-restricted', 'tuition-credit-band'] },
  { re: /tuition|cost|fee|money|budget|pay|bill|학비|등록금|돈|비용/i, ids: ['tuition-credit-band', 'fairfax-tuition-cliff'] },
  { re: /waitlist|wait-list|closed|full|override|seat|backup|마감|대기|수강신청/i, ids: ['waitlist-closed-class', 'course-offering-sources'] },
  { re: /transfer|community college|other (?:school|university)|타교|편입|학점 ?인정|학점 ?교류/i, ids: ['transfer-credit-basics', 'residency-requirement'] },
  { re: /graduat|early|finish|졸업|조기|일찍/i, ids: ['graduation-application', 'graduation-timeline', 'degree-minimums', 'residency-requirement'] },
  { re: /minor|double|dual|복수|부전공|이중/i, ids: ['double-major-minor'] },
  { re: /withdraw|drop|철회|포기|\bW\b/i, ids: ['withdrawal-w-grade'] },
  { re: /core|general ed|writing|\bWI\b|apex|교양|글쓰기|english|영어|engh/i, ids: ['mason-core-categories', 'writing-intensive', 'composition-grade-engh', 'mason-core-integration-no-transfer'] },
  { re: /catalog|카탈로그/i, ids: ['catalog-year'] },
  { re: /audit|stellic|감사|degree evaluation/i, ids: ['degree-audit-handling'] },
  { re: /placement|math|수학/i, ids: ['math-placement'] },
  { re: /offer|schedule|section|open(?:ed)?|개설|시간표|학기별|언제/i, ids: ['course-offering-sources'] },
]

/** Policy ids relevant to the goal text and the student's program. Order = priority. */
export function selectPolicyIds(goal: string, programId?: string): string[] {
  const out: string[] = []
  const add = (id: string): void => {
    if (!out.includes(id) && getPolicy(id)) out.push(id)
  }
  for (const t of TOPICS) if (t.re.test(goal)) t.ids.forEach(add)
  for (const p of POLICIES) {
    if (!programId) break
    if (p.appliesTo.split(/\s*,\s*/).includes(programId)) add(p.id)
  }
  ALWAYS.forEach(add)
  return out
}

/* ---------- rendering (shared by client budget checks and the worker prompt) ---------- */

function clip(s: string, n: number): string {
  if (s.length <= n) return s
  const cut = s.slice(0, n)
  const dot = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('; '))
  return `${dot > n * 0.5 ? cut.slice(0, dot + 1) : cut.trimEnd()}…`
}

export function renderPolicies(ids: readonly string[], maxRuleChars = 420): string {
  const lines: string[] = []
  for (const id of ids) {
    const p = getPolicy(id)
    if (!p) continue
    const flag = p.confidence === 'official' ? 'official' : 'confirm'
    lines.push(`- [${p.id}|${flag}] ${p.title}: ${clip(p.rule, maxRuleChars)}`)
  }
  return lines.join('\n')
}

const CODE_ANY = /\b[A-Z]{2,5} \d{3}[A-Z]?\b/g

/** Compact program entry: gates, key courses, grade rules. Codes only from the knowledge base. */
export function renderProgram(programId: string | undefined, concentrationHint = ''): string {
  const p = getProgram(programId)
  if (!p) return ''
  const lines: string[] = [`${p.name} [${p.degreeCode}], ${p.totalCredits ?? 120} cr, knowledge confidence=${p.confidence}${p.partialReason ? ` (${clip(p.partialReason, 140)})` : ''}`]
  const sem = p.semesters
  if (sem?.ffx67 && sem.ffx78) lines.push(`Fairfax layouts: 6-7 plan (Korea ${sem.ffx67.korea.join(',')}; Fairfax ${sem.ffx67.fairfax.join(',')}) or 7-8 plan (Korea ${sem.ffx78.korea.join(',')}; Fairfax ${sem.ffx78.fairfax.join(',')}).`)
  if (p.fairfaxGate) lines.push(`Fairfax gate: ${p.fairfaxGate}`)
  for (const [k, v] of Object.entries(p.keyCourses)) lines.push(`${k}: ${Array.isArray(v) ? v.join(', ') : v}`)
  if (p.asteriskCourses?.length) lines.push(`Need C or better (plan *): ${p.asteriskCourses.join(', ')}`)
  if (p.gradeRule) lines.push(`Grade rule: ${p.gradeRule}`)
  if (p.concentrations && concentrationHint) {
    const h = concentrationHint.toLowerCase()
    const c = p.concentrations.find((x) => h.includes(x.name.toLowerCase()) || new RegExp(`\\b${x.id}\\b`, 'i').test(concentrationHint))
    if (c) lines.push(`Concentration ${c.name}: ${c.courses.join(', ')}${c.koreaVsFairfax ? `; ${c.koreaVsFairfax}` : ''}`)
  }
  if (p.notes) lines.push(`Note: ${clip(p.notes, 200)}`)
  return lines.join('\n')
}

/** Raw prereq chain lines (knowledge base wording) for the courses in `codes` and their prerequisites. */
export function renderChains(programId: string | undefined, codes: ReadonlySet<string>, max = 24): { lines: string[]; total: number } {
  const p = getProgram(programId)
  if (!p) return { lines: [], total: 0 }
  const wanted = new Set(codes)
  const lines: string[] = []
  const used = new Set<RawChain>()
  // closure: include chains for prerequisites of wanted courses
  for (let round = 0; round < 4; round++) {
    let grew = false
    for (const ch of p.prereqChains) {
      if (used.has(ch)) continue
      const courses = codesIn(ch.course)
      if (!courses.some((c) => wanted.has(c))) continue
      used.add(ch)
      grew = true
      for (const pr of ch.prereqs) for (const c of codesIn(pr.code)) wanted.add(c)
    }
    if (!grew) break
  }
  for (const ch of used) {
    const rhs = ch.prereqs.map((q) => `${q.code}${q.minGrade && q.minGrade !== 'n/a' ? ` (${q.minGrade === 'rec' ? 'recommended' : `min ${q.minGrade}`}${q.concurrent ? ', may be concurrent' : ''})` : ''}`)
    if (rhs.length === 0) continue
    lines.push(`${ch.course} <- ${rhs.join('; ')}`)
  }
  return { lines: lines.slice(0, max), total: lines.length }
}

/** Every course code printed in the program's knowledge entry (used to detect invented codes). */
export function knownProgramCodes(programId: string | undefined): Set<string> {
  const p = getProgram(programId)
  const out = new Set<string>()
  if (!p) return out
  const text = JSON.stringify({ k: p.keyCourses, c: p.prereqChains, x: p.concentrations ?? [] })
  for (const m of text.matchAll(CODE_ANY)) out.add(m[0])
  // bare shorthand such as "FNAN 311 / 321" or "CONF 320/330"
  for (const ch of p.prereqChains) for (const c of codesIn(ch.course)) out.add(c)
  for (const vals of Object.values(p.keyCourses)) for (const v of Array.isArray(vals) ? vals : [vals]) for (const c of codesIn(v)) out.add(c)
  return out
}

/** Recommended prerequisites ("rec"): not enforced, but the planner schedules a course after them when both are planned. */
export function recommendedOrderFor(programId: string | undefined): PrereqMapOf {
  return buildPrereqMap(getProgram(programId)?.prereqChains ?? [], { recommended: true }).map
}
type PrereqMapOf = ReturnType<typeof buildPrereqMap>['map']

/** Prerequisite map for the program (empty when the program is unknown). */
export function prereqMapFor(programId: string | undefined): ReturnType<typeof buildPrereqMap> {
  const p = getProgram(programId)
  return buildPrereqMap(p?.prereqChains ?? [])
}
