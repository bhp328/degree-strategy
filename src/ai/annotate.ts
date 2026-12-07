import type { GoalConstraints } from './constraints.ts'
import { regularTermsFrom } from './constraints.ts'
import type { AiFinding, Claim, Strategy } from './schema.ts'
import { compareTerms, parseTerm, termIndex } from '../lib/terms.ts'
import type { AcademicProfile } from '../lib/types.ts'
import type { ValidatedStrategy } from './validate.ts'

/** Code-written notes that are added to the AI answer: disclosed assumptions and last-term warnings. */

type Lang = 'ko' | 'en'

export const militaryAdvisorQuestion = (lang: Lang): string => (lang === 'ko' ? '실제 복무 기간과 복학 학기는 언제인가요? (군 휴학 3학기는 가정입니다)' : 'Actual service length and return term (3 leave semesters were assumed)')

function militaryText(c: GoalConstraints, lang: Lang): { title: string; detail: string } | null {
  const m = c.military
  if (!m || !m.assumed) return null
  const terms = m.start ? regularTermsFrom(m.start, m.terms) : c.leaveTerms.slice(0, m.terms)
  const list = terms.join(', ')
  return lang === 'ko'
    ? {
        title: `군 복무 기간을 ${m.terms}학기로 가정했어요`,
        detail: `복무 기간을 말씀하지 않아서 일반적인 약 18개월(${m.terms}학기)로 가정하고 ${list ? `${list}를 ` : ''}휴학으로 계획했어요. 실제 복무 기간과 복학 학기는 학사 담당에게 확인이 필요해요.`,
      }
    : {
        title: `Military leave assumed to be ${m.terms} semesters`,
        detail: `You did not give a service length, so the plan assumes a typical ~18 months (${m.terms} semesters)${list ? `: ${list}` : ''} with no classes. Confirm the actual service length and return term with the advisor.`,
      }
}

/** Adds the military-length assumption to findings, advisor questions and each strategy's risks (once). */
export function addMilitaryAssumption(
  c: GoalConstraints,
  lang: Lang,
  parts: { findings: readonly AiFinding[]; advisorQuestions: readonly string[]; strategies: readonly Strategy[] },
): { findings: AiFinding[]; advisorQuestions: string[]; strategies: Strategy[] } {
  const t = militaryText(c, lang)
  if (!t) return { findings: [...parts.findings], advisorQuestions: [...parts.advisorQuestions], strategies: [...parts.strategies] }
  const q = militaryAdvisorQuestion(lang)
  const claim: Claim = { text: `${t.title}. ${lang === 'ko' ? '실제 기간은 확인이 필요해요.' : 'Confirm the real length.'}`, basis: 'assumption' }
  return {
    findings: parts.findings.some((f) => f.title === t.title) ? [...parts.findings] : [{ kind: 'risk', title: t.title, detail: t.detail, basis: 'assumption', severity: 'medium' }, ...parts.findings],
    advisorQuestions: parts.advisorQuestions.includes(q) ? [...parts.advisorQuestions] : [q, ...parts.advisorQuestions],
    strategies: parts.strategies.map((s) => (s.risks.some((r) => r.text === claim.text) ? s : { ...s, risks: [claim, ...s.risks] })),
  }
}

const LAST: Record<Lang, { overload: (term: string, n: number) => string; filler: (term: string) => string; light: (n: number) => string }> = {
  ko: {
    overload: (term, n) => `${term}은 마지막 두 학기 중 하나인데 ${n}과목이라 과해요. 과목을 다른 학기로 나누는 걸 고려하세요.`,
    filler: (term) => `${term}은 마지막 두 학기 중 하나인데 100단위 과목뿐이고 상급(300+) 학점이 아직 부족해요. 상급 과목으로 바꿔야 할 수 있어요.`,
    light: (n) => `마지막 두 학기가 각각 12학점 미만인데 상급(300+) 학점이 ${n}학점 부족해요. 학기를 늘리거나 상급 과목을 더 넣어야 해요.`,
  },
  en: {
    overload: (term, n) => `${term} is one of the last two terms and has ${n} courses; consider spreading them out.`,
    filler: (term) => `${term} is one of the last two terms but has only 100-level courses while upper-level (300+) credits are still short; swap in upper-level courses.`,
    light: (n) => `The last two terms have under 12 credits each while ${n} upper-level (300+) credits are still missing; add terms or upper-level courses.`,
  },
}

