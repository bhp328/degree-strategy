import { compareTerms, formatTerm, nextTerm, normalizeTerm, parseTerm, type Term } from '../lib/terms.ts'

/**
 * Student constraints that code can check without trusting the model.
 * They come from two places: a minimal parse of the goal text (ko/en) and the explicit
 * `constraints` object the model echoes back. Both are merged; either one is enough to enforce a rule.
 */
export type RuleCampus = 'Fairfax' | 'Songdo'

export interface GoalConstraints {
  /** Terms the student will not attend classes (leave, military, internship). "Season YYYY". */
  leaveTerms: string[]
  /** Terms that must be on the Fairfax campus. */
  fairfaxTerms: string[]
  /** The last N regular study terms (up to graduation) must be on this campus. */
  lastN?: { n: number; campus: RuleCampus }
  /** Credits per regular term the student prefers (only when stated). */
  perTermCredits?: number
}

export const emptyConstraints = (): GoalConstraints => ({ leaveTerms: [], fairfaxTerms: [] })

const NUM_WORDS: Record<string, number> = { 한: 1, 하나: 1, 일: 1, one: 1, a: 1, 두: 2, 둘: 2, 이: 2, two: 2, 세: 3, 셋: 3, 삼: 3, three: 3, 네: 4, 넷: 4, 사: 4, four: 4 }
const toNum = (w: string): number | null => {
  const k = w.toLowerCase()
  if (/^\d+$/.test(k)) return Number(k)
  return NUM_WORDS[k] ?? null
}

const FAIRFAX = /fairfax|페어팩스|페어펙스|훼어팩스/i
const SONGDO = /songdo|송도|korea campus|한국\s*캠퍼스/i
const LEAVE_WORDS = /휴학|쉬|쉴|쉬고|인턴|군\s*(?:대|복무|휴학)|입대|군휴학|leave of absence|\bleave\b|intern|military|\bbreak\b|gap (?:term|semester)|take (?:a )?(?:term|semester) off|time off/i
const RETURN_WORDS = /복학|return|resume|re-?enrol/i

const SEASON_KO: Record<string, 'Spring' | 'Summer' | 'Fall'> = { 봄: 'Spring', 여름: 'Summer', 가을: 'Fall' }

interface Found {
  term: string
  start: number
  end: number
}

