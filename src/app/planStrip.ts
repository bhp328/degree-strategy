import { parseTerm, termIndex, compareTerms } from '../lib/terms'

/** One term of a code-built plan preview, as the goal step draws it. */
export interface StripTerm {
  term: string
  kind: string
  campus: string
  credits?: number
}
export interface PreviewPlan {
  id: string
  name: string
  graduationTerm: string
  maxLoad: number
  strip: StripTerm[]
}

export type CellKind = 'study' | 'fx' | 'summer' | 'leave' | 'none'

/** Every term any plan uses, oldest first: the shared columns of the comparison strip. */
export function stripColumns(plans: readonly PreviewPlan[]): string[] {
  const seen = new Map<number, string>()
  for (const p of plans)
    for (const m of p.strip) {
      const t = parseTerm(m.term)
      if (t) seen.set(termIndex(t), m.term)
    }
  return [...seen].sort((a, b) => a[0] - b[0]).map(([, term]) => term)
}

export function cellKind(m: StripTerm | undefined): CellKind {
  if (!m) return 'none'
  if (m.kind === 'leave' || m.kind === 'intern') return 'leave'
  if (m.kind === 'summer') return 'summer'
  return m.campus === 'Fairfax' ? 'fx' : 'study'
}

/** "Spring 2027" -> "Sp27" for narrow column heads. */
export function shortTerm(term: string): string {
  const t = parseTerm(term)
  if (!t) return term
  return `${t.season === 'Spring' ? 'Sp' : t.season === 'Summer' ? 'Su' : 'Fa'}${String(t.year).slice(2)}`
}

/** Fall/spring terms from a to b (a summer counts as half), rounded up: "how many semesters later". */
export function regularTermsLater(a: string, b: string): number {
  const ord = (raw: string): number | null => {
    const t = parseTerm(raw)
    if (!t) return null
    return t.year * 2 + (t.season === 'Fall' ? 1 : t.season === 'Summer' ? 0.5 : 0)
  }
  const x = ord(a)
  const y = ord(b)
  if (x === null || y === null || y <= x) return 0
  return Math.ceil(y - x)
}

/** The earliest-graduating plan (first on ties). */
export function fastest<T extends { graduationTerm: string }>(plans: readonly T[]): T | undefined {
  return plans.reduce<T | undefined>((best, p) => (!best || compareTerms(p.graduationTerm, best.graduationTerm) < 0 ? p : best), undefined)
}

/** Korean particle 로/으로 for the word before it (final consonant other than ㄹ → 으로). */
function withRo(word: string): string {
  const code = word.trim().charCodeAt(word.trim().length - 1) - 0xac00
  if (code < 0 || code > 11171) return '(으)로'
  const jong = code % 28
  return jong === 0 || jong === 8 ? '로' : '으로'
}

/**
 * The cost of the slowest plan, said as a loss ("…이면 Spring 2030, 3학기 늦어져요").
 * Empty when every plan ends in the same term.
 */
export function lossLine(plans: readonly PreviewPlan[], lang: 'ko' | 'en'): string {
  const fast = fastest(plans)
  if (!fast) return ''
  const slow = plans.reduce<PreviewPlan | undefined>((w, p) => (!w || compareTerms(p.graduationTerm, w.graduationTerm) > 0 ? p : w), undefined)
  if (!slow) return ''
  const n = regularTermsLater(fast.graduationTerm, slow.graduationTerm)
  if (n === 0) return ''
  // name the plan, not its peak load: a light plan may still have a 15-credit term after leftovers are folded in
  return lang === 'ko'
    ? `${slow.name}${withRo(slow.name)} 가면 ${slow.graduationTerm}, ${n}학기 늦어져요.`
    : `With ${slow.name} you finish in ${slow.graduationTerm}, ${n} semester${n > 1 ? 's' : ''} later.`
}

/** Fall/spring terms the student already finished or is taking (summers don't count as a semester). */
export function regularTermsDone(attempts: readonly { term: string; status: string }[]): number {
  const seen = new Set<number>()
  for (const a of attempts) {
    if (a.status !== 'taken' && a.status !== 'in_progress' && a.status !== 'completed') continue
    const t = parseTerm(a.term)
    if (t && t.season !== 'Summer') seen.add(termIndex(t))
  }
  return seen.size
}

/** "몇 번째 학기" for each study term of a plan: done + regular study terms so far. Summer and away terms get none. */
export function ordinals(strip: readonly StripTerm[], done: number): (number | null)[] {
  let n = done
  return strip.map((m) => (m.kind === 'study' && (m.credits ?? 1) > 0 ? ++n : null))
}

/** Ordinal of the graduating semester (same count as the plan board): done + regular study terms with courses. */
export function gradOrdinal(semesters: readonly { term: string; kind: string; courses: readonly unknown[] }[], done: number): number {
  let n = done
  for (const m of semesters) if (m.kind === 'study' && (m.courses.length > 0 || parseTerm(m.term)?.season !== 'Summer')) n++
  return n
}

/** 8 -> "8학기째 · 4학년 2학기" / "semester 8 · year 4". */
export function ordinalLabel(n: number, lang: 'ko' | 'en'): string {
  const year = Math.ceil(n / 2)
  return lang === 'ko' ? `${n}학기째 · ${year}학년 ${n % 2 === 1 ? 1 : 2}학기` : `semester ${n} · year ${year}`
}

/** What one change did to the earliest graduation: "Fall 2030 → Spring 2031, 1학기 늦어졌어요". */
export function changeLine(before: string, after: string, lang: 'ko' | 'en'): string {
  if (!before || !after) return ''
  if (before === after) return lang === 'ko' ? `졸업 시점은 그대로예요 (${after}).` : `Graduation stays ${after}.`
  const later = compareTerms(after, before) > 0
  const n = later ? regularTermsLater(before, after) : regularTermsLater(after, before)
  if (lang === 'ko') return `${before} → ${after}, ${n}학기 ${later ? '늦어졌어요' : '빨라졌어요'}.`
  return `${before} → ${after}, ${n} semester${n > 1 ? 's' : ''} ${later ? 'later' : 'sooner'}.`
}
