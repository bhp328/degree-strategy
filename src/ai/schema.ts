import { z } from 'zod'
import { cleanModelConstraints } from './constraints.ts'

/* ---------- vocabulary ---------- */

/** Where a statement comes from. Shown to the student next to every claim. */
export const BASIS = ['official', 'audit', 'assumption', 'estimate', 'confirm'] as const
export type Basis = (typeof BASIS)[number]
export const SEVERITY = ['high', 'medium', 'low'] as const
export type Severity = (typeof SEVERITY)[number]

const basis = z.enum(BASIS)

/* ---------- AI response ---------- */

export const FindingSchema = z.object({
  kind: z.enum(['risk', 'opportunity']),
  title: z.string(),
  detail: z.string(),
  basis,
  severity: z.enum(SEVERITY),
  /** Policy id from POLICIES (or the program id) that backs an "official" claim. Code downgrades "official" without it. */
  ruleId: z.string().optional(),
})
export type AiFinding = z.infer<typeof FindingSchema>

export const ClaimSchema = z.object({ text: z.string(), basis, ruleId: z.string().optional() })
export type Claim = z.infer<typeof ClaimSchema>

export const PlanCourseSchema = z.object({
  code: z.string(),
  credits: z.number(),
  why: z.string(),
  satisfies: z.array(z.string()),
  /** "code-fill": a slot code added so the plan reaches 120/45. Not a course; the student picks one. Never set by the AI. */
  /** "core-pick": a real course code chose for an open slot (official Mason Core list, or a program course whose prerequisites it checked). */
  source: z.enum(['code-fill', 'core-pick']).optional(),
  /** For "core-pick": other courses on the same official list. Never set by the AI. */
  alts: z.array(z.string()).optional(),
})
export type StrategyCourse = z.infer<typeof PlanCourseSchema>

export const SemesterSchema = z.object({
  /** "Fall 2027" */
  term: z.string(),
  /** "None" for leave/internship terms (no campus attendance). "Other" is tolerated and normalised by code. */
  campus: z.enum(['Songdo', 'Fairfax', 'Other', 'None']),
  kind: z.enum(['study', 'leave', 'summer', 'intern']),
  courses: z.array(PlanCourseSchema),
})
export type StrategySemester = z.infer<typeof SemesterSchema>

export const StrategySchema = z.object({
  id: z.string(),
  name: z.string(),
  thesis: z.string(),
  semesters: z.array(SemesterSchema),
  pros: z.array(ClaimSchema),
  cons: z.array(ClaimSchema),
  risks: z.array(ClaimSchema),
  /** What the model believes. Code overwrites it with the computed term when they differ. */
  graduationTermClaim: z.string(),
})
export type Strategy = z.infer<typeof StrategySchema>

/** Constraints the model understood from the goal. Code checks them (merged with its own parse of the goal). */
export const ConstraintsSchema = z.object({
  leaveTerms: z.array(z.string()).optional(),
  fairfaxTerms: z.array(z.string()).optional(),
  lastNTermsCampus: z.object({ n: z.number(), campus: z.enum(['Fairfax', 'Songdo']) }).optional(),
})
export type ModelConstraints = z.infer<typeof ConstraintsSchema>

export const StrategyResponseSchema = z.object({
  understanding: z.string(),
  constraints: ConstraintsSchema.optional(),
  findings: z.array(FindingSchema),
  strategies: z.array(StrategySchema),
  recommendation: z.object({ strategyId: z.string(), why: z.string() }),
  nextActions: z.array(z.string()),
  advisorQuestions: z.array(z.string()),
  ifThen: z.array(z.object({ when: z.string(), action: z.string() })).optional(),
  reasons: z.array(z.string()).optional(),
})
export type StrategyResponse = z.infer<typeof StrategyResponseSchema>

export const ChangeSchema = z.object({
  strategyId: z.string(),
  before: z.string(),
  after: z.string(),
})
export type Change = z.infer<typeof ChangeSchema>