/** Non-severe last-term warnings (course pile-up, lower-level filler) written into each strategy's risks. */
export function addLastTermNotes(validated: readonly ValidatedStrategy[], lang: Lang): Strategy[] {
  return validated.map((v) => {
    const notes: Claim[] = []
    for (const i of v.issues) {
      if (i.kind === 'last_term_overload' && i.term) notes.push({ text: LAST[lang].overload(i.term, i.n ?? 0), basis: 'estimate' })
      if (i.kind === 'last_terms_light') notes.push({ text: LAST[lang].light(i.n ?? 0), basis: 'estimate' })
      if (i.kind === 'last_term_filler' && i.term) notes.push({ text: LAST[lang].filler(i.term), basis: 'estimate' })
    }
    const fresh = notes.filter((n) => !v.strategy.risks.some((r) => r.text === n.text))
    return fresh.length ? { ...v.strategy, risks: [...v.strategy.risks, ...fresh] } : v.strategy
  })
}

/**
 * The student's #1 question is often "what do I take next term". When the leave covers that very term, say so
 * (assumption + advisor question) so a misread goal does not silently remove next term's courses.
 */
export function addNextTermLeaveNote(
  c: GoalConstraints,
  nextTerm: string,
  lang: Lang,
  parts: { findings: readonly AiFinding[]; advisorQuestions: readonly string[]; strategies: readonly Strategy[] },
): { findings: AiFinding[]; advisorQuestions: string[]; strategies: Strategy[] } {
  if (!c.leaveTerms.includes(nextTerm)) return { findings: [...parts.findings], advisorQuestions: [...parts.advisorQuestions], strategies: [...parts.strategies] }
  const title = lang === 'ko' ? `다음 학기(${nextTerm})를 휴학으로 계획했어요` : `Next term (${nextTerm}) is planned as leave`
  const detail =
    lang === 'ko'
      ? `고민 글을 "${nextTerm}부터 쉬는 것"으로 읽었어요. 다음 학기를 듣고 나서 쉬려는 거라면 고민 글에 "○○학기를 마치고"라고 적어 다시 분석하세요.`
      : `Your goal was read as leave starting in ${nextTerm}. If you want to take next term first and leave after it, say "after <term>" in your goal and re-run.`
  const q = lang === 'ko' ? `휴학이 ${nextTerm}부터인가요, 아니면 ${nextTerm}을 마친 뒤인가요?` : `Does the leave start in ${nextTerm}, or after you finish ${nextTerm}?`
  const claim: Claim = { text: title, basis: 'assumption' }
  return {
    findings: parts.findings.some((f) => f.title === title) ? [...parts.findings] : [{ kind: 'risk', title, detail, basis: 'assumption', severity: 'high' }, ...parts.findings],
    advisorQuestions: parts.advisorQuestions.includes(q) ? [...parts.advisorQuestions] : [q, ...parts.advisorQuestions],
    strategies: parts.strategies.map((s) => (s.risks.some((r) => r.text === claim.text) ? s : { ...s, risks: [claim, ...s.risks] })),
  }
}

/* ---------- notes found in the blind comparison (docs/research/model-eval-2026-12-07.md) ---------- */

type Parts = { findings: readonly AiFinding[]; advisorQuestions: readonly string[]; strategies: readonly Strategy[] }

