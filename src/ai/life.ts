/**
 * Life context from the interview (6-8 tap questions, every one skippable). It never changes a number: code passes it
 * to the AI as plain lines so the strategy fits the student's life, not only the credit table.
 */
export type AfterGrad = 'job-kr' | 'job-us' | 'grad-school' | 'undecided'
export type YesMaybeNo = 'yes' | 'maybe' | 'no'
export type GpaGoal = 'scholarship' | 'keep' | 'none'
export type Budget = 'tight' | 'normal' | 'flexible'
export type Risk = 'safe' | 'balanced' | 'bold'

export interface LifeContext {
  afterGrad?: AfterGrad
  transfer?: YesMaybeNo
  /** US internship (CPT) during the Fairfax terms. */
  usIntern?: YesMaybeNo
  gpaGoal?: GpaGoal
  /** How much extra tuition (summer, 17-18 credits, a 3rd Fairfax term) matters. */
  budget?: Budget
  /** Hours a week of work, a business or other commitments. */
  workHours?: 0 | 10 | 20 | 30
  risk?: Risk
}

export const LIFE_KEYS = ['afterGrad', 'transfer', 'usIntern', 'gpaGoal', 'budget', 'workHours', 'risk'] as const

const EN: { [K in keyof LifeContext]-?: Record<string, string> } = {
  afterGrad: { 'job-kr': 'Goal after graduation: a job in Korea', 'job-us': 'Goal after graduation: a job in the US', 'grad-school': 'Goal after graduation: graduate school', undecided: 'Goal after graduation: undecided' },
  transfer: { yes: 'Transfer to another university: planning to apply', maybe: 'Transfer to another university: considering it', no: 'Transfer: no' },
  usIntern: { yes: 'US internship (CPT) during the Fairfax terms: wants one', maybe: 'US internship (CPT) at Fairfax: maybe', no: 'US internship (CPT): no' },
  gpaGoal: { scholarship: "GPA: must stay at 3.5+ (Dean's Merit scholarship)", keep: 'GPA: keep it from dropping', none: 'GPA: no specific target' },
  budget: { tight: 'Budget: tight, avoid any extra tuition (summer, 17-18 credits, a 3rd Fairfax term)', normal: 'Budget: normal, extra tuition only if it clearly helps', flexible: 'Budget: flexible, extra tuition is fine to graduate sooner' },
  workHours: { '0': 'Weekly work/business hours: none', '10': 'Weekly work/business hours: about 10', '20': 'Weekly work/business hours: about 20', '30': 'Weekly work/business hours: 30 or more' },
  risk: { safe: 'Risk: prefers a safe plan with slack (lighter terms, backups)', balanced: 'Risk: balanced', bold: 'Risk: accepts heavy terms to move faster' },
}

/** Interview answers as prompt lines (English; skipped questions are left out). */
export function lifeLines(life: LifeContext | undefined): string[] {
  if (!life) return []
  const out: string[] = []
  for (const k of LIFE_KEYS) {
    const v = life[k]
    if (v === undefined) continue
    const line = EN[k][String(v)]
    if (line) out.push(line)
  }
  return out
}

/** What the record already says: suggested answers the student can keep or change. */
export function prefillLife(o: { gpa: number | null; mkStudent: boolean }): LifeContext {
  const out: LifeContext = {}
  if (o.gpa !== null && o.mkStudent) out.gpaGoal = o.gpa >= 3.5 ? 'scholarship' : 'keep'
  return out
}
