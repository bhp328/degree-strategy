import type { PrereqExpr } from '../lib/engine.ts'
import { computeStanding } from '../lib/engine.ts'
import { gradePoints, meetsMinGrade } from '../lib/grades.ts'
import { parseTerm } from '../lib/terms.ts'
import type { AcademicProfile } from '../lib/types.ts'
import { prereqMapFor, resolveProgram } from './knowledge.ts'
import { codePlans, type V2Options } from './pipelineV2.ts'

/**
 * "What if my grade in a course I am taking now comes out low?" For each in-progress course that a planned course
 * needs with a minimum grade (MATH 114 -> MATH 203 needs C), code re-runs the same plans with that grade and reports:
 * cumulative GPA after this term, what changes next term, and the graduation term. Numbers are computed, not guessed.
 */
export interface BranchRow {
  grade: string
  /** ok = meets the minimum, below = passes but under the minimum, fail = F (no credit) */
  band: 'ok' | 'below' | 'fail'
  /** Cumulative GPA after this term (other in-progress courses at the student's current average). */
  gpa: number
  /** What the student does next term in this case. */
  action: string
  graduationTerm: string | null
  /** Regular terms later than the plan as it is (0 = same). */
  later: number
}

export interface GradeBranch {
  code: string
  credits: number
  minGrade: string
  /** Planned courses that need this grade, earliest first. */
  gates: string[]
  /** Average assumed for the other in-progress courses. */
  othersAt: number
  rows: BranchRow[]
}

const GRADES = ['A', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D', 'F']
const ORDER = ['D', 'C-', 'C', 'C+', 'B-', 'B', 'B+', 'A-', 'A']

/** Minimum grade `code` needs to have in expression `e` (undefined when e does not mention it). */
function minFor(e: PrereqExpr | undefined, code: string): string | undefined {
  if (!e) return undefined
  if (typeof e === 'string') return e === code ? 'D' : undefined
  if ('code' in e) return e.code === code ? e.minGrade ?? 'D' : undefined
  const xs = ('all' in e ? e.all : e.any).map((x) => minFor(x, code)).filter((x): x is string => !!x)
  return xs.sort((a, b) => ORDER.indexOf(b) - ORDER.indexOf(a))[0]
}

const ord = (raw: string | null): number | null => {
  const t = raw ? parseTerm(raw) : null
  return t ? t.year * 2 + (t.season === 'Fall' ? 1 : t.season === 'Summer' ? 0.5 : 0) : null
}
const termsLater = (a: string | null, b: string | null): number => {
  const x = ord(a)
  const y = ord(b)
  return x === null || y === null || y <= x ? 0 : Math.ceil(y - x)
}

const round3 = (n: number) => Math.round(n * 1000) / 1000

export function gradeBranches(profile: AcademicProfile, goal: string, opts: V2Options, planName?: string, max = 2): GradeBranch[] {
  const ko = opts.lang !== 'en'
  const prereqs = prereqMapFor(resolveProgram(profile.student)?.id).map
  const base = codePlans(profile, goal, opts)
  const pick = (r: ReturnType<typeof codePlans>) => r.candidates.find((c) => c.strategy.name === planName) ?? r.candidates[0]
  const plan = pick(base)
  if (!plan) return []
  const st = computeStanding(profile.attempts)
  const taking = profile.attempts.filter((a) => a.status === 'in_progress' && a.credits > 0)
  const rows = plan.strategy.semesters.flatMap((m) => m.courses.map((c) => ({ term: m.term, code: c.code })))
  const out: GradeBranch[] = []
  for (const a of taking) {
    const gates = rows.filter((r) => minFor(prereqs[r.code], a.code))
    const firstTerm = rows[0]?.term
    if (!gates.length) continue
    const minGrade = gates.map((g) => minFor(prereqs[g.code], a.code) as string).sort((x, y) => ORDER.indexOf(y) - ORDER.indexOf(x))[0] as string
    const others = taking.filter((x) => x !== a).reduce((n, x) => n + x.credits, 0)
    const othersAt = st.gpa ?? 3
    const gpaWith = (g: string) => round3((st.qualityPoints + othersAt * others + (gradePoints(g) ?? 0) * a.credits) / (st.gpaHours + others + a.credits))
    // same plans with this course finished at grade g; registered courses that needed a higher grade are dropped
    const sim = (g: string) => {
      const p2: AcademicProfile = { ...profile, attempts: profile.attempts.map((x) => (x === a ? { ...x, status: 'completed' as const, grade: g } : x)) }
      // only next-term courses (registered or planned) have to be dropped; later ones simply wait for the retake
      const blocked = gates.filter((x) => x.term === firstTerm && !meetsMinGrade(g, minFor(prereqs[x.code], a.code))).map((x) => x.code)
      const r = codePlans(p2, goal, { ...opts, dropRegistered: blocked })
      return { grad: pick(r)?.metrics.graduationTerm ?? null, blocked }
    }
    const below = sim(minGrade === 'D' ? 'F' : ORDER[ORDER.indexOf(minGrade) - 1] ?? 'D')
    const fail = sim('F')
    const first = gates[0]?.code ?? ''
    const bandOf = (g: string): BranchRow['band'] => (g === 'F' ? 'fail' : meetsMinGrade(g, minGrade) ? 'ok' : 'below')
    const keep = ko ? `계획대로 ${first}` : `as planned: ${first}`
    const retake = (blocked: string[]) => (ko ? `${a.code} 재수강${blocked.length ? ` · ${blocked.join('·')} 취소하고 뒤로` : ''}` : `retake ${a.code}${blocked.length ? `; drop ${blocked.join(', ')} for now` : ''}`)
    out.push({
      code: a.code,
      credits: a.credits,
      minGrade,
      gates: [...new Set(gates.map((g) => g.code))],
      othersAt,
      rows: GRADES.filter((g) => g !== 'B+' && g !== 'B-' && g !== 'C+').map((g) => {
        const band = bandOf(g)
        const r = band === 'ok' ? { grad: plan.metrics.graduationTerm, blocked: [] as string[] } : band === 'below' ? below : fail
        return { grade: g, band, gpa: gpaWith(g), action: band === 'ok' ? keep : retake(r.blocked), graduationTerm: r.grad, later: termsLater(plan.metrics.graduationTerm, r.grad) }
      }),
    })
  }
  // the course that gates the earliest planned course first
  const at = (b: GradeBranch) => rows.findIndex((r) => b.gates.includes(r.code))
  return out.sort((x, y) => at(x) - at(y)).slice(0, max)
}
