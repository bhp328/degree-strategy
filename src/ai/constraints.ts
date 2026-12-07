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
  /** The student said they will not go to Fairfax (no default last-two-terms placement). */
  noFairfax?: boolean
  fairfaxTerms: string[]
  /** The last N regular study terms (up to graduation) must be on this campus. */
  lastN?: { n: number; campus: RuleCampus }
  /** Credits per regular term the student prefers (only when stated). */
  perTermCredits?: number
  /**
   * Military service leave. `terms` is the number of consecutive regular terms without classes.
   * `assumed` = the student gave no duration, so code assumed the typical length (labelled as an assumption).
   * `start` = the first leave term when the goal states it.
   */
  military?: MilitaryLeave
  /** Courses the student already registered for the next term ("SUBJ 123"): code pins them into that term. */
  registered?: string[]
  /** Next-term courses the student is waitlisted for: not pinned, never suggested again, and given ordered backups. */
  waitlisted?: string[]
}

export interface MilitaryLeave {
  terms: number
  assumed: boolean
  start?: string
}

/** Typical Korean army service (about 18 months) = three consecutive 6-month semesters. */
export const DEFAULT_MILITARY_TERMS = 3

export const emptyConstraints = (): GoalConstraints => ({ leaveTerms: [], fairfaxTerms: [] })

const NUM_WORDS: Record<string, number> = { 한: 1, 하나: 1, 일: 1, one: 1, a: 1, 두: 2, 둘: 2, 이: 2, two: 2, 세: 3, 셋: 3, 삼: 3, three: 3, 네: 4, 넷: 4, 사: 4, four: 4 }
const toNum = (w: string): number | null => {
  const k = w.toLowerCase()
  if (/^\d+$/.test(k)) return Number(k)
  return NUM_WORDS[k] ?? null
}

