import { isUpperLevel, parseTerm, type PrereqExpr, type PrereqMap } from '../lib/engine.ts'
import { gradePoints, isPassingGrade, meetsMinGrade, normalizeGrade } from '../lib/grades.ts'
import type { AcademicProfile, CourseAttempt } from '../lib/types.ts'
import { exprCodes } from '../ai/prereqs.ts'
import type { Semester as AppSemester } from '../app/model.ts'

export type Lang = 'ko' | 'en'
type SemesterLike = Pick<AppSemester, 'term' | 'kind' | 'campus'> & { courses: readonly { code: string; credits: number; satisfies?: readonly string[]; source?: string }[] }

/** Regular-semester flat-rate tuition upper bound (Mason Korea Songdo: 12–16 cr; Fairfax MK-rate: 12–15 cr). */
export const FLAT_TUITION_MIN_CREDITS = 12
export const FLAT_TUITION_MAX_CREDITS = 16
export const FAIRFAX_FLAT_TUITION_MAX_CREDITS = 15
/** Number of regular Fairfax transition semesters covered by the Mason Korea flat tuition rate. */
export const FAIRFAX_MK_RATE_SEMESTERS = 2

export interface CostTerm {
  term: string
  credits: number
  campus: string | undefined
  extraCredits?: number
}

export interface CostSignals {
  /** Regular study terms exceeding the campus flat-rate cap (Songdo >16 cr; Fairfax >15 cr). */
  overloadTerms: CostTerm[]
  /** Summer terms with planned courses (billed separately per credit). */
  summerTerms: CostTerm[]
  /** Number of regular Fall/Spring `study` semesters planned at Fairfax. */
  fairfaxRegularCount: number
  /** True when `fairfaxRegularCount > 2` (3rd+ regular Fairfax term forfeits MK flat tuition rate). */
  fairfaxExtraCost: boolean
  /** Non-final regular `study` terms with fewer than 12 credits (part-time billing & full-time/visa check). */
  partTimeTerms: CostTerm[]
  /** Concise UI badge strings in the requested language. */
  tags: string[]
  /** True when any financial / billing flag applies to this plan. */
  hasFlags: boolean
}

export interface BottleneckCourse {
  code: string
  credits: number
  /** Later-term courses in the same strategy that directly or transitively depend on this course. */
  unlocks: string[]
}

export interface BackupCourse {
  code: string
  credits: number
  fromTerm: string
  satisfies: string[]
  reason: string
}

export interface BackupPlan {
  /** Next regular study term (or first term with courses if none), or null if the strategy has no courses. */
  term: string | null
  campus: string | undefined | null
  /** Next-term courses that unlock later-term courses in this strategy (highest registration priority). */
  bottlenecks: BottleneckCourse[]
  /** Next-term courses with no downstream dependents in later terms (safer to swap if closed). */
  flexible: string[]
  /** Up to 3 backup courses or open-elective/Mason Core swaps ready to enroll in right now. */
  backups: BackupCourse[]
  /** Actionable KO/EN checklist for waitlists, 48h overrides, and protecting 12 cr full-time status. */
  checklist: string[]
}

const normCode = (code: string): string => code.trim().toUpperCase().replace(/\s+/g, ' ')
const isSummerTerm = (m: Pick<SemesterLike, 'term' | 'kind'>): boolean => m.kind === 'summer' || parseTerm(m.term)?.season === 'Summer'
const semesterCredits = (m: Pick<SemesterLike, 'courses'>): number => m.courses.reduce((sum, c) => sum + c.credits, 0)
const isOpenSlot = (code: string, source?: string): boolean => source === 'code-fill' || /^FREE\s+\d+/i.test(normCode(code))

/**
 * Computes factual tuition and billing signals for a semester plan based on Mason Korea / GMU policy:
 *  - Songdo 12–16 cr flat-rate band (>16 cr incurs per-credit overload tuition)
 *  - Fairfax MK-rate 12–15 cr flat-rate band (>15 cr incurs per-credit overload tuition)
 *  - Summer courses billed separately per credit
 *  - First 2 regular Fairfax semesters pay Mason Korea flat rate; 3rd+ pays standard Fairfax out-of-state tuition
 *  - Non-final regular study terms under 12 cr trigger part-time per-credit billing & full-time/visa checks
 */
