import type { GoalConstraints } from './constraints.ts'
import { regularTermsFrom } from './constraints.ts'
import type { AiFinding, Claim, Strategy } from './schema.ts'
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
