import { AUDIT_TEXT, TRANSCRIPT_TEXT } from '../lib/fixtures.ts'
import { buildProfile } from '../lib/profile.ts'
import type { Strategy, StrategySemester } from './schema.ts'

/** Synthetic helpers shared by the AI pipeline tests (no real student data). */
export const syntheticProfile = () => buildProfile({ transcriptText: TRANSCRIPT_TEXT, auditText: AUDIT_TEXT })

export const course = (code: string, credits = 3) => ({ code, credits, why: '', satisfies: [] as string[] })
export const sem = (term: string, campus: StrategySemester['campus'], kind: StrategySemester['kind'], codes: string[]): StrategySemester => ({
  term,
  campus,
  kind,
  courses: codes.map((c) => course(c)),
})
export const strat = (id: string, semesters: StrategySemester[], extra: Partial<Strategy> = {}): Strategy => ({
  id,
  name: `Plan ${id}`,
  thesis: '',
  semesters,
  pros: [],
  cons: [],
  risks: [],
  graduationTermClaim: '',
  ...extra,
})

let counter = 0
/** `n` unique upper-level placeholder codes (FREE 300+). `fresh` keeps codes unique across calls. */
export const freeCodes = (n: number, fresh = true): string[] => {
  if (fresh) counter = 0
  return Array.from({ length: n }, () => `FREE ${300 + counter++}`)
}

/**
 * A plan that reaches 120/45 for the synthetic Economics student: 6 regular terms from Spring 2027 with
 * 5 courses each (90 credits on top of 42 earned/in progress).
 */
export function completePlan(id: string, campusOf: (term: string) => StrategySemester['campus'] = () => 'Songdo', leaveTerm?: string): Strategy {
  const terms = ['Spring 2027', 'Fall 2027', 'Spring 2028', 'Fall 2028', 'Spring 2029', 'Fall 2029']
  freeCodes(0)
  const sems: StrategySemester[] = []
  for (const t of terms) sems.push(t === leaveTerm ? sem(t, 'None', 'leave', []) : sem(t, campusOf(t), 'study', freeCodes(5, false)))
  if (leaveTerm) sems.push(sem('Spring 2030', campusOf('Spring 2030'), 'study', freeCodes(5, false)))
  return strat(id, sems)
}