function addOnce(parts: Parts, f: AiFinding | null, q: string | null, claim?: (s: Strategy) => Claim | null): { findings: AiFinding[]; advisorQuestions: string[]; strategies: Strategy[] } {
  return {
    findings: f && !parts.findings.some((x) => x.title === f.title) ? [...parts.findings, f] : [...parts.findings],
    advisorQuestions: q && !parts.advisorQuestions.includes(q) ? [...parts.advisorQuestions, q] : [...parts.advisorQuestions],
    strategies: parts.strategies.map((s) => {
      const c = claim?.(s)
      return c && !s.pros.some((p) => p.text === c.text) ? { ...s, pros: [c, ...s.pros] } : s
    }),
  }
}

function countRegularTermsDone(attempts: readonly { term: string; status: string }[]): number {
  const seen = new Set<number>()
  for (const a of attempts) {
    if (a.status !== 'completed' && a.status !== 'in_progress' && a.status !== 'taken') continue
    const t = parseTerm(a.term)
    if (t && t.season !== 'Summer') seen.add(termIndex(t))
  }
  return seen.size
}

/** A student who asks for Fairfax terms is on the Mason Korea track: state the transition rules (official policy). */
export function addFairfaxRules(
  c: GoalConstraints,
  lang: Lang,
  parts: Parts,
  opts?: { regularTermsDone?: number } | Pick<AcademicProfile, 'attempts'>,
): ReturnType<typeof addOnce> {
  if (c.lastN?.campus !== 'Fairfax' && c.fairfaxTerms.length === 0) return addOnce(parts, null, null)
  const ko = lang === 'ko'
  const f: AiFinding = {
    kind: 'risk',
    title: ko ? 'Fairfax 2학기 규칙과 신청' : 'Fairfax: two-semester rule and application',
    detail: ko
      ? 'Mason Korea 학생은 정규학기 2개(4년 계획의 6·7학기 또는 7·8학기)를 Fairfax에서 들어야 해요. 가기 전에 그 앞 학기들(1–5 또는 1–6)의 과목을 마치고 GPA 2.0 이상이어야 하며, Fairfax Transition Application과 advisor 승인이 필요해요.'
      : 'Mason Korea students must spend two regular semesters at Fairfax (semesters 6-7 or 7-8 of the four-year plan). Before going, the courses of the earlier semesters (1-5 or 1-6) must be done with a GPA of 2.0 or higher, and the Fairfax Transition Application needs advisor approval.',
    basis: 'official',
    severity: 'medium',
    ruleId: 'fairfax-two-semester-rule',
  }
  const hasFairfaxLayoutQ = parts.advisorQuestions.some((x) => /6-7/.test(x) && /7-8/.test(x))
  const q = hasFairfaxLayoutQ
    ? null
    : ko
      ? '저는 6-7 계획과 7-8 계획 중 어느 쪽이고, Fairfax Transition Application 마감은 언제인가요?'
      : 'Am I on the 6-7 or 7-8 plan, and when is the Fairfax Transition Application due?'
  const base = addOnce(parts, f, q)

  const done = opts ? ('attempts' in opts ? countRegularTermsDone(opts.attempts) : opts.regularTermsDone) : undefined
  if (done === undefined) return base

  const earlySummaries: string[] = []
  const strategies = base.strategies.map((s) => {
    let semOrdinal = done
    const early: { term: string; semOrdinal: number }[] = []
    for (const m of [...s.semesters].sort((a, b) => compareTerms(a.term, b.term))) {
      const t = parseTerm(m.term)
      if (m.kind === 'study' && t && t.season !== 'Summer' && m.courses.length > 0) {
        semOrdinal++
        if (m.campus === 'Fairfax' && semOrdinal < 6) early.push({ term: m.term, semOrdinal })
      }
    }
    if (early.length === 0) return s
    const termsLabel = early.map((e) => (ko ? `${e.term}(${e.semOrdinal}학기째)` : `${e.term} (semester ${e.semOrdinal})`)).join(', ')
    earlySummaries.push(`${s.name || s.id}: ${termsLabel}`)
    const note = ko
      ? `${termsLabel}가 6학기보다 빨라요. Mason Korea 4년 계획은 보통 1–5학기(6–7 계획) 또는 1–6학기(7–8 계획) 이수와 GPA 2.0 이상 후 Fairfax 전환을 진행하므로 확인이 필요해요.`
      : `${termsLabel} is earlier than semester 6: Mason Korea four-year plans normally require completing semesters 1–5 (6–7 plan) or 1–6 (7–8 plan) with GPA >= 2.0 before Fairfax transition (confirm eligibility).`
    return s.risks.some((r) => r.text === note) ? s : { ...s, risks: [{ text: note, basis: 'confirm' as const }, ...s.risks] }
  })

  if (earlySummaries.length === 0) return { ...base, strategies }

  const earlyTitle = ko ? 'Fairfax 전환 학기가 6학기보다 빠름 (확인 필요)' : 'Fairfax transition earlier than semester 6 (confirm)'
  const earlyDetail = ko
    ? `${earlySummaries.join(' / ')} — Mason Korea 4년 계획은 보통 1–5학기(6–7 계획) 또는 1–6학기(7–8 계획)를 마치고 GPA 2.0 이상일 때 Fairfax로 전환하므로 조기 전환 가능 여부를 확인하세요.`
    : `${earlySummaries.join(' / ')} — Mason Korea four-year plans normally require completing semesters 1–5 (6–7 plan) or 1–6 (7–8 plan) with GPA >= 2.0 before Fairfax transition; confirm early transition eligibility.`
  const findings = base.findings.some((x) => x.title === earlyTitle)
    ? base.findings
    : [...base.findings, { kind: 'risk' as const, title: earlyTitle, detail: earlyDetail, basis: 'confirm' as const, severity: 'high' as const }]

  return { ...base, findings, strategies }
}

