import type { CompactStrategy } from './apiTypes'
import type { Strategy as AiStrategy } from '../ai/schema'
import { compareTerms, normalizeTerm } from '../lib/terms'

export type Basis = 'official' | 'audit' | 'assumption' | 'estimate' | 'confirm'
export type SemKind = 'study' | 'leave' | 'summer' | 'intern'
export type Severity = 'high' | 'medium' | 'low'

export interface PCourse {
  code: string
  credits: number
  title?: string
  why?: string
  satisfies?: string[]
  /** "code-fill": a slot code added to reach 120/45 credits (no course chosen yet). "core-pick": a recommended Mason Core course. */
  source?: 'code-fill' | 'core-pick'
  /** For "core-pick": other courses from the same official list. */
  alts?: string[]
}
export interface Semester {
  term: string
  kind: SemKind
  campus?: string
  courses: PCourse[]
}
export interface Claim {
  text: string
  basis: Basis
}
export interface Strategy {
  id: string
  name: string
  thesis?: string
  semesters: Semester[]
  pros: Claim[]
  cons: Claim[]
  risks: Claim[]
  graduationTermClaim?: string
  origin: 'ai' | 'baseline'
}
export interface Finding {
  id: string
  kind: 'risk' | 'opportunity'
  title: string
  detail: string
  basis: Basis
  severity: Severity
  local?: boolean
  /** A notice that is the same for every student (policy reminder), not about this student's records. */
  generic?: boolean
}
export interface Analysis {
  understanding: string
  findings: Finding[]
  recommendedId?: string
  recommendWhy?: string
  nextActions: string[]
  advisorQuestions: string[]
  /** "If X → do Y" per grade branch / waitlist outcome (AI, built on code facts). */
  ifThen?: { when: string; action: string }[]
  /** Detailed grounds for the recommendation (AI). */
  reasons?: string[]
}
export interface AiChange {
  strategyId: string
  before: string
  after: string
}

export interface ParsedResponse {
  analysis: Analysis
  strategies: Strategy[]
  changes: AiChange[]
}

/* ---------- tolerant readers (the model output is untrusted data) ---------- */

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown, max = 600): string => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const num = (v: unknown, d = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : d)

export function toBasis(v: unknown): Basis {
  const s = typeof v === 'string' ? v.toLowerCase().replace(/[^a-z]/g, '') : ''
  if (s === 'official') return 'official'
  if (s === 'audit') return 'audit'
  if (s === 'assumption') return 'assumption'
  if (s === 'confirm') return 'confirm'
  return 'estimate'
}

function toSeverity(v: unknown): Severity {
  return v === 'high' || v === 'low' ? v : 'medium'
}

function strList(v: unknown, max = 10): string[] {
  if (!Array.isArray(v)) return []
  return v
    .map((x) => (typeof x === 'string' ? x.trim().slice(0, 400) : isObj(x) ? str(x.text, 400) || str(x.title, 400) : ''))
    .filter(Boolean)
    .slice(0, max)
}

function claims(v: unknown, max = 6): Claim[] {
  if (!Array.isArray(v)) return []
  const out: Claim[] = []
  for (const x of v) {
    if (typeof x === 'string' && x.trim()) out.push({ text: x.trim().slice(0, 300), basis: 'estimate' })
    else if (isObj(x) && str(x.text, 300)) out.push({ text: str(x.text, 300), basis: toBasis(x.basis) })
  }
  return out.slice(0, max)
}

export function readStrategy(raw: unknown, index: number): Strategy | null {
  if (!isObj(raw)) return null
  const semesters: Semester[] = []
  for (const s of Array.isArray(raw.semesters) ? raw.semesters : []) {
    if (!isObj(s)) continue
    const term = normalizeTerm(str(s.term, 40)) || str(s.term, 40)
    if (!term) continue
    const courses: PCourse[] = []
    for (const c of Array.isArray(s.courses) ? s.courses : []) {
      if (!isObj(c)) continue
      const code = str(c.code, 20).toUpperCase().replace(/\s+/g, ' ')
      if (!code) continue
      courses.push({
        code,
        credits: num(c.credits, 3),
        title: str(c.title, 80) || undefined,
        why: str(c.why, 240) || undefined,
        satisfies: strList(c.satisfies, 6),
        ...(c.source === 'code-fill' ? { source: 'code-fill' as const } : {}),
        ...(c.source === 'core-pick' ? { source: 'core-pick' as const, alts: strList(c.alts, 4) } : {}),
      })
    }
    const kind: SemKind = s.kind === 'leave' || s.kind === 'summer' || s.kind === 'intern' ? s.kind : 'study'
    // "None"/"Other" mean no usable campus (leave and internship terms): the UI shows the term kind instead.
    const campus = str(s.campus, 40)
    semesters.push({ term, kind, campus: /^(none|other|n\/a|-)?$/i.test(campus) ? undefined : campus, courses })
  }
  semesters.sort((a, b) => compareTerms(a.term, b.term))
  const id = str(raw.id, 24) || String.fromCharCode(65 + index)
  return {
    id,
    name: str(raw.name, 80) || `Strategy ${id}`,
    thesis: str(raw.thesis, 300) || undefined,
    semesters,
    pros: claims(raw.pros),
    cons: claims(raw.cons),
    risks: claims(raw.risks),
    graduationTermClaim: str(raw.graduationTermClaim, 40) || undefined,
    origin: 'ai',
  }
}