/** Revise returns ONLY the strategies it modified (full objects) plus a change log. */
export const ReviseResponseSchema = z.object({
  understanding: z.string(),
  strategies: z.array(StrategySchema),
  changes: z.array(ChangeSchema),
  recommendation: z.object({ strategyId: z.string(), why: z.string() }),
  nextActions: z.array(z.string()),
  advisorQuestions: z.array(z.string()),
})
export type ReviseResponse = z.infer<typeof ReviseResponseSchema>

const schemaCache = new Map<string, Record<string, unknown>>()

function stripKey(node: unknown, key: string): void {
  if (Array.isArray(node)) for (const x of node) stripKey(x, key)
  else if (node && typeof node === 'object') {
    const o = node as Record<string, unknown>
    const props = o['properties']
    if (props && typeof props === 'object') delete (props as Record<string, unknown>)[key]
    if (Array.isArray(o['required'])) o['required'] = o['required'].filter((k) => k !== key)
    for (const v of Object.values(o)) stripKey(v, key)
  }
}

/** JSON Schema handed to providers (draft-07 subset, no $schema key). Cached: building it costs CPU. */
export function jsonSchemaFor(kind: 'strategy' | 'revise' | 'advise' | 'doc'): Record<string, unknown> {
  const hit = schemaCache.get(kind)
  if (hit) return hit
  const js = z.toJSONSchema(kind === 'strategy' ? StrategyResponseSchema : kind === 'advise' ? AdviseResponseSchema : kind === 'doc' ? StrategyDocSchema : ReviseResponseSchema, { target: 'draft-7' }) as Record<string, unknown>
  delete js['$schema']
  stripKey(js, 'source') // "source" is set by code only; the model must not see it, or it would echo it on every course
  stripKey(js, 'alts')
  schemaCache.set(kind, js)
  return js
}

/* ---------- lenient parsing of model output ---------- */

/** Extracts the JSON object from model text (handles code fences and leading prose). */
export function extractJson(text: string): unknown {
  const t = text.trim()
  const fenced = /^```(?:json)?\s*([\s\S]*?)```\s*$/i.exec(t)
  const body = fenced?.[1]?.trim() ?? t
  try {
    return JSON.parse(body)
  } catch {
    const a = body.indexOf('{')
    const b = body.lastIndexOf('}')
    if (a >= 0 && b > a) return JSON.parse(body.slice(a, b + 1))
    throw new Error('no JSON object in model output')
  }
}

function fixCredits(x: unknown): unknown {
  if (Array.isArray(x)) return x.map(fixCredits)
  if (x && typeof x === 'object') {
    const o: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(x)) {
      o[k] = k === 'credits' && typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : fixCredits(v)
    }
    return o
  }
  return x
}

const CAMPUS_VALUES = ['Songdo', 'Fairfax', 'Other', 'None'] as const

/** Case/wording tolerant campus label: unknown text becomes "Other", empty or "n/a" becomes "None". */
export function normalizeCampus(v: unknown): (typeof CAMPUS_VALUES)[number] {
  const t = typeof v === 'string' ? v.trim().toLowerCase() : ''
  if (/fairfax|페어팩스/.test(t)) return 'Fairfax'
  if (/songdo|송도|korea|incheon/.test(t)) return 'Songdo'
  if (t === '' || /^(none|n\/a|na|-|—|null|없음)$/.test(t)) return 'None'
  return 'Other'
}