/** Program core courses that are neither taken nor anywhere in the audit: the audit may be incomplete or the rule changed. */
export function addCoreCrossCheck(profile: AcademicProfile, coreCodes: readonly string[], lang: Lang, parts: Parts): ReturnType<typeof addOnce> {
  const taken = new Set(profile.attempts.filter((a) => a.grade === null || !['F', 'W'].includes(a.grade)).map((a) => a.code))
  const auditText = JSON.stringify(profile.requirements)
  const missing = coreCodes.filter((code) => !taken.has(code) && !auditText.includes(code))
  if (missing.length === 0 || profile.requirements.length === 0) return addOnce(parts, null, null)
  const list = missing.slice(0, 4).join(', ')
  const ko = lang === 'ko'
  const f: AiFinding = {
    kind: 'risk',
    title: ko ? `Audit에 없는 전공 핵심 과목: ${list}` : `Major core not in your audit: ${list}`,
    detail: ko
      ? `학과 안내의 핵심 과목인데 이수 기록에도 Audit의 남은 요건에도 없어요. 다른 과목으로 대체됐거나 Audit가 잘렸을 수 있어요. 계획에는 넣지 않았으니 advisor에게 확인하세요.`
      : `These are core courses in the program guide, but they are neither in your record nor in the audit's remaining requirements. They may have been substituted, or the audit may be incomplete. The plans do not include them; confirm with the advisor.`,
    basis: 'confirm',
    severity: 'medium',
  }
  const q = ko ? `${list}가 제 Audit에 안 보이는데, 아직 들어야 하나요?` : `${list} is not in my audit. Do I still need it?`
  return addOnce(parts, f, q)
}

/** States each plan's credit total next to what is still needed, so a reader can check it adds up. */
export function addPlanTotals(needed: number, lang: Lang, parts: Parts): ReturnType<typeof addOnce> {
  return addOnce(parts, null, null, (s) => {
    const total = s.semesters.reduce((n, m) => n + m.courses.reduce((k, x) => k + x.credits, 0), 0)
    if (needed <= 0 || total <= 0) return null
    const ok = total >= needed
    return {
      text: lang === 'ko' ? `합계 ${total}학점${ok ? ` (남은 ${needed}학점 충족)` : ` (남은 ${needed}학점보다 ${needed - total}학점 부족)`}` : `Adds up to ${total} credits${ok ? ` (covers the ${needed} still needed)` : ` (${needed - total} short of the ${needed} still needed)`}`,
      basis: 'estimate',
    }
  })
}
