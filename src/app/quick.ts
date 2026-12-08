import { emptyConstraints, regularTermsFrom, type GoalConstraints } from '../ai/constraints'
import { formatTerm, nextTerms } from '../lib/terms'
import type { LifeContext } from '../ai/life'

/**
 * Tap answers that replace most of the goal typing (docs/DESIGN-v2.md). They map straight to the code planner's
 * constraints, so no AI call is needed to understand them. Free text stays optional and is parsed on top.
 */
export type NextPlan = 'study' | 'leave' | 'military' | 'intern'
export type FairfaxPlan = 'no' | 'lastTwo' | 'term' | 'unsure'
export type Aim = 'fast' | 'gpa' | 'transfer' | 'career'

export interface QuickAnswers {
  next: NextPlan
  /** First term away (leave / military / internship). Defaults to the next term. */
  awayStart?: string
  /** Number of regular terms away (military default 3). */
  awayTerms?: number
  /** Internship with a few classes (6 credits) instead of no classes. */
  internClasses?: boolean
  fairfax: FairfaxPlan
  fairfaxTerm?: string
  /** Credits per regular term; null = no preference. */
  load: 12 | 15 | 18 | null
  aims: Aim[]
  /** Life-context interview (v3): every question skippable; goes to the AI strategy document only. */
  life?: LifeContext
}

export const defaultAnswers = (): QuickAnswers => ({ next: 'study', fairfax: 'unsure', load: null, aims: [] })

/** The next `n` regular terms from `start` ("Fall 2026" ...), for term chips. */
export function upcomingTerms(start: string, n = 6): string[] {
  return [start, ...nextTerms(start, n - 1, { includeSummer: false }).map(formatTerm)].slice(0, n)
}

export function awayLength(a: QuickAnswers): number {
  if (a.next === 'study') return 0
  return a.awayTerms ?? (a.next === 'military' ? 3 : 1)
}

/** Credits allowed while interning with classes. */
export const INTERN_CLASS_CREDITS = 6

/** Terms with a credit ceiling (internship with a few classes). */
export function toTermCaps(a: QuickAnswers, nextTerm: string): Record<string, number> {
  if (a.next !== 'intern' || !a.internClasses) return {}
  return Object.fromEntries(regularTermsFrom(a.awayStart ?? nextTerm, awayLength(a)).map((t) => [t, INTERN_CLASS_CREDITS]))
}

/** Plan the student's aims point to (code-only view recommends it; the AI counselor gets the aims as text). */
export function preferredPlan(a: QuickAnswers): 'fast' | 'light' | 'goal' | 'major-first' | undefined {
  if (a.load) return 'goal'
  if (a.aims.includes('fast')) return 'fast'
  if (a.aims.includes('gpa')) return 'light'
  // transfer applications and internships look at major, math and programming courses: those come first
  if (a.aims.includes('transfer') || a.aims.includes('career')) return 'major-first'
  return undefined
}

/** One line on why the preferred plan fits the answers. */
export function preferredWhy(a: QuickAnswers, lang: 'ko' | 'en'): string {
  const ko = lang === 'ko'
  const p = preferredPlan(a)
  if (p === 'goal') return ko ? '고른 학기당 학점에 맞춘 계획이에요.' : 'Built on the per-term load you picked.'
  if (p === 'fast') return ko ? '빨리 졸업을 골라서 가장 빠른 계획을 추천해요.' : 'You picked graduating sooner: the fastest plan.'
  if (p === 'light') return ko ? 'GPA를 골라서 학기당 부담이 가벼운 계획을 추천해요.' : 'You picked GPA: the lighter-load plan.'
  if (p === 'major-first')
    return a.aims.includes('transfer')
      ? ko
        ? '편입을 골라서 전공·수학 과목을 먼저 듣는 계획을 추천해요. 지원 전에 그 성적이 쌓여요.'
        : 'You picked transfer: major and math courses come first, so their grades are on record before you apply.'
      : ko
        ? '취업·인턴을 골라서 코딩·데이터 전공 과목을 먼저 듣는 계획을 추천해요.'
        : 'You picked jobs/internships: programming and data courses come first.'
  return ''
}

/** Aims that state a preference strong enough to open that plan instead of the fastest one. */
export const opensPreferred = (a: QuickAnswers): boolean => a.aims.some((x) => x === 'gpa' || x === 'transfer' || x === 'career')

