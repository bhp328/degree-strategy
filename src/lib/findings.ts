import type { Basis, Severity } from '../ai/schema.ts'
import {
  computeGpa,
  computeStanding,
  creditSummary,
  formatTerm,
  nextTerms,
  parseTerm,
  projectGpa,
  requiredAverageGpa,
  resolveRepeats,
  validatePlan,
  MAX_CREDITS_FALL_SPRING,
  type Plan,
  type PrereqExpr,
  type PrereqMap,
} from './engine.ts'
import { gradePoints, meetsMinGrade } from './grades.ts'
import { matchesOption, walkBlocks } from './match.ts'
import type { AcademicProfile, RequirementBlock } from './types.ts'

/**
 * Deterministic "what should the student know" findings. No AI involved: this runs instantly
 * and is the fallback when every AI provider is down. Every finding names its basis.
 */
export interface Finding {
  id: string
  kind: 'risk' | 'opportunity'
  title: string
  detail: string
  basis: Basis
  severity: Severity
  codes?: string[]
}

export interface FindingsOptions {
  /** Prerequisite map for the student's program (src/ai/prereqs.ts). Enables bottleneck/retake checks. */
  prereqs?: PrereqMap
  /** An optional plan (e.g. the AI's or the student's) to check for applicability, duplicates, overload. */
  plan?: Plan
  lang?: 'ko' | 'en'
  /** Student is on the Mason Korea track (Fairfax gate applies). Default: inferred from campus text. */
  korea?: boolean
  /** First term the planner schedules (standing.nextTerm). The pace estimate counts from it, so it matches the plans. */
  startTerm?: string
}

const SEV: Record<Severity, number> = { high: 0, medium: 1, low: 2 }

/* ---------- helpers ---------- */

function openBlocks(profile: AcademicProfile): RequirementBlock[] {
  const out: RequirementBlock[] = []
  walkBlocks(profile.requirements, (b) => {
    if (b.status !== 'complete') out.push(b)
  })
  return out
}

function allBlocks(profile: AcademicProfile): RequirementBlock[] {
  const out: RequirementBlock[] = []
  walkBlocks(profile.requirements, (b) => out.push(b))
  return out
}

function passedSet(profile: AcademicProfile): Map<string, string | null> {
  const best = new Map<string, string | null>()
  for (const a of profile.attempts) {
    const ok = a.status === 'transfer' || a.status === 'test' || (a.status === 'completed' && (gradePoints(a.grade) ?? 0) > 0)
    if (!ok) continue
    const prev = best.get(a.code)
    if (prev === undefined || (gradePoints(a.grade) ?? 0) > (gradePoints(prev) ?? 0)) best.set(a.code, a.grade)
  }
  return best
}

/** Audit attribute tags printed as "Arts [UFA]". */
function attributeTags(profile: AcademicProfile): Set<string> {
  const out = new Set<string>()
  walkBlocks(profile.requirements, (b) => {
    for (const o of [...b.stillNeeded.options, ...b.rules]) for (const a of o.attributes) for (const m of a.matchAll(/\[([A-Z]{2,5})\]/g)) out.add(m[1] ?? '')
  })
  return out
}

/**
 * Codes that are not real courses: generic free-elective placeholders ("FREE 100") and Mason Core
 * attribute tags used as a course subject ("UFA 101"). Findings about them are noise.
 */
export function isPlaceholderCode(code: string, tags: ReadonlySet<string> = new Set()): boolean {
  const subject = /^([A-Z]{2,5}) /.exec(code)?.[1] ?? ''
  return subject === 'FREE' || /^UF[A-Z]$/.test(subject) || tags.has(subject)
}

/** Explicit codes still needed by open "take at least" rules. */
export function openNeedCodes(profile: AcademicProfile): string[] {
  const out = new Set<string>()
  for (const b of openBlocks(profile)) {
    for (const o of b.stillNeeded.options) if (o.mode === 'atLeast') for (const c of o.codes) out.add(c)
  }
  return [...out]
}

type Applicability = 'applies' | 'unknown' | 'none'

/** Does `code` fit any still-open requirement rule? */
function fitsOpenNeeds(code: string, open: readonly RequirementBlock[]): Applicability {
  let unknown = false
  for (const b of open) {
    for (const o of b.stillNeeded.options) {
      if (o.mode !== 'atLeast') continue
      const m = matchesOption(code, o)
      if (m === true) return 'applies'
      if (m === null) unknown = true
    }
  }
  return unknown ? 'unknown' : 'none'
}