export function costSignalsOf(semesters: readonly SemesterLike[], lang: Lang = 'ko'): CostSignals {
  const overloadTerms: CostTerm[] = []
  const summerTerms: CostTerm[] = []
  const partTimeTerms: CostTerm[] = []
  const regularStudy: { sem: SemesterLike; credits: number }[] = []

  for (const m of semesters) {
    const cr = semesterCredits(m)
    if (isSummerTerm(m)) {
      if (m.courses.length > 0 && cr > 0) {
        summerTerms.push({ term: m.term, credits: cr, campus: m.campus })
      }
      continue
    }
    if (m.kind === 'study') {
      regularStudy.push({ sem: m, credits: cr })
    }
    const bandMax = m.campus === 'Fairfax' ? FAIRFAX_FLAT_TUITION_MAX_CREDITS : FLAT_TUITION_MAX_CREDITS
    if (m.kind !== 'leave' && cr > bandMax) {
      overloadTerms.push({ term: m.term, credits: cr, campus: m.campus, extraCredits: Math.max(0, cr - bandMax) })
    }
  }

  const fairfaxRegularCount = regularStudy.filter(({ sem }) => sem.campus === 'Fairfax').length
  const fairfaxExtraCost = fairfaxRegularCount > FAIRFAX_MK_RATE_SEMESTERS

  // Non-final regular study terms with >0 and <12 credits (graduating final term may legitimately be <12 cr)
  for (const entry of regularStudy.slice(0, -1)) {
    if (entry.credits > 0 && entry.credits < FLAT_TUITION_MIN_CREDITS) {
      partTimeTerms.push({ term: entry.sem.term, credits: entry.credits, campus: entry.sem.campus })
    }
  }

  const tags: string[] = []
  if (fairfaxExtraCost) {
    tags.push(lang === 'ko' ? 'Fairfax 3학기+ 본교 학비' : '3rd+ Fairfax: full US tuition')
  }
  if (overloadTerms.length > 0) {
    const extraTotal = overloadTerms.reduce((n, t) => n + (t.extraCredits ?? 0), 0)
    tags.push(
      lang === 'ko'
        ? `정액 초과 추가 학비 +${extraTotal}학점 (${overloadTerms.length}학기)`
        : `Extra tuition +${extraTotal}cr (${overloadTerms.length})`,
    )
  }
  if (summerTerms.length > 0) {
    tags.push(
      lang === 'ko'
        ? `여름 별도 학비 (${summerTerms.length}회)`
        : `Separate summer tuition (${summerTerms.length})`,
    )
  }
  if (partTimeTerms.length > 0) {
    tags.push(
      lang === 'ko'
        ? `12학점 미만 파트타임 (${partTimeTerms.length}학기)`
        : `Part-time <12cr (${partTimeTerms.length})`,
    )
  }

  return {
    overloadTerms,
    summerTerms,
    fairfaxRegularCount,
    fairfaxExtraCost,
    partTimeTerms,
    tags,
    hasFlags: tags.length > 0,
  }
}

/* ---------- prerequisite readiness & downstream dependency graph ---------- */

interface HaveNow {
  grade: string | null
  assumed: boolean
}

function attemptEarnsCredit(a: CourseAttempt): boolean {
  if (a.status === 'transfer' || a.status === 'test') {
    const g = normalizeGrade(a.grade)
    return g === null || isPassingGrade(g)
  }
  return a.status === 'completed' && isPassingGrade(a.grade)
}

function buildHaveNow(profile: Pick<AcademicProfile, 'attempts'>): Map<string, HaveNow> {
  const have = new Map<string, HaveNow>()
  for (const a of profile.attempts) {
    const code = normCode(a.code)
    if (a.status === 'in_progress') {
      if (!have.has(code)) have.set(code, { grade: null, assumed: true })
      continue
    }
    if (!attemptEarnsCredit(a)) continue
    const prev = have.get(code)
    const assumed = (a.status === 'transfer' || a.status === 'test') && normalizeGrade(a.grade) === null
    if (!prev || prev.assumed || (gradePoints(a.grade) ?? 0) >= (gradePoints(prev.grade) ?? 0)) {
      have.set(code, { grade: a.grade, assumed })
    }
  }
  return have
}