/** Small, safe repairs before validation: numeric strings for credits, missing optional arrays. */
export function normalizeRaw(raw: unknown): unknown {
  const o = fixCredits(raw)
  if (!o || typeof o !== 'object' || Array.isArray(o)) return o
  const r = { ...(o as Record<string, unknown>) }
  if (r['constraints'] !== undefined) {
    const c = cleanModelConstraints(r['constraints'])
    const clean: Record<string, unknown> = {}
    if (c.leaveTerms?.length) clean['leaveTerms'] = c.leaveTerms
    if (c.fairfaxTerms?.length) clean['fairfaxTerms'] = c.fairfaxTerms
    if (c.lastN) clean['lastNTermsCampus'] = { n: c.lastN.n, campus: c.lastN.campus }
    if (Object.keys(clean).length > 0) r['constraints'] = clean
    else delete r['constraints']
  }
  for (const k of ['findings', 'nextActions', 'advisorQuestions', 'changes']) if (r[k] === undefined) r[k] = []
  if (Array.isArray(r['strategies'])) {
    r['strategies'] = r['strategies'].map((s: unknown) => {
      if (!s || typeof s !== 'object') return s
      const x = { ...(s as Record<string, unknown>) }
      for (const k of ['pros', 'cons', 'risks']) if (x[k] === undefined) x[k] = []
      if (Array.isArray(x['semesters'])) {
        x['semesters'] = x['semesters'].map((m: unknown) => {
          if (!m || typeof m !== 'object') return m
          const y = { ...(m as Record<string, unknown>) }
          if (y['courses'] === undefined) y['courses'] = []
          y['campus'] = normalizeCampus(y['campus'])
          if (Array.isArray(y['courses'])) {
            // "source" marks slots written by code; whatever the model sends is discarded
            y['courses'] = y['courses'].map((c: unknown) => {
              if (!c || typeof c !== 'object') return c
              const { source: _ignored, alts: _alts, ...rest } = { why: '', satisfies: [], ...(c as Record<string, unknown>) } as Record<string, unknown>
              return rest
            })
          }
          return y
        })
      }
      return x
    })
  }
  return r
}

export type ParseResult<T> = { ok: true; data: T } | { ok: false; error: string }

function parseWith<T>(schema: z.ZodType<T>, text: string): ParseResult<T> {
  let raw: unknown
  try {
    raw = extractJson(text)
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'invalid JSON' }
  }
  const r = schema.safeParse(normalizeRaw(raw))
  if (r.success) return { ok: true, data: r.data }
  const first = r.error.issues[0]
  return { ok: false, error: `schema: ${first?.path.join('.') || '(root)'} ${first?.message ?? 'invalid'}` }
}

export const parseStrategyResponse = (text: string): ParseResult<StrategyResponse> => parseWith(StrategyResponseSchema, text)
export const parseReviseResponse = (text: string): ParseResult<ReviseResponse> => parseWith(ReviseResponseSchema, text)

/* ---------- request schemas (untrusted input; enforced by the worker) ---------- */

const short = (n: number) => z.string().max(n)
const list = (items: number, len: number) => z.array(short(len)).max(items)

export const ContextPayloadSchema = z.object({
  asOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  student: z.object({
    programId: short(24).optional(),
    program: short(160),
    concentration: short(80).optional(),
    catalogYear: short(30).optional(),
    campus: short(40).optional(),
    classStanding: short(30).optional(),
  }),
  standing: z.object({
    gpa: z.number().min(0).max(4.5).nullable(),
    gpaHours: z.number().min(0).max(400),
    earnedCredits: z.number().min(0).max(400),
    upperLevelCredits: z.number().min(0).max(400),
    inProgressCredits: z.number().min(0).max(60),
    transferCredits: z.number().min(0).max(200),
    creditsToGraduate: z.number().min(0).max(400),
    upperToGraduate: z.number().min(0).max(400),
    lastCompletedTerm: short(20).nullable(),
    currentTerm: short(20).nullable(),
    nextTerm: short(20),
    programGpa: z.number().min(0).max(4.5).optional(),
  }),
  completed: list(150, 40),
  inProgress: list(30, 40),
  transfer: list(60, 40),
  remaining: list(80, 1800),
  satisfied: list(40, 100),
  chains: list(32, 180),
  exceptions: list(10, 160),
  notes: list(10, 160),
  codeFindings: list(12, 200),
  policyIds: list(60, 60),
  /** Max characters of each policy rule rendered into the prompt (the client lowers it to fit the budget). */
  ruleChars: z.number().int().min(80).max(600).optional(),
})
export type ContextPayload = z.infer<typeof ContextPayloadSchema>

const goalField = short(6000).min(1)
const lang = short(8).optional()