const FAIRFAX = /fairfax|페어팩스|페어펙스|훼어팩스/i
const SONGDO = /songdo|송도|korea campus|한국\s*캠퍼스/i
/** Internship words that are a goal, not a term away ("취업·인턴 준비", "Fairfax에서 인턴(CPT)", "prepare for internships"). */
const NOT_LEAVE = /취업\s*[·・,/]?\s*인턴|인턴\s*(?:\(?\s*CPT|준비|지원|자리|경험을?\s*쌓)|인턴(?:십)?을?\s*(?:꼭\s*)?하고\s*싶|CPT|prepare for (?:jobs and )?internships|internship (?:prep|search|applications?)|\bCPT\b/gi
const LEAVE_WORDS = /휴학|쉬|쉴|쉬고|인턴|군\s*(?:대|복무|휴학)|입대|군휴학|leave of absence|\bleave\b|intern|military|\bbreak\b|gap (?:term|semester)|take (?:a )?(?:term|semester) off|time off/i
const RETURN_WORDS = /복학|return|resume|re-?enrol/i
export const MILITARY_WORDS = /입대|군대|군\s*복무|군복무|군\s*휴학|군휴학|병역|입영|military|conscription|army\b/i
/** Words right after a term that mean "once it is over": "1학기를 마치고", "1학기 후에", "Spring 2027 이후". */
const AFTER_TERM = /^\s*(?:을|를|이|가|은|는|도|까지)?\s*(?:후에?|이후|뒤에?|끝나고|끝내고|끝난\s*(?:후|뒤)|마치고|마친\s*(?:후|뒤)|마무리하고|이수하고|종료\s*후|지나고|다음|after|following)/i
/** English "after (finishing) Spring 2027" puts the word before the term. */
const AFTER_BEFORE = /\b(?:after|following|once|when)\s+(?:finishing\s+|completing\s+|the\s+end\s+of\s+)?$/i

const SEASON_KO: Record<string, 'Spring' | 'Summer' | 'Fall'> = { 봄: 'Spring', 여름: 'Summer', 가을: 'Fall' }

interface Found {
  term: string
  start: number
  end: number
  /** The goal says "after this term" ("내년 1학기를 마치고", "after Spring 2027"): what it describes starts the term AFTER it. */
  after: boolean
}

export interface TermHints {
  /** Calendar base for "내년/올해". */
  baseYear?: number
  /** Term meant by "다음 학기" / "next semester". */
  nextTerm?: string
  /** Term meant by "이번 학기" / "this semester". */
  currentTerm?: string
}

/** Every term mentioned in a sentence ("Fall 2027", "2027년 가을", "가을 학기 2027", "2027 2학기", "내년 1학기" with `baseYear`). */
function termsIn(s: string, hints: TermHints = {}): Found[] {
  const baseYear = hints.baseYear
  const out: Found[] = []
  const add = (term: string | null, m: RegExpExecArray): void => {
    if (term) out.push({ term, start: m.index, end: m.index + m[0].length, after: false })
  }
  for (const m of s.matchAll(/\b(spring|summer|fall|autumn)\b\W{0,2}(?:'|’)?(\d{4}|\d{2})\b/gi)) add(normalizeTerm(`${m[1]} ${m[2]}`) || null, m as RegExpExecArray)
  for (const m of s.matchAll(/\b(\d{4})\s+(spring|summer|fall|autumn)\b/gi)) add(normalizeTerm(`${m[2]} ${m[1]}`) || null, m as RegExpExecArray)
  for (const m of s.matchAll(/(\d{4})\s*년?\s*(봄|여름|가을)/g)) add(`${SEASON_KO[m[2] ?? ''] ?? 'Fall'} ${m[1]}`, m as RegExpExecArray)
  for (const m of s.matchAll(/(봄|여름|가을)\s*(?:학기)?\s*(\d{4})/g)) add(`${SEASON_KO[m[1] ?? ''] ?? 'Fall'} ${m[2]}`, m as RegExpExecArray)
  for (const m of s.matchAll(/(\d{4})\s*년?\s*([12])\s*학기/g)) add(`${m[2] === '1' ? 'Spring' : 'Fall'} ${m[1]}`, m as RegExpExecArray)
  if (baseYear) {
    // relative years: "내년 1학기", "올해 가을", "next spring"
    for (const m of s.matchAll(/(내후년|내년|올해|금년|이번\s*해)\s*(?:에|의)?\s*(?:([12])\s*학기|(봄|여름|가을))/g)) {
      const year = baseYear + (m[1] === '내후년' ? 2 : m[1] === '내년' ? 1 : 0)
      add(m[2] ? `${m[2] === '1' ? 'Spring' : 'Fall'} ${year}` : `${SEASON_KO[m[3] ?? ''] ?? 'Fall'} ${year}`, m as RegExpExecArray)
    }
    for (const m of s.matchAll(/\b(next|this)\s+year(?:'s)?\s+(spring|summer|fall|autumn)\b/gi)) add(normalizeTerm(`${m[2]} ${baseYear + (m[1]?.toLowerCase() === 'next' ? 1 : 0)}`) || null, m as RegExpExecArray)
  }
  if (hints.nextTerm) for (const m of s.matchAll(/다음\s*학기|\bnext\s+(?:term|semester)\b/gi)) add(hints.nextTerm, m as RegExpExecArray)
  if (hints.currentTerm) for (const m of s.matchAll(/이번\s*학기|\b(?:this|current)\s+(?:term|semester)\b/gi)) add(hints.currentTerm, m as RegExpExecArray)
  return out
    .sort((a, b) => a.start - b.start)
    .filter((f, i, all) => i === 0 || f.start >= (all[i - 1]?.end ?? 0))
    .map((f) => ({ ...f, after: AFTER_TERM.test(s.slice(f.end)) || AFTER_BEFORE.test(s.slice(0, f.start)) }))
}

/** First regular term strictly after `term` (summers are skipped). */
function termAfter(term: string): string {
  const t = parseTerm(term)
  return t ? (regularTermsFrom(formatTerm(nextTerm(t)), 1)[0] ?? term) : term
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

/** Regular terms starting at `start`, `n` of them, skipping summers. */
export function regularTermsFrom(start: string, n: number): string[] {
  const t0 = parseTerm(start)
  if (!t0) return []
  const out: string[] = []
  let cur: Term = t0.season === 'Summer' ? nextTerm(t0) : t0
  for (let i = 0; i < 40 && out.length < n; i++) {
    if (cur.season !== 'Summer') out.push(formatTerm(cur))
    cur = nextTerm(cur)
  }
  return out
}

/** Stated service length in semesters ("18개월", "1년 반", "세 학기 동안", "for 21 months"), or null when none is stated. */
export function militaryTermsFrom(sent: string): number | null {
  const clampN = (n: number): number => Math.max(1, Math.min(6, n))
  const months = (n: number): number => clampN(Math.ceil(n / 6 - 1e-9))
  const mo = /(\d{1,2})\s*개월(?!\s*(?:후|뒤|이후|전))/.exec(sent)
  if (mo) return months(Number(mo[1]))
  const half = /(?<![\d.])(\d)\s*년\s*반/.exec(sent)
  if (half) return months((Number(half[1]) + 0.5) * 12)
  const yr = /(?<![\d.])(\d(?:\.\d)?)\s*년\s*(?=간|동안|정도|쯤|가량|짜리|복무|휴학)/.exec(sent)
  if (yr) return months(Number(yr[1]) * 12)
  const sem = /(한|두|세|네|\d)\s*학기\s*(?:간|동안|정도|쯤|가량)/.exec(sent)
  if (sem) {
    const n = toNum(sem[1] ?? '')
    if (n) return clampN(n)
  }
  const en = /(?:for|about|around|~|of)?\s*(\d+(?:\.\d)?)[ -]?(months?|years?|semesters?|terms?)\b(?!\s*(?:later|from now|after|before))/i.exec(sent)
  if (en) {
    const v = Number(en[1])
    const u = (en[2] ?? '').toLowerCase()
    return u.startsWith('month') ? months(v) : u.startsWith('year') ? months(v * 12) : clampN(Math.ceil(v))
  }
  return null
}

/** "Fairfax 갈 계획 없음", "Fairfax는 안 가요", "no plan to go to Fairfax": a campus mention that is a no. */
const NO_FAIRFAX = /(?:fairfax|페어팩스|페어펙스|훼어팩스)\S*\s*(?:\S+\s*){0,2}?(?:안\s*가|않|없|못\s*가|안\s*감)|(?:no plan|not going|won't go|will not go|never)\b[^,]{0,20}fairfax/i

/**
 * Terms tied to a keyword (Fairfax, 휴학, 군복무) at index `at`: the comma clause that holds it, plus neighbouring
 * clauses that hold only terms ("Fall 2029, Spring 2030에 Fairfax"). The quick answers are joined with commas
 * ("Spring 2027부터 2학기 휴학, Fall 2029에 Fairfax"), so a term in another clause belongs to another answer.
 */
function clauseTerms<T extends { start: number; end: number }>(sent: string, found: readonly T[], at: number): T[] {
  const cuts = [-1, ...[...sent.matchAll(/[,，]/g)].map((m) => m.index ?? 0), sent.length]
  const k = cuts.findIndex((x, i) => i > 0 && at < x) - 1
  if (k < 0) return [...found]
  const termOnly = (i: number): boolean => {
    const a = cuts[i] as number
    const b = cuts[i + 1] as number
    const inClause = found.filter((f) => f.start > a && f.end <= b)
    let rest = sent.slice(a + 1, b)
    for (const f of [...inClause].reverse()) rest = rest.slice(0, f.start - a - 1) + rest.slice(f.end - a - 1)
    return inClause.length > 0 && rest.replace(/와|과|및|and|&|\s/gi, '') === ''
  }
  let lo = k
  while (lo > 0 && termOnly(lo - 1)) lo--
  let hi = k
  while (hi + 2 < cuts.length && termOnly(hi + 1)) hi++
  const from = cuts[lo] as number
  const to = cuts[hi + 1] as number
  const near = found.filter((f) => f.start > from && f.end <= to)
  // the keyword's clause names no term ("Going to the army, after Spring 2027 ends"): the terms elsewhere are its own
  return near.length > 0 ? near : [...found]
}

const sentences = (goal: string): string[] => goal.split(/[.!?。\n;]+/).map((s) => s.trim()).filter(Boolean)

/** Minimal, conservative parse of the goal text. Unknown phrasing yields no constraint, never a guess. */
export function parseGoalConstraints(goal: string, opts: { asOf?: string; nextTerm?: string; currentTerm?: string; /** Service length the student entered in the form (semesters); the goal text wins when it states one. */ militaryTerms?: number } = {}): GoalConstraints {
  const c = emptyConstraints()
  const baseYear = opts.asOf && /^\d{4}/.test(opts.asOf) ? Number(opts.asOf.slice(0, 4)) : undefined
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
    const all = termsIn(sent, { baseYear, nextTerm: opts.nextTerm, currentTerm: opts.currentTerm })
    const isMilitary = MILITARY_WORDS.test(sent) && !c.military
    const leaveText = sent.replace(NOT_LEAVE, (m) => ' '.repeat(m.length))
    const isLeave = !isMilitary && LEAVE_WORDS.test(leaveText)
    const found = isMilitary ? clauseTerms(sent, all, MILITARY_WORDS.exec(sent)?.index ?? 0) : isLeave ? clauseTerms(sent, all, LEAVE_WORDS.exec(leaveText)?.index ?? 0) : all
    if (isMilitary) {
      const stated = militaryTermsFrom(sent) ?? (opts.militaryTerms && opts.militaryTerms >= 1 && opts.militaryTerms <= 6 ? Math.round(opts.militaryTerms) : null)
      const range = found.length >= 2 && /부터|까지|from|through|until|~|–/i.test(sent.slice(found[0]!.end, found[1]!.start))
      if (range) {
        const terms = regularRange(found[0]!.term, found[1]!.term)
        for (const t of terms) if (!c.leaveTerms.includes(t)) c.leaveTerms.push(t)
        c.military = { terms: terms.length, assumed: false, start: terms[0] }
      } else {
        const n = stated ?? DEFAULT_MILITARY_TERMS
        // the term the goal ties the service to: one marked "after", else the one nearest to the military word
        const at = MILITARY_WORDS.exec(sent)?.index ?? 0
        const first = found.find((f) => f.after) ?? [...found].sort((x, y) => Math.abs(x.start - at) - Math.abs(y.start - at))[0]
        const named = first ? parseTerm(first.term) : null
        const start = first && named ? (first.after ? termAfter(first.term) : regularTermsFrom(first.term, 1)[0]) : undefined
        c.military = { terms: n, assumed: stated === null, ...(start ? { start } : {}) }
        if (start) for (const t of regularTermsFrom(start, n)) if (!c.leaveTerms.includes(t)) c.leaveTerms.push(t)
      }
    } else if (isLeave && found.length > 0) {
      const returnAt = RETURN_WORDS.exec(sent)?.index ?? Infinity
      const kept = found.filter((f) => !RETURN_WORDS.test(sent.slice(f.end, f.end + 8)) && f.start < returnAt)
      const terms = kept.length === 2 && /부터|까지|from|through|until|\bto\b|~|–|-/i.test(sent.slice(kept[0]!.end, kept[1]!.start)) ? regularRange(kept[0]!.term, kept[1]!.term) : kept.map((f) => (f.after ? termAfter(f.term) : f.term))
      for (const t of terms) if (!c.leaveTerms.includes(t)) c.leaveTerms.push(t)
    }
    if (!usedLast && FAIRFAX.test(sent) && !SONGDO.test(sent) && all.length > 0 && !NO_FAIRFAX.test(sent) && (!(isMilitary || isLeave) || clauseTerms(sent, all, FAIRFAX.exec(sent)?.index ?? 0).every((f) => !found.includes(f)))) {
      for (const f of clauseTerms(sent, all, FAIRFAX.exec(sent)?.index ?? 0)) if (!c.fairfaxTerms.includes(f.term)) c.fairfaxTerms.push(f.term)
    }
    const per = /(?:학기당|한 학기에|per (?:term|semester)|a (?:term|semester)|each (?:term|semester)|per regular term)\D{0,12}?(\d{1,2})\s*(?:학점|credits?|cr)/i.exec(sent) ?? /(\d{1,2})\s*(?:학점|credits?)\s*(?:씩|per|a|each|\/)/i.exec(sent)
    const perN = per ? Number(per[1]) : 0
    if (perN >= 6 && perN <= 18) c.perTermCredits = perN
    // "Spring 2027 등록: MATH 203, STAT 250 ... COS 301은 대기" -> registered codes (waitlisted ones are left out)
    if (/등록|신청\s*(?:했|완료|함)|registered|enrolled in/i.test(sent)) {
      for (const m of sent.matchAll(/\b([A-Z]{2,4})\s?(\d{3})\b/g)) {
        const code = `${m[1]} ${m[2]}`
        const after = sent.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 10)
        const before = sent.slice(Math.max(0, (m.index ?? 0) - 8), m.index ?? 0)
        if (/대기|wait/i.test(after) || /대기\s*:?\s*$|waitlist(?:ed)?\s*:?\s*$/i.test(before)) {
          c.waitlisted = [...new Set([...(c.waitlisted ?? []), code])]
          continue
        }
        c.registered = [...new Set([...(c.registered ?? []), code])]
      }
    } else if (/대기|waitlist/i.test(sent)) {
      // "COS 301은 대기" / "COS 301 is waitlisted" in a sentence of its own
      for (const m of sent.matchAll(/\b([A-Z]{2,4})\s?(\d{3})\b/g)) {
        const after = sent.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 14)
        if (/대기|wait/i.test(after)) c.waitlisted = [...new Set([...(c.waitlisted ?? []), `${m[1]} ${m[2]}`])]
      }
    }
  }
  c.leaveTerms.sort(compareTerms)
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
  const lastN = fromGoal.noFairfax ? undefined : (fromGoal.lastN ?? m.lastN)
  const perTermCredits = fromGoal.perTermCredits ?? m.perTermCredits
  // the goal pinned the leave start ("after Spring 2027"): a model echo that starts earlier is a misreading
  const pinned = fromGoal.military?.start
  const echoed = pinned ? (m.leaveTerms ?? []).filter((t) => compareTerms(t, pinned) >= 0) : m.leaveTerms
  let leaveTerms = uniq(fromGoal.leaveTerms, echoed).sort(compareTerms)
  let military = fromGoal.military ?? m.military
  // the goal named military service but no start term: the first leave term the model understood is the start
  if (military && !military.start && leaveTerms[0]) {
    military = { ...military, start: leaveTerms[0] }
    leaveTerms = uniq(leaveTerms, regularTermsFrom(leaveTerms[0], military.terms)).sort(compareTerms)
  }
  return {
    leaveTerms,
    fairfaxTerms: fromGoal.noFairfax ? [...fromGoal.fairfaxTerms] : uniq(fromGoal.fairfaxTerms, m.fairfaxTerms).sort(compareTerms),
    ...(lastN ? { lastN } : {}),
    ...(perTermCredits ? { perTermCredits } : {}),
    ...(military ? { military } : {}),
    ...(fromGoal.noFairfax ? { noFairfax: true } : {}),
    ...(fromGoal.registered?.length ? { registered: fromGoal.registered } : {}),
    ...(fromGoal.waitlisted?.length ? { waitlisted: fromGoal.waitlisted } : {}),
  }
}

export const hasConstraints = (c: GoalConstraints): boolean => c.leaveTerms.length > 0 || c.fairfaxTerms.length > 0 || c.lastN !== undefined

/** Plain-language summary, used inside repair prompts. */
export function describeConstraints(c: GoalConstraints): string {
  const parts: string[] = []
  if (c.leaveTerms.length) parts.push(`leave (no classes, kind "leave", campus "None"): ${c.leaveTerms.join(', ')}${c.military?.assumed ? ' (military service length assumed)' : ''}`)
  if (c.fairfaxTerms.length) parts.push(`Fairfax terms: ${c.fairfaxTerms.join(', ')}`)
  if (c.lastN) parts.push(`last ${c.lastN.n} regular study term(s) before graduation on ${c.lastN.campus}`)
  if (c.perTermCredits) parts.push(`about ${c.perTermCredits} credits per regular term`)
  return parts.join('; ')
}
