import type { Strategy } from './schema.ts'
import { formatTerm, parseTerm } from '../lib/terms.ts'

/** Language checks for AI text: when the goal is Korean, names, theses, pros/cons and findings must be Korean too. */

const HANGUL = /[가-힯]/
const CODE = /\b[A-Z]{2,5}\s?\d{3}[A-Z]?\b/g
const TERM = /\b(?:spring|summer|fall|autumn)\s+\d{4}\b/gi
/** Proper names and abbreviations that are fine inside Korean text. */
const KEEP = /\b(?:fairfax|songdo|mason|korea|gmu|gpa|cds|ap|ib|cr|ok|pdf|ai|mkaa|ffx)\b/gi

/** Latin words (3+ letters) left after removing course codes, term names and known proper names. */
function latinWords(text: string): number {
  return (text.replace(CODE, ' ').replace(TERM, ' ').replace(KEEP, ' ').match(/[A-Za-z]{3,}/g) ?? []).length
}

/** True when `text` is English-looking: no Hangul and at least `minWords` real Latin words. */
export function isForeignText(text: string, minWords = 2): boolean {
  if (HANGUL.test(text)) return false
  return latinWords(text) >= minWords
}

export const wantsKorean = (goal: string, lang?: string): boolean => (lang ? lang.startsWith('ko') : HANGUL.test(goal))

/** Fields of a strategy that are shown to the student as prose. Name needs only one Latin word to count. */
export function foreignParts(s: Pick<Strategy, 'name' | 'thesis' | 'pros' | 'cons' | 'risks'>): string[] {
  const out: string[] = []
  if (isForeignText(s.name, 1)) out.push('name')
  if (s.thesis && isForeignText(s.thesis)) out.push('thesis')
  for (const k of ['pros', 'cons', 'risks'] as const) if (s[k].some((c) => isForeignText(c.text))) out.push(k)
  return out
}

/**
 * Deterministic fallback when the model answered in English to a Korean goal and a translation did not work:
 * a generic Korean label, a short summary computed from the plan, and the English claims removed (disclosed).
 */
export function koreanFallback(s: Strategy, graduationTerm: string | null): Strategy {
  const study = s.semesters.filter((m) => m.kind === 'study' && m.courses.length > 0 && parseTerm(m.term)?.season !== 'Summer')
  const leave = s.semesters.filter((m) => m.kind === 'leave').length
  const summer = s.semesters.filter((m) => parseTerm(m.term)?.season === 'Summer' && m.courses.length > 0).length
  const grad = graduationTerm ? formatTerm(parseTerm(graduationTerm) ?? { season: 'Spring', year: 2000 }) : null
  const parts = [grad ? `${grad} 졸업 목표` : '졸업 학점 미달', `정규 ${study.length}학기`]
  if (summer) parts.push(`여름학기 ${summer}개`)
  if (leave) parts.push(`휴학 ${leave}학기`)
  const strip = (list: Strategy['pros']): Strategy['pros'] => list.filter((c) => !isForeignText(c.text))
  const hidden = foreignParts(s).filter((p) => p === 'pros' || p === 'cons' || p === 'risks')
  return {
    ...s,
    name: `전략 ${s.id}`,
    thesis: isForeignText(s.thesis) || !s.thesis ? parts.join(' · ') : s.thesis,
    pros: strip(s.pros),
    cons: strip(s.cons),
    risks: [...strip(s.risks), ...(hidden.length ? [{ text: 'AI가 영어로 쓴 장단점·위험 설명은 한국어로 바꾸지 못해 숨겼어요. 학기별 계획표를 기준으로 확인해 주세요.', basis: 'confirm' as const }] : [])],
  }
}