/** Every term mentioned in a sentence ("Fall 2027", "2027년 가을", "가을 학기 2027", "2027 2학기"). */
function termsIn(s: string): Found[] {
  const out: Found[] = []
  const add = (term: string | null, m: RegExpExecArray): void => {
    if (term) out.push({ term, start: m.index, end: m.index + m[0].length })
  }
  for (const m of s.matchAll(/\b(spring|summer|fall|autumn)\b\W{0,2}(?:'|’)?(\d{4}|\d{2})\b/gi)) add(normalizeTerm(`${m[1]} ${m[2]}`) || null, m as RegExpExecArray)
  for (const m of s.matchAll(/\b(\d{4})\s+(spring|summer|fall|autumn)\b/gi)) add(normalizeTerm(`${m[2]} ${m[1]}`) || null, m as RegExpExecArray)
  for (const m of s.matchAll(/(\d{4})\s*년?\s*(봄|여름|가을)/g)) add(`${SEASON_KO[m[2] ?? ''] ?? 'Fall'} ${m[1]}`, m as RegExpExecArray)
  for (const m of s.matchAll(/(봄|여름|가을)\s*(?:학기)?\s*(\d{4})/g)) add(`${SEASON_KO[m[1] ?? ''] ?? 'Fall'} ${m[2]}`, m as RegExpExecArray)
  for (const m of s.matchAll(/(\d{4})\s*년?\s*([12])\s*학기/g)) add(`${m[2] === '1' ? 'Spring' : 'Fall'} ${m[1]}`, m as RegExpExecArray)
  return out.sort((a, b) => a.start - b.start).filter((f, i, all) => i === 0 || f.start >= (all[i - 1]?.end ?? 0))
}

/** Regular terms from a to b inclusive. */
function regularRange(a: string, b: string): string[] {
  const ta = parseTerm(a)
  const tb = parseTerm(b)
  if (!ta || !tb || compareTerms(ta, tb) > 0) return [a, b]
  const out: string[] = []
  let cur: Term = ta
  for (let i = 0; i < 12 && compareTerms(cur, tb) <= 0; i++) {
    if (cur.season !== 'Summer') out.push(formatTerm(cur))
    cur = nextTerm(cur)
  }
  return out
}

const sentences = (goal: string): string[] => goal.split(/[.!?。\n;]+/).map((s) => s.trim()).filter(Boolean)

/** Minimal, conservative parse of the goal text. Unknown phrasing yields no constraint, never a guess. */
export function parseGoalConstraints(goal: string): GoalConstraints {
  const c = emptyConstraints()
  for (const sent of sentences(goal)) {
    // "last two semesters at Fairfax" / "마지막 두 학기는 Fairfax"
    const lastRe = /(?:마지막|막학기|last|final)\s*(\d+|한|두|세|네|one|two|three|four|a)?\s*(?:개\s*)?(?:학기|semesters?|terms?)/i.exec(sent)
    const hasCampusWord = FAIRFAX.test(sent) || SONGDO.test(sent)
    let usedLast = false
    if (lastRe && hasCampusWord) {
      const n = lastRe[1] ? toNum(lastRe[1]) : 1
      const after = sent.slice(lastRe.index + lastRe[0].length)
      const before = sent.slice(0, lastRe.index)
      const pick = (txt: string): RuleCampus | null => {
        const f = FAIRFAX.exec(txt)
        const s = SONGDO.exec(txt)
        if (f && s) return f.index < s.index ? 'Fairfax' : 'Songdo'
        return f ? 'Fairfax' : s ? 'Songdo' : null
      }
      const campus = pick(after) ?? pick(before)
      if (n && n >= 1 && n <= 6 && campus) {
        c.lastN = { n, campus }
        usedLast = true
      }
    }
    const found = termsIn(sent)
    if (LEAVE_WORDS.test(sent) && found.length > 0) {
      const returnAt = RETURN_WORDS.exec(sent)?.index ?? Infinity
      const kept = found.filter((f) => !RETURN_WORDS.test(sent.slice(f.end, f.end + 8)) && f.start < returnAt)
      const terms = kept.length === 2 && /부터|까지|from|through|until|\bto\b|~|–|-/i.test(sent.slice(kept[0]!.end, kept[1]!.start)) ? regularRange(kept[0]!.term, kept[1]!.term) : kept.map((f) => f.term)
      for (const t of terms) if (!c.leaveTerms.includes(t)) c.leaveTerms.push(t)
    } else if (!usedLast && FAIRFAX.test(sent) && !SONGDO.test(sent) && found.length > 0) {
      for (const f of found) if (!c.fairfaxTerms.includes(f.term)) c.fairfaxTerms.push(f.term)
    }
    const per = /(?:학기당|한 학기에|per (?:term|semester)|a (?:term|semester)|each (?:term|semester)|per regular term)\D{0,12}?(\d{1,2})\s*(?:학점|credits?|cr)/i.exec(sent) ?? /(\d{1,2})\s*(?:학점|credits?)\s*(?:씩|per|a|each|\/)/i.exec(sent)
    const perN = per ? Number(per[1]) : 0
    if (perN >= 6 && perN <= 18) c.perTermCredits = perN
  }
  return c
}

/** Model-echoed constraints are untrusted: keep only well-formed items. */
export function cleanModelConstraints(raw: unknown): Partial<GoalConstraints> {
  if (!raw || typeof raw !== 'object') return {}
  const o = raw as Record<string, unknown>
  const terms = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => (typeof x === 'string' ? normalizeTerm(x) : '')).filter(Boolean).slice(0, 8) : [])
  const out: Partial<GoalConstraints> = { leaveTerms: terms(o['leaveTerms']), fairfaxTerms: terms(o['fairfaxTerms']) }
  const l = o['lastNTermsCampus']
  if (l && typeof l === 'object') {
    const n = Number((l as Record<string, unknown>)['n'])
    const campus = String((l as Record<string, unknown>)['campus'] ?? '')
    const camp: RuleCampus | null = /fairfax/i.test(campus) ? 'Fairfax' : /songdo/i.test(campus) ? 'Songdo' : null
    if (Number.isInteger(n) && n >= 1 && n <= 6 && camp) out.lastN = { n, campus: camp }
  }
  return out
}

/** Union of the goal parse and the model's echo. The goal parse wins for `lastN`. */
export function mergeConstraints(fromGoal: GoalConstraints, fromModel?: Partial<GoalConstraints> | null): GoalConstraints {
  const m = fromModel ?? {}
  const uniq = (a: string[], b: string[] | undefined) => [...new Set([...a, ...(b ?? [])])]
  const lastN = fromGoal.lastN ?? m.lastN
  const perTermCredits = fromGoal.perTermCredits ?? m.perTermCredits
  return {
    leaveTerms: uniq(fromGoal.leaveTerms, m.leaveTerms).sort(compareTerms),
    fairfaxTerms: uniq(fromGoal.fairfaxTerms, m.fairfaxTerms).sort(compareTerms),
    ...(lastN ? { lastN } : {}),
    ...(perTermCredits ? { perTermCredits } : {}),
  }
}

export const hasConstraints = (c: GoalConstraints): boolean => c.leaveTerms.length > 0 || c.fairfaxTerms.length > 0 || c.lastN !== undefined

/** Plain-language summary, used inside repair prompts. */
export function describeConstraints(c: GoalConstraints): string {
  const parts: string[] = []
  if (c.leaveTerms.length) parts.push(`leave (no classes, kind "leave", campus "None"): ${c.leaveTerms.join(', ')}`)
  if (c.fairfaxTerms.length) parts.push(`Fairfax terms: ${c.fairfaxTerms.join(', ')}`)
  if (c.lastN) parts.push(`last ${c.lastN.n} regular study term(s) before graduation on ${c.lastN.campus}`)
  if (c.perTermCredits) parts.push(`about ${c.perTermCredits} credits per regular term`)
  return parts.join('; ')
}