function isPrereqMet(expr: PrereqExpr | undefined, have: ReadonlyMap<string, HaveNow>): boolean {
  if (!expr) return true
  if (typeof expr === 'string') return isPrereqMet({ code: expr }, have)
  if ('all' in expr) return expr.all.every((e) => isPrereqMet(e, have))
  if ('any' in expr) return expr.any.some((e) => isPrereqMet(e, have))
  const h = have.get(normCode(expr.code))
  return Boolean(h && (h.assumed || meetsMinGrade(h.grade, expr.minGrade)))
}

/**
 * Finds all courses in `laterCodes` that directly or transitively depend on `sourceCode`
 * (ignoring courses whose prerequisites are already met by `haveNow`).
 */
function downstreamIn(
  sourceCode: string,
  laterCodes: ReadonlySet<string>,
  prereqs: PrereqMap,
  haveNow: ReadonlyMap<string, HaveNow>,
): string[] {
  const source = normCode(sourceCode)
  const dependents = new Map<string, Set<string>>()
  for (const target of laterCodes) {
    const expr = prereqs[target]
    if (!expr || isPrereqMet(expr, haveNow)) continue
    for (const req of exprCodes(expr)) {
      const r = normCode(req)
      let set = dependents.get(r)
      if (!set) {
        set = new Set<string>()
        dependents.set(r, set)
      }
      set.add(target)
    }
  }

  const visited = new Set<string>()
  const queue = [source]
  while (queue.length > 0) {
    const cur = queue.shift()
    if (!cur) continue
    const nexts = dependents.get(cur)
    if (!nexts) continue
    for (const dep of nexts) {
      if (dep === source || visited.has(dep)) continue
      visited.add(dep)
      queue.push(dep)
    }
  }
  return [...visited]
}

function waitlistChecklist(lang: Lang): string[] {
  if (lang === 'ko') {
    return [
      '대기(Waitlist)는 자동 등록되지 않아요. 자리가 나면 Mason 이메일로 오는 48시간 오버라이드 알림을 매일 확인하고 기한 안에 직접 등록하세요.',
      '대기 중에도 12학점 풀타임 기준(비자·장학금·학비)을 지키기 위해 대체 과목을 먼저 등록해 두고, 여석이 보여도 대기 등록을 임의로 취소하지 마세요.',
      '등록 보류(Hold)가 있으면 48시간 기한이 지나도 등록이 막혀요. 수강신청 전에 Patriot Web에서 Hold 여부를 먼저 확인하세요.',
      '선수과목 병목 과목이 마감되면 학과/담당 교수님께 Closed Course Override를 요청하고, Academic Advisor와 대체 순서를 확인하세요.',
    ]
  }
  return [
    'Waitlists do not auto-enroll. Check your Mason email daily for a 48-hour waitlist override notice and register before it expires.',
    'Enroll in a backup course to protect 12-credit full-time status while waitlisted, and do not drop your waitlist spot just because an open seat appears.',
    'Clear any registration holds in Patriot Web beforehand—holds block registration while the 48-hour override clock is ticking.',
    'If a prerequisite-bottleneck course is full, request a department/instructor closed-course override and confirm sequencing with your Academic Advisor.',
  ]
}

/**
 * Builds practical next-term closed-class and waitlist guidance for a strategy:
 *  - Separates next regular term's prerequisite-bottleneck courses from flexible courses
 *  - Suggests up to 3 backup courses (non-bottleneck later-term courses with prerequisites met now, or open/Mason Core swaps)
 *  - Provides a concise KO/EN waitlist & override checklist
 */