export const AnalyzeRequestSchema = z.object({
  goal: goalField,
  lang,
  context: ContextPayloadSchema,
  turnstileToken: short(2100).optional(),
  /** The student agreed to "free mode" (providers whose terms allow training/human review). Worker skips those providers without it. */
  consent: z.boolean().optional(),
})
export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>

/** Compact view of a strategy sent back with a revision request. */
export const CompactStrategySchema = z.object({
  id: short(40),
  name: short(100),
  thesis: short(300),
  graduationTerm: short(20),
  semesters: z
    .array(
      z.object({
        term: short(20),
        campus: short(10),
        kind: short(10),
        courses: z.array(short(24)).max(10),
      }),
    )
    .max(14),
})
export type CompactStrategy = z.infer<typeof CompactStrategySchema>

export const ReviseRequestSchema = z.object({
  goal: goalField,
  lang,
  context: ContextPayloadSchema,
  current: z.array(CompactStrategySchema).min(1).max(4),
  /** User change request, or the machine-generated issue list when mode is "repair". */
  request: short(1500).min(1),
  mode: z.enum(['user', 'repair']).default('user'),
  issues: list(30, 240).optional(),
  /** Output-token cap for this call (repairs ask for little). The worker never goes above its own limit. */
  maxTokens: z.number().int().min(500).max(8000).optional(),
  turnstileToken: short(2100).optional(),
  consent: z.boolean().optional(),
})
export type ReviseRequest = z.infer<typeof ReviseRequestSchema>

/* ---------- v2: code plans, AI advises (docs/DESIGN-v2.md) ---------- */

/** One plan built by the code scheduler, sent to the model for advice. */
export const CandidatePlanSchema = z.object({
  id: short(40),
  name: short(100),
  graduationTerm: short(20),
  terms: z.number().int().min(0).max(30),
  summers: z.number().int().min(0).max(12),
  maxLoad: z.number().min(0).max(30),
  /** Credits in slots the student still has to pick (not concrete courses). */
  openCredits: z.number().min(0).max(150),
  semesters: z
    .array(z.object({ term: short(20), campus: short(10), kind: short(10), credits: z.number().min(0).max(30), courses: z.array(short(24)).max(10) }))
    .max(24),
})
export type CandidatePlan = z.infer<typeof CandidatePlanSchema>

export const AdviseRequestSchema = z.object({
  goal: goalField,
  lang,
  context: ContextPayloadSchema,
  candidates: z.array(CandidatePlanSchema).min(1).max(5),
  /** Code-computed facts (grade branches, prerequisite chains, upper-45 term, dated calendar, waitlist backups). */
  facts: z.array(short(240)).max(40).optional(),
  turnstileToken: short(2100).optional(),
  consent: z.boolean().optional(),
})
export type AdviseRequest = z.infer<typeof AdviseRequestSchema>

export const AdviseResponseSchema = z.object({
  understanding: z.string(),
  constraints: ConstraintsSchema.extend({ perTermCredits: z.number().optional() }).optional(),
  findings: z.array(FindingSchema),
  options: z.array(z.object({ id: z.string(), thesis: z.string(), pros: z.array(ClaimSchema), cons: z.array(ClaimSchema), risks: z.array(ClaimSchema) })),
  recommendation: z.object({ strategyId: z.string(), why: z.string() }),
  nextActions: z.array(z.string()),
  advisorQuestions: z.array(z.string()),
  /** "If this happens → do this" per grade branch / waitlist outcome, from the code facts. */
  ifThen: z.array(z.object({ when: z.string(), action: z.string() })).optional(),
  /** Detailed grounds for the recommendation (shown folded). */
  reasons: z.array(z.string()).optional(),
})
export type AdviseResponse = z.infer<typeof AdviseResponseSchema>
export const parseAdviseResponse = (text: string): ParseResult<AdviseResponse> => parseWith(AdviseResponseSchema, text)

/* ---------- response envelope ---------- */