export function toConstraints(a: QuickAnswers, nextTerm: string): GoalConstraints {
  const c = emptyConstraints()
  const n = a.next === 'intern' && a.internClasses ? 0 : awayLength(a)
  if (n > 0) {
    const start = a.awayStart ?? nextTerm
    c.leaveTerms = regularTermsFrom(start, n)
    if (a.next === 'military') c.military = { terms: n, assumed: a.awayTerms === undefined, start }
  }
  if (a.fairfax === 'lastTwo') c.lastN = { n: 2, campus: 'Fairfax' }
  if (a.fairfax === 'no') c.noFairfax = true
  if (a.fairfax === 'term' && a.fairfaxTerm && !c.leaveTerms.includes(a.fairfaxTerm)) {
    const nextRegular = nextTerms(a.fairfaxTerm, 1, { includeSummer: false }).map(formatTerm)[0]
    c.fairfaxTerms = nextRegular && !c.leaveTerms.includes(nextRegular) ? [a.fairfaxTerm, nextRegular] : [a.fairfaxTerm]
  }
  if (a.load) c.perTermCredits = a.load
  return c
}

const AIM_TEXT: Record<Aim, { ko: string; en: string }> = {
  fast: { ko: '가능하면 빨리 졸업', en: 'graduate as soon as possible' },
  gpa: { ko: 'GPA 올리기', en: 'raise my GPA' },
  transfer: { ko: '편입 고려', en: 'considering a transfer' },
  career: { ko: '취업·인턴 준비', en: 'prepare for jobs and internships' },
}

/** A goal sentence built from the answers, sent to the AI counselor (plus whatever the student typed). */
export function toGoalText(a: QuickAnswers, nextTerm: string, lang: 'ko' | 'en', extra = ''): string {
  const ko = lang === 'ko'
  const parts: string[] = []
  const n = awayLength(a)
  const start = a.awayStart ?? nextTerm
  if (a.next === 'military') parts.push(ko ? `${start}부터 군복무로 ${n}학기 휴학` : `military service from ${start}, ${n} terms away`)
  else if (a.next === 'leave') parts.push(ko ? `${start}부터 ${n}학기 휴학` : `leave of absence from ${start} for ${n} term(s)`)
  else if (a.next === 'intern' && a.internClasses) parts.push(ko ? `${start}부터 ${n}학기 인턴하면서 ${INTERN_CLASS_CREDITS}학점만 수강` : `internship from ${start} for ${n} term(s) with ${INTERN_CLASS_CREDITS} credits of classes`)
  else if (a.next === 'intern') parts.push(ko ? `${start}부터 ${n}학기 인턴(수업 없음)` : `internship from ${start} for ${n} term(s), no classes`)
  else parts.push(ko ? `${nextTerm}에 평소대로 수강` : `studying as usual in ${nextTerm}`)
  if (a.fairfax === 'lastTwo') parts.push(ko ? '마지막 2학기는 Fairfax' : 'last two terms at Fairfax')
  if (a.fairfax === 'term' && a.fairfaxTerm) parts.push(ko ? `${a.fairfaxTerm}에 Fairfax` : `Fairfax in ${a.fairfaxTerm}`)
  if (a.fairfax === 'no') parts.push(ko ? 'Fairfax 갈 계획 없음' : 'no plan to go to Fairfax')
  if (a.load) parts.push(ko ? `학기당 ${a.load}학점` : `${a.load} credits per term`)
  for (const x of a.aims) parts.push(AIM_TEXT[x][lang])
  const base = parts.join(ko ? ', ' : '; ')
  return extra.trim() ? `${base}.\n${extra.trim()}` : `${base}.`
}

/** The picked conditions in one short line, shown on step 2 and the results so the plan always says what it assumed. */
export function conditionsLine(a: QuickAnswers, nextTerm: string, lang: 'ko' | 'en'): string {
  const ko = lang === 'ko'
  const parts: string[] = []
  if (a.next !== 'study') {
    const n = awayLength(a)
    const start = a.awayStart ?? nextTerm
    const span = upcomingTerms(start, n)
    const range = span.length > 1 ? `${span[0]}~${span.at(-1)}` : start
    const what = ko ? { leave: '휴학', military: '군복무', intern: '인턴' }[a.next] : { leave: 'Leave', military: 'Military service', intern: 'Internship' }[a.next]
    parts.push(ko ? `${what} ${range} (${n}학기)` : `${what} ${range} (${n} term${n > 1 ? 's' : ''})`)
  } else parts.push(ko ? '휴학·군복무 없음' : 'No leave or service')
  parts.push(
    a.fairfax === 'no'
      ? ko ? 'Fairfax 안 감' : 'No Fairfax'
      : a.fairfax === 'term' && a.fairfaxTerm
        ? ko ? `Fairfax ${a.fairfaxTerm}부터` : `Fairfax from ${a.fairfaxTerm}`
        : ko ? 'Fairfax 마지막 2학기' : 'Fairfax last 2 terms',
  )
  return parts.join(' · ')
}
