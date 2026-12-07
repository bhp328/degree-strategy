import { computeStanding } from './engine.ts'
import type { AcademicProfile, PiiBag, RequirementBlock, StillNeededOption } from './types.ts'

/* ---------- prompt-injection hygiene ---------- */

const INJECTION_PATTERNS: readonly RegExp[] = [
  /ignore\s+(?:all\s+|any\s+|the\s+)?(?:previous|prior|above|earlier)\s+(?:instructions?|prompts?|rules?)/i,
  /disregard\s+(?:all\s+|any\s+|the\s+)?(?:previous|prior|above|earlier)/i,
  /\bsystem\s+prompt\b/i,
  /\byou\s+are\s+now\b/i,
  /\b(?:new|updated)\s+instructions?\s*:/i,
  /\bdeveloper\s+message\b/i,
  /\b(?:reveal|print|output)\s+(?:your|the)\s+(?:instructions|prompt|api\s*key|secret)/i,
  /<\s*\/?\s*(?:system|assistant|instructions?)\s*>/i,
]

/** True when text reads like an instruction aimed at an AI model rather than document content. */
export function looksLikeInjection(s: string): boolean {
  return INJECTION_PATTERNS.some((re) => re.test(s))
}

// eslint-disable-next-line no-control-regex
const CONTROL_RE = /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF]/g

/**
 * Makes a free-text field safe to put in a model prompt as DATA: strips control/bidi
 * characters, collapses whitespace, truncates, and blanks out instruction-like text.
 */
export function sanitizeField(s: string | undefined | null, maxLen = 120): string {
  if (!s) return ''
  let t = s.replace(CONTROL_RE, ' ').replace(/\s+/g, ' ').trim()
  if (looksLikeInjection(t)) return '[removed]'
  t = t.replace(/https?:\/\/\S+/gi, '[url]')
  if (t.length > maxLen) t = `${t.slice(0, maxLen - 1)}…`
  return t
}

/* ---------- identity stripping ---------- */

const G_NUMBER_RE = /\bG\s?\d{8}\b/gi
/** Korean Resident Registration Number: 6 digits + optional hyphen + [1-4] + 6 digits. */
const KR_RRN_RE = /\b\d{6}-?[1-4]\d{6}\b/g
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi
const PHONE_RE = /(?<!\d)(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}(?!\d)/g
/** Korean mobile and landline numbers: 010-1234-5678, 01012345678, +82 10 1234 5678, 02-123-4567, 032 1234 5678. */
const KR_PHONE_RE = /(?<![\d+])(?:\+82[\s.-]?|0)(?:1[016789]|2|[3-6][1-5]|70)[\s.-]?\d{3,4}[\s.-]?\d{4}(?!\d)/g

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function nameVariants(name: string): string[] {
  const parts = name
    .replace(/[,]/g, ' ')
    .split(/\s+/)
    .filter((p) => p.length > 0)
  const variants = new Set<string>()
  if (parts.length > 1) {
    variants.add(parts.join(' '))
    variants.add([...parts].reverse().join(' '))
    variants.add(`${parts[parts.length - 1]}, ${parts.slice(0, -1).join(' ')}`)
  }
  for (const p of parts) if (p.length >= 3) variants.add(p)
  return [...variants].sort((a, b) => b.length - a.length)
}