function appliedCodes(profile: AcademicProfile): Map<string, RequirementBlock[]> {
  const m = new Map<string, RequirementBlock[]>()
  for (const b of allBlocks(profile)) {
    for (const c of b.courses) m.set(c.code, [...(m.get(c.code) ?? []), b])
  }
  return m
}

/* ---------- prerequisite depth ---------- */

interface Depth {
  terms: number
  path: string[]
}

function chainDepth(
  code: string,
  map: PrereqMap,
  done: ReadonlySet<string>,
  memo: Map<string, Depth>,
  stack: Set<string> = new Set(),
): Depth {
  const hit = memo.get(code)
  if (hit) return hit
  if (stack.has(code)) return { terms: 1, path: [code] }
  stack.add(code)
  const expr = map[code]
  let worst: Depth = { terms: 0, path: [] }
  const evalExpr = (e: PrereqExpr): Depth => {
    if (typeof e === 'string') return evalExpr({ code: e })
    if ('all' in e) {
      return e.all.map(evalExpr).reduce((a, b) => (b.terms > a.terms ? b : a), { terms: 0, path: [] } as Depth)
    }
    if ('any' in e) {
      const ds = e.any.map(evalExpr)
      return ds.reduce((a, b) => (b.terms < a.terms ? b : a), ds[0] ?? { terms: 0, path: [] })
    }
    if (done.has(e.code)) return { terms: 0, path: [] }
    return chainDepth(e.code, map, done, memo, stack)
  }
  if (expr) worst = evalExpr(expr)
  stack.delete(code)
  const d: Depth = { terms: worst.terms + 1, path: [...worst.path, code] }
  memo.set(code, d)
  return d
}

/* ---------- main ---------- */