export function readResponse(raw: unknown): ParsedResponse {
  const r: Record<string, unknown> = isObj(raw) ? raw : {}
  const strategies = (Array.isArray(r.strategies) ? r.strategies : [])
    .map((s, i) => readStrategy(s, i))
    .filter((s): s is Strategy => s !== null)
    .slice(0, 4)
  const findings: Finding[] = []
  for (const f of Array.isArray(r.findings) ? r.findings : []) {
    if (!isObj(f)) continue
    const title = str(f.title, 160)
    if (!title) continue
    findings.push({
      id: `ai:${findings.length}`,
      kind: f.kind === 'opportunity' ? 'opportunity' : 'risk',
      title,
      detail: str(f.detail, 600),
      basis: toBasis(f.basis),
      severity: toSeverity(f.severity),
    })
  }
  const rec = isObj(r.recommendation) ? r.recommendation : {}
  const changes: AiChange[] = []
  for (const c of Array.isArray(r.changes) ? r.changes : []) {
    if (isObj(c)) changes.push({ strategyId: str(c.strategyId, 24), before: str(c.before, 200), after: str(c.after, 200) })
  }
  return {
    analysis: {
      understanding: str(r.understanding, 400),
      findings: findings.slice(0, 10),
      recommendedId: str(rec.strategyId, 24) || undefined,
      recommendWhy: str(rec.why, 400) || undefined,
      nextActions: strList(r.nextActions, 8),
      advisorQuestions: strList(r.advisorQuestions, 8),
      ...(Array.isArray(r.ifThen) ? { ifThen: r.ifThen.filter(isObj).map((x) => ({ when: str(x.when, 200), action: str(x.action, 300) })).filter((x) => x.when && x.action).slice(0, 6) } : {}),
      ...(Array.isArray(r.reasons) ? { reasons: strList(r.reasons, 5) } : {}),
    },
    strategies,
    changes: changes.slice(0, 8),
  }
}

/** Compact form accepted by POST /api/revise (courses as short strings). */
export function toCompact(s: Strategy, graduationTerm: string | null): CompactStrategy {
  return {
    id: s.id.slice(0, 40),
    name: s.name.slice(0, 100),
    thesis: (s.thesis ?? '').slice(0, 300),
    graduationTerm: (graduationTerm ?? '').slice(0, 20),
    semesters: s.semesters.slice(0, 14).map((m) => ({
      term: m.term.slice(0, 20),
      campus: (m.campus ?? '').slice(0, 10),
      kind: m.kind,
      courses: m.courses.slice(0, 10).map((c) => (c.credits === 3 ? c.code : `${c.code} ${c.credits}cr`).slice(0, 24)),
    })),
  }
}

/** The strategy as the validation pipeline (src/ai) reads it, e.g. to revise it after the student edited it. */
export function toAiStrategy(s: Strategy): AiStrategy {
  const campusOf = (m: Semester): AiStrategy['semesters'][number]['campus'] =>
    m.kind === 'leave' || m.kind === 'intern' ? 'None' : /fairfax/i.test(m.campus ?? '') ? 'Fairfax' : /songdo/i.test(m.campus ?? '') ? 'Songdo' : 'Other'
  return {
    id: s.id,
    name: s.name,
    thesis: s.thesis ?? '',
    semesters: s.semesters.map((m) => ({
      term: m.term,
      kind: m.kind,
      campus: campusOf(m),
      courses: m.courses.map((c) => ({ code: c.code, credits: c.credits, why: c.why ?? '', satisfies: c.satisfies ?? [], ...(c.source ? { source: c.source } : {}) })),
    })),
    pros: s.pros.map((c) => ({ text: c.text, basis: c.basis })),
    cons: s.cons.map((c) => ({ text: c.text, basis: c.basis })),
    risks: s.risks.map((c) => ({ text: c.text, basis: c.basis })),
    graduationTermClaim: s.graduationTermClaim ?? '',
  }
}