export interface ProviderMeta {
  provider: string
  model: string
  latencyMs: number
  inputTokens?: number
  outputTokens?: number
  /** Providers that were tried and failed before this one (names + status only). */
  failed?: { provider: string; model: string; reason: string }[]
}
export interface ApiOk<T> {
  ok: true
  data: T
  meta: ProviderMeta
}
export interface ApiErr {
  ok: false
  error: string
  message: string
  /** Seconds the provider asked us to wait before retrying, when it said. */
  retryAfterSeconds?: number
  failed?: ProviderMeta['failed']
  /** True when a consent-gated (free-tier) provider could still be tried if the student agrees. */
  consentAvailable?: boolean
}
export type ApiResult<T> = ApiOk<T> | ApiErr

/** Rendering/clamping helpers keep model text from growing without bound. */
export function clampText(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s
}

/* ---------- v3: AI strategy document (code facts + life context -> full plan; code verifies it) ---------- */

const WhenAction = z.object({ when: z.string(), action: z.string() })

/**
 * The strategy document the AI writes (structure of a counselor's written plan): 3 key lines first, then priorities,
 * next term with alternatives, grade branches, the full term-by-term schedule, a dated calendar, risks and advisor
 * questions. Code checks every course, credit and prerequisite in "schedule" (src/ai/strategyDoc.ts).
 */
export const StrategyDocSchema = z.object({
  keyLines: z.array(z.string()),
  understanding: z.string(),
  priorities: z.array(z.object({ title: z.string(), why: z.string() })),
  nextTerm: z.object({
    term: z.string(),
    courses: z.array(z.object({ code: z.string(), why: z.string() })),
    alternatives: z.array(WhenAction),
  }),
  branches: z.array(WhenAction),
  schedule: z.array(
    z.object({
      term: z.string(),
      campus: z.string(),
      kind: z.enum(['study', 'leave', 'summer', 'intern']),
      courses: z.array(z.string()),
      note: z.string().optional(),
    }),
  ),
  calendar: z.array(z.object({ date: z.string(), what: z.string() })),
  risks: z.array(z.object({ title: z.string(), detail: z.string() })),
  advisorQuestions: z.array(z.string()),
  /** Follow-ups and repairs: what changed from the previous document, one line each. */
  changes: z.array(z.string()).optional(),
})
export type StrategyDoc = z.infer<typeof StrategyDocSchema>
export const parseStrategyDoc = (text: string): ParseResult<StrategyDoc> => parseWith(StrategyDocSchema, text)

/** Same shape with length limits, for a previous document the client sends back (follow-up / repair). */
const PrevDocSchema = z.object({
  keyLines: list(3, 300),
  understanding: short(800),
  priorities: z.array(z.object({ title: short(120), why: short(400) })).max(6),
  nextTerm: z.object({ term: short(20), courses: z.array(z.object({ code: short(24), why: short(240) })).max(10), alternatives: z.array(z.object({ when: short(200), action: short(300) })).max(6) }),
  branches: z.array(z.object({ when: short(200), action: short(300) })).max(8),
  schedule: z.array(z.object({ term: short(20), campus: short(12), kind: z.enum(['study', 'leave', 'summer', 'intern']), courses: list(10, 24), note: short(200).optional() })).max(20),
  calendar: z.array(z.object({ date: short(40), what: short(240) })).max(12),
  risks: z.array(z.object({ title: short(120), detail: short(400) })).max(8),
  advisorQuestions: list(8, 300),
  changes: list(10, 240).optional(),
})

export const StrategyRequestSchema = z.object({
  goal: goalField,
  lang,
  context: ContextPayloadSchema,
  /** Life context from the interview ("Goal after graduation: job in the US", ...). */
  life: list(12, 200),
  /** Code-computed facts (src/ai/facts.ts). */
  facts: list(40, 240),
  /** Code-verified reference plans the AI may start from. */
  candidates: z.array(CandidatePlanSchema).max(5),
  /** Follow-up ("what if ...?") or repair: the document to update. */
  previous: PrevDocSchema.optional(),
  /** Code verification issues the AI must fix (repair round). */
  issues: list(20, 240).optional(),
  /** The student's follow-up question. */
  question: short(1000).optional(),
  turnstileToken: short(2100).optional(),
  consent: z.boolean().optional(),
})
export type StrategyRequest = z.infer<typeof StrategyRequestSchema>