export function computeFindings(profile: AcademicProfile, opts: FindingsOptions = {}): Finding[] {
  const ko = (opts.lang ?? 'ko') === 'ko'
  const t = (k: string, e: string): string => (ko ? k : e)
  const out: Finding[] = []
  const add = (f: Finding): void => {
    out.push(f)
  }

  const standing = computeStanding(profile.attempts)
  const passed = passedSet(profile)
  const inProg = profile.attempts.filter((a) => a.status === 'in_progress')
  const inProgCodes = new Set(inProg.map((a) => a.code))
  const hasAudit = profile.sources.audit === true && profile.requirements.length > 0
  const open = hasAudit ? openBlocks(profile) : []
  const summary = creditSummary(profile.attempts)
  const done = new Set<string>([...passed.keys(), ...inProgCodes])
  const korea = opts.korea ?? /korea|songdo|incheon|송도/i.test(profile.student.campus ?? '')

  /* 1. courses (in progress or planned) that apply to no remaining requirement */
  if (hasAudit) {
    const applied = appliedCodes(profile)
    const candidates = new Map<string, string>()
    for (const a of inProg) candidates.set(a.code, t('수강 중', 'in progress'))
    for (const pt of opts.plan ?? []) for (const c of pt.courses) if (!candidates.has(c.code)) candidates.set(c.code, `${t('계획', 'planned')} ${pt.term}`)
    const tags = attributeTags(profile)
    for (const [code, where] of candidates) {
      if (isPlaceholderCode(code, tags)) continue
      const blocks = applied.get(code) ?? []
      const usesOpen = blocks.some((b) => b.status !== 'complete')
      const onlyComplete = blocks.length > 0 && !usesOpen
      const fit = fitsOpenNeeds(code, open)
      if (usesOpen || fit === 'applies') continue
      if (onlyComplete) {
        add({
          id: `already-satisfied:${code}`,
          kind: 'risk',
          title: t(`${code}: 이미 채운 조건에만 들어가요`, `${code}: only fills an already-complete requirement`),
          detail: t(
            `${where}인 ${code}는 Audit상 완료된 요건(${blocks.map((b) => b.title).slice(0, 2).join(', ')})에만 적용됩니다. 남은 요건에는 도움이 되지 않고 총 학점(일반 선택)으로만 계산될 수 있습니다.`,
            `${code} (${where}) only applies to requirements the audit shows as complete (${blocks.map((b) => b.title).slice(0, 2).join(', ')}). It does not reduce remaining requirements; it may count only as general electives.`,
          ),
          basis: 'audit',
          severity: 'medium',
          codes: [code],
        })
      } else if (fit === 'none') {
        add({
          id: `no-requirement:${code}`,
          kind: 'risk',
          title: t(`${code}: 남은 졸업 조건 어디에도 안 들어가요`, `${code}: applies to no remaining requirement`),
          detail: t(
            `${where}인 ${code}는 Audit의 남은 요건 어디에도 적용되지 않습니다. 총 학점(일반 선택)으로만 계산될 수 있으니 필요한 과목인지 확인하세요.`,
            `${code} (${where}) matches no remaining audit requirement. It may count only toward total credits (free electives); confirm it is worth taking.`,
          ),
          basis: 'audit',
          severity: 'medium',
          codes: [code],
        })
      } else {
        add({
          id: `unclear:${code}`,
          kind: 'risk',
          title: t(`${code}: 어느 조건에 들어가는지 불확실`, `${code}: unclear which requirement it fills`),
          detail: t(
            `${code}가 Audit의 남은 요건(교양 속성 등)에 적용되는지 코드로 판정할 수 없습니다. 속성 요건은 Audit의 "Planned View"나 advisor에게 확인하세요.`,
            `Cannot tell whether ${code} fills a remaining attribute-based requirement. Check the audit's Planned View or ask your advisor.`,
          ),
          basis: 'confirm',
          severity: 'low',
          codes: [code],
        })
      }
    }
  }

  /* 2. requirements that are nearly done */
  if (hasAudit) {
    const near: { b: RequirementBlock; left: string }[] = []
    for (const b of open) {
      if (b.status === 'in_progress') continue
      const opts2 = b.stillNeeded.options.filter((o) => o.mode === 'atLeast')
      const courseNeeds = opts2.filter((o) => o.unit === 'courses')
      const credNeeds = opts2.filter((o) => o.unit === 'credits')
      const courseLeft = courseNeeds.reduce((n, o) => n + o.quantity, 0)
      const credLeft = credNeeds.reduce((n, o) => n + o.quantity, 0)
      if (opts2.length > 0 && courseNeeds.length === opts2.length && courseLeft === 1) near.push({ b, left: t('1과목', '1 course') })
      else if (opts2.length > 0 && credNeeds.length === opts2.length && credLeft > 0 && credLeft <= 3) near.push({ b, left: t(`${credLeft}학점`, `${credLeft} credits`) })
    }
    for (const { b, left } of near.slice(0, 3)) {
      add({
        id: `nearly-done:${b.title}`,
        kind: 'opportunity',
        title: t(`${b.title}: ${left}만 남음`, `${b.title}: only ${left} left`),
        detail: t(
          `이 요건은 ${left}만 더 채우면 완료됩니다. 수강 중 과목이나 다음 학기 계획으로 먼저 닫을 수 있는지 보세요.`,
          `This requirement needs only ${left} more. See whether an in-progress or next-term course can close it.`,
        ),
        basis: 'audit',
        severity: 'low',
      })
    }
  }

  /* 3. prerequisite chain vs remaining terms */
  if (opts.prereqs && Object.keys(opts.prereqs).length > 0 && summary.creditsRemaining > 0) {
    const remainingTerms = Math.max(1, Math.ceil(Math.max(summary.creditsRemaining, summary.upperRemaining) / 15))
    const targets = new Set<string>(openNeedCodes(profile))
    const memo = new Map<string, Depth>()
    let best: Depth | undefined
    for (const c of targets) {
      if (done.has(c)) continue
      const d = chainDepth(c, opts.prereqs, done, memo)
      if (d.terms >= 2 && (!best || d.terms > best.terms)) best = d
    }
    if (best && best.terms >= Math.min(remainingTerms, 3)) {
      const over = best.terms > remainingTerms
      const tight = best.terms === remainingTerms
      add({
        id: `bottleneck:${best.path.at(-1) ?? ''}`,
        kind: 'risk',
        title: t(`선수과목 사슬 ${best.terms}단계: ${best.path.join(' → ')}`, `${best.terms}-step prerequisite chain: ${best.path.join(' -> ')}`),
        detail: t(
          `${best.path.at(-1)}까지 순서대로 ${best.terms}학기가 필요합니다(카탈로그 선수과목 기준). 남은 학점은 약 ${summary.creditsRemaining}학점(학기당 15학점이면 약 ${remainingTerms}학기)이라 ${over ? '졸업 시점을 이 사슬이 결정합니다' : tight ? '여유가 없습니다' : '일정이 빠듯할 수 있습니다'}. 개설 학기·여름 개설 여부는 Course Sections에서 확인하세요.`,
          `Reaching ${best.path.at(-1)} takes ${best.terms} sequential terms (catalog prerequisites). With about ${summary.creditsRemaining} credits left (~${remainingTerms} terms at 15 credits) this chain ${over ? 'decides your graduation term' : tight ? 'leaves no slack' : 'may be tight'}. Check offering terms and summer availability in Course Sections.`,
        ),
        basis: 'estimate',
        severity: over ? 'high' : tight ? 'medium' : 'low',
        codes: best.path,
      })
    }
  }

  /* 4. GPA thresholds */
  const gpa = standing.gpa
  if (gpa !== null) {
    const cur = computeGpa(profile.attempts)
    if (gpa < 2.0) {
      const newCr = standing.inProgressCredits > 0 ? standing.inProgressCredits : 15
      const need = requiredAverageGpa(cur, newCr, 2.0)
      add({
        id: 'gpa-below-2',
        kind: 'risk',
        title: t(`누적 GPA ${gpa.toFixed(2)}: 2.00 미만`, `Cumulative GPA ${gpa.toFixed(2)} is below 2.00`),
        detail: t(
          `졸업(2.00)과 Fairfax 전환(GPA 2.0) 조건에 미달합니다. 앞으로 ${newCr}학점의 평균이 ${need !== null && need <= 4 ? need.toFixed(2) : '4.0 초과'} 이상이어야 2.00에 닿습니다${need !== null && need > 4 ? '(한 학기로는 불가능, 여러 학기에 걸쳐 회복)' : ''}. 학사경고·보호관찰 상태면 학기당 13학점 제한이 있습니다.`,
          `This is under the graduation (2.00) and Fairfax-transition (2.0) thresholds. The next ${newCr} credits must average ${need !== null && need <= 4 ? need.toFixed(2) : 'above 4.0'} to reach 2.00${need !== null && need > 4 ? ' (not possible in one term; recover over several)' : ''}. On probation or warning the load cap is 13 credits.`,
        ),
        basis: 'official',
        severity: 'high',
      })
    } else if (gpa < 2.3 && standing.inProgressCredits > 0) {
      const worst = projectGpa(
        profile.attempts,
        inProg.map((a) => ({ code: a.code, grade: 'C-', credits: a.credits })),
      )
      add({
        id: 'gpa-thin-margin',
        kind: 'risk',
        title: t(`GPA ${gpa.toFixed(2)}: 2.00 기준까지 여유 적음`, `GPA ${gpa.toFixed(2)}: thin margin over 2.00`),
        detail: t(
          `수강 중 과목이 모두 C-라면 GPA는 ${worst.projected?.toFixed(2) ?? '?'}가 됩니다${(worst.projected ?? 4) < 2.0 ? ' (2.00 미만)' : ''}. 이번 학기 성적이 졸업·Fairfax 조건에 직접 영향을 줍니다.`,
          `If every in-progress course ends at C-, GPA becomes ${worst.projected?.toFixed(2) ?? '?'}${(worst.projected ?? 4) < 2.0 ? ' (below 2.00)' : ''}. This term's grades directly affect graduation and Fairfax eligibility.`,
        ),
        basis: 'official',
        severity: (worst.projected ?? 4) < 2.0 ? 'high' : 'medium',
      })
    }
  }
  for (const b of allBlocks(profile)) {
    if (b.pgpa !== undefined && b.pgpa < 2.0) {
      add({
        id: `pgpa:${b.title}`,
        kind: 'risk',
        title: t(`${b.title}: 프로그램 GPA ${b.pgpa.toFixed(2)}`, `${b.title}: program GPA ${b.pgpa.toFixed(2)}`),
        detail: t('프로그램(전공) GPA가 2.00 미만이면 해당 학위·전공 요건을 채워도 졸업이 막힐 수 있습니다.', 'A program GPA under 2.00 can block graduation even when course requirements are met.'),
        basis: 'audit',
        severity: 'high',
      })
    }
  }

  /* 5. repeat candidates: weak grade in a course that something still depends on */
  {
    const { counted } = resolveRepeats(profile.attempts)
    const needed = new Set(openNeedCodes(profile))
    const attemptsBy = new Map<string, number>()
    for (const a of profile.attempts) if (a.status === 'completed' && gradePoints(a.grade) !== undefined) attemptsBy.set(a.code, (attemptsBy.get(a.code) ?? 0) + 1)
    const blockers = new Map<string, string[]>()
    if (opts.prereqs) {
      const leaves = (e: PrereqExpr, out: { code: string; minGrade?: string }[]): void => {
        if (typeof e === 'string') out.push({ code: e })
        else if ('all' in e) e.all.forEach((x) => leaves(x, out))
        else if ('any' in e) e.any.forEach((x) => leaves(x, out))
        else out.push({ code: e.code, minGrade: e.minGrade })
      }
      for (const [course, expr] of Object.entries(opts.prereqs)) {
        if (passed.has(course) || inProgCodes.has(course)) continue
        const ls: { code: string; minGrade?: string }[] = []
        leaves(expr, ls)
        for (const l of ls) {
          const have = counted.find((a) => a.code === l.code)
          if (have && l.minGrade && !meetsMinGrade(have.grade, l.minGrade)) blockers.set(l.code, [...(blockers.get(l.code) ?? []), `${course} (min ${l.minGrade})`])
        }
      }
    }
    for (const a of counted) {
      const p = gradePoints(a.grade)
      if (p === undefined || p >= 2.0) continue
      if (inProgCodes.has(a.code) && a.status !== 'completed') continue
      const blocks = blockers.get(a.code) ?? []
      const required = needed.has(a.code)
      if (blocks.length === 0 && !required) continue
      const n = attemptsBy.get(a.code) ?? 1
      add({
        id: `retake:${a.code}`,
        kind: 'risk',
        title: t(`${a.code} 재수강 후보 (${a.grade})`, `${a.code}: retake candidate (${a.grade})`),
        detail: t(
          `${a.code}의 현재 성적 ${a.grade}${blocks.length > 0 ? `는 ${blocks.slice(0, 3).join(', ')}의 선수과목 최소 성적에 못 미칩니다` : '로는 남은 요건을 채우지 못할 수 있습니다'}. 재수강하면 최신 성적이 GPA에 반영되지만(최대 3회 시도) 추가 학점은 없습니다. 현재 ${n}회 시도.`,
          `${a.grade} in ${a.code} ${blocks.length > 0 ? `falls below the prerequisite minimum for ${blocks.slice(0, 3).join(', ')}` : 'may not satisfy a remaining requirement'}. A retake replaces the GPA grade (up to 3 graded attempts) but adds no credits. Attempts so far: ${n}.`,
        ),
        basis: 'official',
        severity: n >= 2 ? 'high' : 'medium',
        codes: [a.code],
      })
    }
  }

  /* 6. credit load / pace */
  if (standing.inProgressCredits > MAX_CREDITS_FALL_SPRING) {
    add({
      id: 'overload-now',
      kind: 'risk',
      title: t(`이번 학기 ${standing.inProgressCredits}학점`, `${standing.inProgressCredits} credits this term`),
      detail: t(`학기 최대 ${MAX_CREDITS_FALL_SPRING}학점을 넘었습니다. 승인 없이는 등록되지 않을 수 있습니다.`, `Over the ${MAX_CREDITS_FALL_SPRING}-credit term maximum; this may need approval.`),
      basis: 'official',
      severity: 'medium',
    })
  }
  if (summary.upperRemaining > summary.creditsRemaining) {
    add({
      id: 'upper-squeeze',
      kind: 'risk',
      title: t('상급(300+) 학점이 졸업 학점보다 먼저 부족', 'Upper-level credits are the binding constraint'),
      detail: t(
        `졸업까지 ${summary.creditsRemaining}학점 남았지만 상급 학점은 ${summary.upperRemaining}학점 더 필요합니다. 실제로 더 들어야 할 학점은 최소 ${summary.upperRemaining}학점이고, 모두 300 이상이어야 합니다.`,
        `${summary.creditsRemaining} credits remain, but ${summary.upperRemaining} more must be 300-level or above, so at least ${summary.upperRemaining} more credits are needed, all upper-level.`,
      ),
      basis: 'official',
      severity: 'high',
    })
  }
  const need = Math.max(summary.creditsRemaining, summary.upperRemaining)
  const lastKnown = inProg.map((a) => a.term).filter(Boolean).sort().at(-1) ?? standing.lastCompletedTerm
  const start = opts.startTerm ? parseTerm(opts.startTerm) : null
  if (need > 0 && (start || (lastKnown && parseTerm(lastKnown)))) {
    const regular = (n: number): string => {
      const terms = start ? [start, ...nextTerms(start, n * 2 + 2, { includeSummer: false })] : nextTerms(lastKnown!, n * 2 + 2, { includeSummer: false })
      return formatTerm(terms[n - 1] ?? terms.at(-1) ?? { season: 'Fall', year: 2099 })
    }
    const n15 = Math.ceil(need / 15)
    const n18 = Math.ceil(need / 18)
    add({
      id: 'pace',
      kind: n18 < n15 ? 'opportunity' : 'risk',
      title: t(`졸업까지 ${need}학점: 학기당 15학점이면 ${regular(n15)}`, `${need} credits to graduate: ${regular(n15)} at 15 per term`),
      detail: t(
        `학점만 보면 학기당 15학점은 ${regular(n15)}, 18학점은 ${regular(n18)}에 졸업학점이 찹니다(여름 제외, 요건·선수과목·개설 학기는 반영 안 됨). 실제 졸업 학기는 전공 요건이 정합니다.`,
        `By credits alone, 15 per term reaches 120 in ${regular(n15)}; 18 per term in ${regular(n18)} (no summer; requirements, prerequisites and offerings are not modelled). Your actual graduation term depends on major requirements.`,
      ),
      basis: 'estimate',
      severity: 'low',
    })
  }

  /* 7. Mason Korea: Fairfax gate reminder */
  if (korea && summary.creditsRemaining > 25) {
    add({
      id: 'fairfax-gate',
      kind: 'risk',
      title: t('Fairfax 전환 조건', 'Fairfax transition conditions'),
      detail: t(
        'Mason Korea는 Fairfax에서 정규 2개 학기(6+7 또는 7+8학기)를 이수해야 합니다. 전환 전 1~5(또는 1~6)학기 과목을 모두 마치고 GPA 2.0 이상이어야 하며, 여름·초과수강·타교 학점으로 이 두 학기를 줄일 수 없습니다. 전환 신청과 advisor 면담이 필요합니다.',
        'Mason Korea students must complete two regular semesters at Fairfax (semesters 6+7 or 7+8). Before moving, all courses of semesters 1-5 (or 1-6) must be done with GPA 2.0+; summer, overload or other-school credit cannot shorten them. A transition application and advisor meeting are required.',
      ),
      basis: 'official',
      severity: 'low',
    })
  }

  /* 8. plan checks */
  if (opts.plan && opts.plan.length > 0) {
    const v = validatePlan(profile, opts.plan, { prereqs: opts.prereqs })
    for (const i of v.issues) {
      if (i.kind === 'duplicate_passed' || i.kind === 'duplicate_in_progress' || i.kind === 'duplicate_in_plan') {
        add({ id: `plan:${i.kind}:${i.code ?? ''}`, kind: 'risk', title: t(`계획에 중복: ${i.code ?? ''}`, `Plan duplicate: ${i.code ?? ''}`), detail: i.message, basis: 'audit', severity: 'high', codes: i.code ? [i.code] : undefined })
      } else if (i.kind === 'prereq') {
        add({ id: `plan:prereq:${i.code ?? ''}:${i.term ?? ''}`, kind: 'risk', title: t(`선수과목 순서: ${i.code ?? ''}`, `Prerequisite order: ${i.code ?? ''}`), detail: i.message, basis: 'official', severity: 'high', codes: i.code ? [i.code] : undefined })
      } else if (i.kind === 'overload') {
        add({ id: `plan:overload:${i.term ?? ''}`, kind: 'risk', title: t(`학점 과부하: ${i.term ?? ''}`, `Overload: ${i.term ?? ''}`), detail: i.message, basis: 'official', severity: 'medium' })
      }
    }
  }

  // de-duplicate by id, then order by severity (stable)
  const seen = new Set<string>()
  return out
    .filter((f) => (seen.has(f.id) ? false : (seen.add(f.id), true)))
    .map((f, i) => ({ f, i }))
    .sort((a, b) => SEV[a.f.severity] - SEV[b.f.severity] || a.i - b.i)
    .map(({ f }) => f)
}