/** Removes name, G-number, Korean RRN, emails, phones and advisor names from any string. */
export function scrubText(text: string, pii?: Partial<PiiBag>): string {
  let out = text
    .replace(G_NUMBER_RE, '[id]')
    .replace(KR_RRN_RE, '[id]')
    .replace(EMAIL_RE, '[email]')
    .replace(PHONE_RE, '[phone]')
    .replace(KR_PHONE_RE, '[phone]')
  const names = [...(pii?.names ?? []), ...(pii?.advisors ?? [])]
  for (const n of names) {
    for (const v of nameVariants(n)) {
      out = out.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(v)}(?![\\p{L}\\p{N}])`, 'giu'), '[name]')
    }
  }
  for (const g of pii?.gNumbers ?? []) out = out.split(g).join('[id]')
  for (const e of pii?.emails ?? []) out = out.split(e).join('[email]')
  return out
}

/** sanitize + scrub: use for every free-text string that may leave the device. */
export function cleanForAi(s: string | undefined | null, pii: Partial<PiiBag> | undefined, maxLen = 120): string {
  return sanitizeField(scrubText(s ?? '', pii), maxLen)
}

/* ---------- minimised AI context ---------- */

const CODE_RE = /^[A-Z]{2,5} [A-Z]?\d{3}[A-Z]?$/
const MAX_BLOCKS = 160

export interface AiCourse {
  code: string
  title: string
  credits: number
  grade: string | null
  term: string
}

export interface AiNeed {
  mode: 'atLeast' | 'atMost'
  quantity: number
  unit: 'courses' | 'credits'
  codes: string[]
  patterns: string[]
  attributes: string[]
}

export interface AiRequirement {
  title: string
  kind: RequirementBlock['kind']
  status: RequirementBlock['status']
  creditsRequired?: number
  creditsApplied?: number
  applied: { code: string; grade: string | null; state: string; term: string; credits: number }[]
  needs: AiNeed[]
  children: AiRequirement[]
}

export interface AiContext {
  version: 1
  student: {
    programs: string[]
    majors: string[]
    minors: string[]
    catalogYear?: string
    campus?: string
    classStanding?: string
  }
  standing: {
    gpa: number | null
    gpaHours: number
    earnedCredits: number
    upperLevelCredits: number
    inProgressCredits: number
    transferCredits: number
    testCredits: number
    lastCompletedTerm: string | null
  }
  completed: AiCourse[]
  inProgress: AiCourse[]
  transferAndTest: AiCourse[]
  requirements: AiRequirement[]
  exceptions: string[]
  dataQualityNotes: string[]
}

export function buildAiContext(profile: AcademicProfile): AiContext {
  const pii = profile.pii
  const s = computeStanding(profile.attempts)
  const course = (a: AcademicProfile['attempts'][number]): AiCourse | null =>
    CODE_RE.test(a.code)
      ? {
          code: a.code,
          title: cleanForAi(a.title, pii, 60),
          credits: a.credits,
          grade: a.grade,
          term: a.term,
        }
      : null
  const compact = <T>(xs: (T | null)[]): T[] => xs.filter((x): x is T => x !== null)

  let budget = MAX_BLOCKS
  const mapNeed = (o: StillNeededOption): AiNeed => ({
    mode: o.mode,
    quantity: o.quantity,
    unit: o.unit,
    codes: o.codes.filter((c) => CODE_RE.test(c)).slice(0, 40),
    patterns: o.patterns.map((p) => cleanForAi(p, pii, 40)).slice(0, 10),
    attributes: o.attributes.map((p) => cleanForAi(p, pii, 60)).slice(0, 6),
  })
  const mapBlock = (b: RequirementBlock): AiRequirement | null => {
    if (budget <= 0) return null
    budget--
    return {
      title: cleanForAi(b.title, pii, 80),
      kind: b.kind,
      status: b.status,
      creditsRequired: b.creditsRequired,
      creditsApplied: b.creditsApplied,
      applied: b.courses
        .filter((c) => CODE_RE.test(c.code))
        .slice(0, 60)
        .map((c) => ({ code: c.code, grade: c.grade, state: c.state, term: c.term, credits: c.credits })),
      needs: b.stillNeeded.options.slice(0, 12).map(mapNeed),
      children: compact(b.children.map(mapBlock)),
    }
  }

  const notes = profile.warnings.slice(0, 10).map((w) => cleanForAi(w.message, pii, 140))

  return {
    version: 1,
    student: {
      programs: profile.student.program.map((x) => cleanForAi(x, pii, 80)),
      majors: profile.student.majors.map((x) => cleanForAi(x, pii, 80)),
      minors: profile.student.minors.map((x) => cleanForAi(x, pii, 80)),
      catalogYear: profile.student.catalogYear ? cleanForAi(profile.student.catalogYear, pii, 30) : undefined,
      campus: profile.student.campus ? cleanForAi(profile.student.campus, pii, 40) : undefined,
      classStanding: profile.student.classStanding ? cleanForAi(profile.student.classStanding, pii, 30) : undefined,
    },
    standing: {
      gpa: s.gpa,
      gpaHours: s.gpaHours,
      earnedCredits: s.earnedCredits,
      upperLevelCredits: s.upperLevelCredits,
      inProgressCredits: s.inProgressCredits,
      transferCredits: s.transferCredits,
      testCredits: s.testCredits,
      lastCompletedTerm: s.lastCompletedTerm,
    },
    completed: compact(profile.attempts.filter((a) => a.status === 'completed').map(course)),
    inProgress: compact(profile.attempts.filter((a) => a.status === 'in_progress').map(course)),
    transferAndTest: compact(profile.attempts.filter((a) => a.status === 'transfer' || a.status === 'test').map(course)),
    requirements: compact(profile.requirements.map(mapBlock)),
    exceptions: profile.exceptions.slice(0, 10).map((e) => cleanForAi(e, pii, 160)),
    dataQualityNotes: notes,
  }
}