export function backupPlanFor(
  strategy: { semesters: readonly SemesterLike[] },
  profile: Pick<AcademicProfile, 'attempts'>,
  prereqs: PrereqMap,
  lang: Lang = 'ko',
): BackupPlan {
  const checklist = waitlistChecklist(lang)
  let nextIdx = strategy.semesters.findIndex((m) => m.kind === 'study' && !isSummerTerm(m) && m.courses.length > 0)
  if (nextIdx < 0) nextIdx = strategy.semesters.findIndex((m) => m.courses.length > 0)

  const nextSem = nextIdx >= 0 ? strategy.semesters[nextIdx] : undefined
  if (!nextSem) {
    return { term: null, campus: null, bottlenecks: [], flexible: [], backups: [], checklist }
  }

  const haveNow = buildHaveNow(profile)
  const laterSemesters = strategy.semesters.slice(nextIdx + 1).filter((m) => m.kind !== 'leave')
  const laterCodes = new Set<string>()
  for (const m of laterSemesters) {
    for (const c of m.courses) {
      if (!isOpenSlot(c.code, c.source)) laterCodes.add(normCode(c.code))
    }
  }

  const bottlenecks: BottleneckCourse[] = []
  const flexible: string[] = []
  const nextTermCodes = new Set<string>()

  for (const c of nextSem.courses) {
    const code = normCode(c.code)
    nextTermCodes.add(code)
    if (isOpenSlot(c.code, c.source)) {
      flexible.push(code)
      continue
    }
    const unlocks = downstreamIn(code, laterCodes, prereqs, haveNow)
    if (unlocks.length > 0) {
      bottlenecks.push({ code, credits: c.credits, unlocks })
    } else {
      flexible.push(code)
    }
  }
  bottlenecks.sort((a, b) => b.unlocks.length - a.unlocks.length || a.code.localeCompare(b.code))

  // Suggest up to 3 backups:
  // 1) Concrete non-bottleneck courses from later terms whose prerequisites are already met right now
  // 2) Open elective / Mason Core slots from later terms
  // 3) Fallback generic Mason Core / open elective swap if nothing else is available
  const concreteBackups: BackupCourse[] = []
  const openBackups: BackupCourse[] = []
  const seenBackup = new Set<string>()

  for (let i = 0; i < laterSemesters.length; i++) {
    const m = laterSemesters[i]
    if (!m) continue
    const afterThisTerm = new Set<string>()
    for (const after of laterSemesters.slice(i + 1)) {
      for (const c of after.courses) {
        if (!isOpenSlot(c.code, c.source)) afterThisTerm.add(normCode(c.code))
      }
    }

    for (const c of m.courses) {
      const code = normCode(c.code)
      if (nextTermCodes.has(code) || seenBackup.has(code)) continue

      if (isOpenSlot(c.code, c.source)) {
        const label = c.satisfies?.[0]
        const dedupKey = label ? `open:${label}` : isUpperLevel(code) ? 'open:upper' : 'open:free'
        if (seenBackup.has(dedupKey)) continue
        seenBackup.add(dedupKey)
        const reason = label
          ? lang === 'ko'
            ? `${label} 요건 대체 과목 (${m.term}에서 앞당김)`
            : `${label} requirement swap (pull forward from ${m.term})`
          : isUpperLevel(code)
            ? lang === 'ko'
              ? `상급(300+) 자유 선택 과목으로 대체 (${m.term}에서 앞당김)`
              : `Upper-level (300+) elective swap (pull forward from ${m.term})`
            : lang === 'ko'
              ? `자유 선택·Mason Core 과목으로 대체 (${m.term}에서 앞당김)`
              : `Open elective / Mason Core swap (pull forward from ${m.term})`
        openBackups.push({
          code,
          credits: c.credits,
          fromTerm: m.term,
          satisfies: [...(c.satisfies ?? [])],
          reason,
        })
        continue
      }

      if (haveNow.has(code)) continue
      // Non-bottleneck check: no courses in even later terms depend on this course
      const downstream = downstreamIn(code, afterThisTerm, prereqs, haveNow)
      if (downstream.length > 0) continue
      // Prerequisite check: eligible to enroll right now
      if (!isPrereqMet(prereqs[code], haveNow)) continue

      seenBackup.add(code)
      concreteBackups.push({
        code,
        credits: c.credits,
        fromTerm: m.term,
        satisfies: [...(c.satisfies ?? [])],
        reason:
          lang === 'ko'
            ? `${m.term}에서 앞당겨 수강 가능 (선수과목 충족)`
            : `Can pull forward from ${m.term} (prerequisites met)`,
      })
    }
  }

  const backups = [...concreteBackups, ...openBackups].slice(0, 3)

  if (backups.length === 0) {
    backups.push({
      code: lang === 'ko' ? 'Mason Core / 자유 선택' : 'Mason Core / Open Elective',
      credits: 3,
      fromTerm: nextSem.term,
      satisfies: [],
      reason:
        lang === 'ko'
          ? '대기(Waitlist) 중 12학점 풀타임 유지를 위한 임시 대체 과목'
          : 'Temporary swap to protect 12-credit full-time status while waitlisted',
    })
  }

  return {
    term: nextSem.term,
    campus: nextSem.campus,
    bottlenecks,
    flexible,
    backups,
    checklist,
  }
}
