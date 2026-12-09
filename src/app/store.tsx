import { createContext, useCallback, useContext, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { MILITARY_WORDS, militaryTermsFrom } from '../ai/constraints'
import type { GoalConstraints } from '../ai/constraints'
import { courseDiff, courseDiffCount } from '../ai/diff'
import type { CourseDiff } from '../ai/diff'
import { restoreState, runAnalysis, runRevision } from '../ai/pipeline'
import type { Transport } from '../ai/pipeline'
import { AdviseResponseSchema, ReviseResponseSchema, StrategyDocSchema, StrategyResponseSchema, type StrategyDoc } from '../ai/schema'
import { codePlans, runAnalysisV2 } from '../ai/pipelineV2'
import { gradeBranches, type GradeBranch } from '../ai/branches'
import { computeStanding } from '../lib/engine'
import { adviceFacts } from '../ai/facts'
import { AI_PLAN_ID, runStrategyDoc, trimDoc, type DocTransport } from '../ai/strategyDoc'
import { decisionCalendar, type CalItem } from '../plan/calendar'
import { waitlistAlternatives, type WaitAlt } from '../plan/masonCore'
import { defaultAnswers, opensPreferred, preferredPlan, preferredWhy, toConstraints, toGoalText, toTermCaps, type QuickAnswers } from './quick'
import type { ApiResult } from '../ai/schema'
import { cleanForAi } from '../lib/deidentify'
import { prereqMapFor, resolveProgram } from '../ai/knowledge'
import { computeFindings } from '../lib/findings'
import type { AcademicProfile } from '../lib/types'
import { emptyProfile } from '../lib/types'
import { compareTerms } from '../lib/terms'
import type { PrereqMap } from '../lib/engine'
import * as api from './api'
import { ApiError } from './api'
import type { Lang } from './apiTypes'
import { ingestFiles, sampleProfile } from './ingest'
import type { DocResult } from './ingest'
import { makeT } from './i18n'
import type { TFn } from './i18n'
import { readResponse, readStrategy, toAiStrategy } from './model'
import type { Analysis, Finding, Strategy } from './model'
import { baselineForGoal } from './baselineGoal'
import { clearConsent, hasStoreConsent } from './consent'
import { buildCasePayload, sendCase } from './share'
import { stripPii } from '../lib/stripPii'
import { orderFindings } from './findingOrder'
import { baselinePlan, cloneStrategy, evaluate, toPlan } from './plan'
import type { Evaluated } from './plan'

export type Stage = 'landing' | 'profile' | 'goal' | 'workspace'

export interface ChatMsg {
  role: 'user' | 'ai'
  text: string
  at: number
}
export interface Change {
  by: 'user' | 'ai'
  strategyId: string
  label: string
  before: { grad: string | null; credits: number }
  after: { grad: string | null; credits: number }
  /** Course-level view of an AI revision: what moved between terms, what was added or removed. */
  courses?: CourseDiff
  /** Remaining validation errors after the change (AI revisions). */
  errors?: number
}
export interface Busy {
  kind: 'ingest' | 'analyze' | 'revise'
  phase: 'read' | 'prepare' | 'wait' | 'check'
  startedAt: number
}
export interface AppError {
  scope: 'analyze' | 'revise'
  kind: api.ApiErrorKind
}

interface Saved {
  v: 1
  lang: Lang
  stage: Stage
  profile: AcademicProfile | null
  isSample: boolean
  goal: string
  strategies: Strategy[]
  selectedId: string | null
  analysis: Analysis | null
  provider: string | null
  history: ChatMsg[]
  lastChange: Change | null
  /** Constraints code enforced on the last analysis/revision (goal parse + model echo + chat requests). */
  constraints?: GoalConstraints | null
  /** Military service length in semesters the student entered; null = not sure. */
  militaryTerms?: number | null
  /** Tap answers on the goal screen (v2). */
  quick?: QuickAnswers
  goalExtra?: string
  /** v3 AI strategy document and what code verification left open. */
  doc?: DocState | null
}

export interface DocState {
  doc: StrategyDoc
  /** Code verification issues still open after the one repair round ("확인 필요"). */
  issues: string[]
  repaired: boolean
  provider: string
  /** Follow-up questions asked so far (newest last). */
  asked: string[]
}

const KEY = 'degree-strategy:v1'

function initialLang(): Lang {
  return typeof navigator !== 'undefined' && /^en/i.test(navigator.language) && !/ko/i.test(navigator.languages?.join(',') ?? '') ? 'en' : 'ko'
}

function load(): Saved | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const s = JSON.parse(raw) as Saved
    if (s.v !== 1 || !Array.isArray(s.strategies) || !Array.isArray(s.history)) return null
    return s
  } catch {
    return null
  }
}

export interface Store {
  lang: Lang
  t: TFn
  stage: Stage
  profile: AcademicProfile | null
  isSample: boolean
  goal: string
  strategies: Strategy[]
  selectedId: string | null
  analysis: Analysis | null
  provider: string | null
  history: ChatMsg[]
  lastChange: Change | null
  busy: Busy | null
  error: AppError | null
  docs: DocResult[]
  canUndo: boolean
  hasSaved: boolean
  militaryTerms: number | null
  quick: QuickAnswers
  goalExtra: string
  /** First term a plan may use. */
  nextTerm: string
  /** Code-built plans under the current tap answers (instant, no AI). */
  preview: { id: string; name: string; graduationTerm: string; terms: number; summers: number; maxLoad: number; openCredits: number; strip: { term: string; kind: string; campus: string; credits: number }[] }[]
  setGoalExtra: (v: string) => void
  /* derived */
  prereqs: PrereqMap
  baseline: Strategy | null
  baselineEval: Evaluated | null
  evals: Map<string, Evaluated>
  localFindings: Finding[]
  /** In-progress courses a planned course needs a grade in: GPA and plan per grade (code-computed). */
  branches: GradeBranch[]
  /** v3 AI strategy document (null until asked). */
  doc: DocState | null
  /** Ask the AI for the strategy document (life context + code facts), verified by code. */
  runStrategy(extra: string): Promise<void>
  /** Follow-up: "what if ...?" updates the document (verified again). */
  askDoc(question: string): Promise<void>
  /** Dated decisions (scholarship, grades, add deadline, leave, Fairfax, graduation) from the official calendar. */
  calendar: CalItem[]
  /** Ordered backups per waitlisted course (same requirement, on the next term's Songdo list). */
  waitAlts: { code: string; alts: WaitAlt[] }[]
  /* actions */
  setLang(l: Lang): void
  go(stage: Stage): void
  loadFiles(files: File[]): Promise<void>
  loadSample(): Promise<void>
  manualProfile(): void
  setProfile(p: AcademicProfile): void
  setGoal(g: string): void
  setMilitaryTerms(n: number | null): void
  runAnalyze(goal: string): Promise<void>
  showBaseline(goal: string): void
  setQuick(a: QuickAnswers): void
  /** Plan file (same content as this browser's saved state, names and IDs removed). */
  exportFile(): { name: string; text: string }
  /** Loads a plan file; false when it is not one. */
  importFile(text: string): boolean
  /** Goal text the AI would receive for these answers plus the optional typed text. */
  goalFor(extra: string): string
  /** v2: code plans straight to the workspace (no AI). */
  showPlans(extra: string): void
  /** v2: code plans + one AI advice call. */
  runAdvise(extra: string): Promise<void>
  cancel(): void
  select(id: string): void
  edit(id: string, fn: (s: Strategy) => Strategy | null, label: string): void
  sendRevise(message: string): Promise<void>
  undo(): void
  dismissError(): void
  clearAll(): void
}

const Ctx = createContext<Store | null>(null)

export function useStore(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('StoreProvider missing')
  return s
}

/** Adapts the browser client (which throws and retries one throttle) to the pipeline's Transport. */
function apiTransport(signal: AbortSignal): Transport & DocTransport {
  async function call<T>(run: () => Promise<api.ApiData>, accept: (data: unknown) => T | null): Promise<ApiResult<T>> {
    try {
      const res = await run()
      const data = accept(res.data)
      if (data === null) return { ok: false, error: 'invalid', message: 'invalid response' }
      return { ok: true, data, meta: { provider: res.provider ?? '', model: res.model ?? '', latencyMs: 0 } }
    } catch (e) {
      const err = e instanceof ApiError ? e : new ApiError('unavailable', String(e))
      return { ok: false, error: err.kind, message: err.message, ...(err.retryAfterSeconds ? { retryAfterSeconds: err.retryAfterSeconds } : {}) }
    }
  }
  return {
    analyze: (req) => call(() => api.analyze(req, signal), (d) => {
      const r = StrategyResponseSchema.safeParse(d)
      return r.success && r.data.strategies.length > 0 ? r.data : null
    }),
    revise: (req) => call(() => api.revise(req, signal), (d) => {
      const r = ReviseResponseSchema.safeParse(d)
      return r.success ? r.data : null
    }),
    advise: (req) => call(() => api.advise(req, signal), (d) => {
      const r = AdviseResponseSchema.safeParse(d)
      return r.success && r.data.options.length > 0 ? r.data : null
    }),
    strategy: (req) => call(() => api.strategy(req, signal), (d) => {
      const r = StrategyDocSchema.safeParse(d)
      return r.success && r.data.schedule.length > 0 ? r.data : null
    }),
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [saved] = useState(load)
  const [lang, setLangState] = useState<Lang>(saved?.lang ?? initialLang())
  const [stage, setStage] = useState<Stage>(saved?.stage ?? 'landing')
  const [profile, setProfileState] = useState<AcademicProfile | null>(saved?.profile ?? null)
  const [isSample, setIsSample] = useState(saved?.isSample ?? false)
  const [goal, setGoalState] = useState(saved?.goal ?? '')
  const [strategies, setStrategies] = useState<Strategy[]>(saved?.strategies ?? [])
  const [selectedId, setSelectedId] = useState<string | null>(saved?.selectedId ?? null)
  const [analysis, setAnalysis] = useState<Analysis | null>(saved?.analysis ?? null)
  const [provider, setProvider] = useState<string | null>(saved?.provider ?? null)
  const [history, setHistory] = useState<ChatMsg[]>(saved?.history ?? [])
  const [lastChange, setLastChange] = useState<Change | null>(saved?.lastChange ?? null)
  const [constraints, setConstraints] = useState<GoalConstraints | null>(saved?.constraints ?? null)
  const [doc, setDoc] = useState<DocState | null>(saved?.doc ?? null)
  const [militaryTerms, setMilitaryTermsState] = useState<number | null>(saved?.militaryTerms ?? null)
  const [quick, setQuickState] = useState<QuickAnswers>({ ...(saved?.quick ?? defaultAnswers()), load: null })
  const [goalExtra, setGoalExtra] = useState(saved?.goalExtra ?? '')
  const [busy, setBusy] = useState<Busy | null>(null)
  const [error, setError] = useState<AppError | null>(null)
  const [docs, setDocs] = useState<DocResult[]>([])
  const [hasSaved, setHasSaved] = useState(!!saved?.profile)
  const undoStack = useRef<{ strategies: Strategy[]; selectedId: string | null; lastChange: Change | null }[]>([])
  const [undoCount, setUndoCount] = useState(0)
  const abort = useRef<AbortController | null>(null)
  const sampleExtrasRef = useRef<{ ko?: string; en?: string } | null>(null)

  useEffect(() => {
    if (isSample && !sampleExtrasRef.current) {
      void import('../lib/sampleKorea').then((m) => {
        sampleExtrasRef.current = m.SAMPLE_GOAL_EXTRA
      })
    }
  }, [isSample])

  const t = useMemo(() => makeT(lang), [lang])

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const snapshot = (): Saved => ({ v: 1, lang, stage, profile: profile ? stripPii(profile) : null, isSample, goal, strategies, selectedId, analysis, provider, history: history.slice(-30), lastChange, constraints, militaryTerms, quick, goalExtra, doc })

  // persistence: everything stays in this browser; flush on pagehide so instant reloads never drop edits
  useEffect(() => {
    const flush = (): void => {
      try {
        localStorage.setItem(KEY, JSON.stringify(snapshot()))
      } catch {
        /* storage full or blocked: the app keeps working in memory */
      }
    }
    const id = setTimeout(flush, 60)
    window.addEventListener('pagehide', flush)
    return () => {
      clearTimeout(id)
      window.removeEventListener('pagehide', flush)
    }
  }, [lang, stage, profile, isSample, goal, strategies, selectedId, analysis, provider, history, lastChange, constraints, militaryTerms, quick, goalExtra, doc])

  /* ---------- derived ---------- */
  const prereqs = useMemo<PrereqMap>(() => (profile ? prereqMapFor(resolveProgram(profile.student)?.id).map : {}), [profile])
  const baseline = useMemo(() => (profile ? baselinePlan(profile, prereqs, lang) : null), [profile, prereqs, lang])
  const baselineEval = useMemo(() => (profile && baseline ? evaluate(profile, baseline, prereqs) : null), [profile, baseline, prereqs])
  const evals = useMemo(() => {
    const m = new Map<string, Evaluated>()
    if (profile) for (const s of strategies) m.set(s.id, evaluate(profile, s, prereqs))
    return m
  }, [profile, strategies, prereqs])
  const selected = strategies.find((s) => s.id === selectedId) ?? strategies[0]
  const nextTerm = useMemo(() => (profile ? codePlans(profile, '', { lang }).nextTerm : ''), [profile, lang])
  const localFindings = useMemo<Finding[]>(() => {
    if (!profile) return []
    try {
      return orderFindings(computeFindings(profile, { prereqs, lang, plan: selected ? toPlan(selected) : undefined, startTerm: nextTerm || undefined })
        // graduation terms come only from the code-built plans; the credits-only pace estimate contradicted them on screen
        .filter((f) => f.id !== 'pace')
        .map((f) => ({
        id: `local:${f.id}`,
        kind: f.kind,
        title: f.title,
        detail: f.detail,
        basis: f.basis,
        severity: f.severity,
        local: true,
      })))
    } catch {
      return []
    }
  }, [profile, prereqs, lang, selected, nextTerm])

  /* ---------- helpers ---------- */
  const pushUndo = useCallback(
    (cur: Strategy[], sel: string | null, lc: Change | null) => {
      undoStack.current.push({ strategies: cur.map(cloneStrategy), selectedId: sel, lastChange: lc })
      if (undoStack.current.length > 30) undoStack.current.shift()
      setUndoCount(undoStack.current.length)
    },
    [],
  )

  const reset = useCallback(() => {
    undoStack.current = []
    setUndoCount(0)
    setStrategies([])
    setSelectedId(null)
    setAnalysis(null)
    setProvider(null)
    setHistory([])
    setLastChange(null)
    setConstraints(null)
    setError(null)
    setQuickState(defaultAnswers())
    setGoalExtra('')
    setDoc(null)
  }, [])

  /* ---------- actions ---------- */
  const setLang = useCallback(
    (l: Lang) => {
      if (l === lang) return
      let nextExtra = goalExtra
      if (isSample && sampleExtrasRef.current) {
        const prevTxt = sampleExtrasRef.current[lang] ?? ''
        const nextTxt = sampleExtrasRef.current[l] ?? ''
        if (goalExtra === prevTxt && nextTxt) {
          nextExtra = nextTxt
          setGoalExtra(nextTxt)
        }
      }
      setLangState(l)
      if (profile && stage === 'workspace' && provider === null && !lastChange && strategies.length > 0) {
        const nt = codePlans(profile, '', { lang: l }).nextTerm
        const pr = toConstraints(quick, nt)
        const tc = toTermCaps(quick, nt)
        const g = toGoalText(quick, nt, l, nextExtra)
        const r = codePlans(profile, g, { lang: l, preset: pr, termCaps: tc })
        const ok = r.validation.strategies.filter((v) => !v.issues.some((i) => i.severity === 'error')).map((v) => v.strategy.id)
        const want = preferredPlan(quick)
        const pick = want && ok.includes(want) ? want : ''
        const why = pick ? preferredWhy(quick, l) : ''
        const parsed = readResponse({ understanding: '', findings: [], strategies: r.validation.strategies.map((v) => v.strategy), recommendation: { strategyId: pick, why }, nextActions: [], advisorQuestions: [] })
        if (!ok.includes(parsed.analysis.recommendedId ?? '')) {
          parsed.analysis.recommendedId = undefined
          parsed.analysis.recommendWhy = undefined
        }
        setGoalState(g)
        setStrategies(parsed.strategies)
        setSelectedId((cur) => (cur && parsed.strategies.some((s) => s.id === cur) ? cur : parsed.analysis.recommendedId ?? ok[0] ?? parsed.strategies[0]?.id ?? null))
        setAnalysis(parsed.analysis)
        setConstraints(r.constraints)
      }
    },
    [lang, goalExtra, isSample, profile, stage, provider, lastChange, strategies.length, quick],
  )
  const go = useCallback((s: Stage) => {
    abort.current?.abort()
    setStage(s)
    window.scrollTo?.(0, 0)
  }, [])

  const setProfile = useCallback((p: AcademicProfile) => setProfileState(p), [])

  const loadFiles = useCallback(
    async (files: File[]) => {
      setBusy({ kind: 'ingest', phase: 'read', startedAt: Date.now() })
      try {
        const r = await ingestFiles(files, (a, b) => t('prof.gpaMismatch', { a, b }), isSample ? undefined : profile ?? undefined)
        setDocs((prev) => [...prev.filter((d) => !d.error), ...r.docs])
        if (r.profile) {
          setProfileState(r.profile)
          setIsSample(false)
          setHasSaved(true)
          reset()
        }
        if (r.profile && ((r.profile.sources.audit && r.profile.sources.transcript) || stage === 'profile')) setStage('profile')
      } finally {
        setBusy(null)
      }
    },
    [t, reset, isSample, profile, stage],
  )

  const loadSample = useCallback(async () => {
    const [p, fx] = await Promise.all([sampleProfile(), import('../lib/sampleKorea')])
    const raw = fx as Record<string, unknown>
    const defaultQuick = raw.SAMPLE_DEFAULT_QUICK as Partial<QuickAnswers> | undefined
    const rawExtra = raw.SAMPLE_GOAL_EXTRA as string | { ko?: string; en?: string } | undefined
    if (rawExtra && typeof rawExtra === 'object') sampleExtrasRef.current = rawExtra
    const defaultExtra = typeof rawExtra === 'string' ? rawExtra : rawExtra && typeof rawExtra === 'object' ? (rawExtra[lang] ?? rawExtra.ko ?? rawExtra.en ?? '') : ''
    setProfileState(p)
    setIsSample(true)
    setHasSaved(true)
    setDocs([])
    reset()
    if (defaultQuick && typeof defaultQuick === 'object') {
      setQuickState({ ...defaultAnswers(), ...defaultQuick, load: defaultQuick.load ?? null })
    }
    if (defaultExtra.trim()) setGoalExtra(defaultExtra)
    setGoalState('')
    setStage('goal') // results first: the sample skips the profile check
    window.scrollTo?.(0, 0)
  }, [lang, reset])

  const manualProfile = useCallback(() => {
    setProfileState(emptyProfile())
    setIsSample(false)
    setHasSaved(true)
    reset()
    setStage('profile')
  }, [reset])

  const setGoal = useCallback((g: string) => setGoalState(g), [])
  const setMilitaryTerms = useCallback((n: number | null) => setMilitaryTermsState(n === null ? null : Math.max(1, Math.min(6, Math.round(n)))), [])

  const cancel = useCallback(() => {
    abort.current?.abort()
  }, [])

  const finishWithBaseline = useCallback(
    (g: string, err: AppError | null) => {
      setGoalState(g)
      const draft = profile && baseline ? baselineForGoal(profile, baseline, g, lang, prereqs) : baseline
      setStrategies(draft ? [draft] : [])
      setSelectedId(draft?.id ?? null)
      setAnalysis(null)
      setProvider(null)
      setLastChange(null)
      setConstraints(null)
      undoStack.current = []
      setUndoCount(0)
      setError(err)
      setStage('workspace')
    },
    [baseline, profile, lang, prereqs],
  )

  const showBaseline = useCallback((g: string) => finishWithBaseline(g, null), [finishWithBaseline])

  const exportFile = (): { name: string; text: string } => {
    const d = new Date()
    const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
    return { name: `degree-strategy-${ymd}.json`, text: JSON.stringify({ ...snapshot(), kind: 'degree-strategy-plan' }, null, 1) }
  }
  const importFile = (text: string): boolean => {
    let f: Saved
    try {
      f = JSON.parse(text) as Saved
    } catch {
      return false
    }
    if (!f || f.v !== 1 || !Array.isArray(f.strategies) || !Array.isArray(f.history) || (f.profile !== null && typeof f.profile !== 'object')) return false
    abort.current?.abort()
    setProfileState(f.profile ? stripPii(f.profile) : null)
    setIsSample(!!f.isSample)
    setGoalState(typeof f.goal === 'string' ? f.goal : '')
    setStrategies(f.strategies)
    setSelectedId(f.selectedId ?? null)
    setAnalysis(f.analysis ?? null)
    setProvider(f.provider ?? null)
    setHistory(f.history.slice(-30))
    setLastChange(f.lastChange ?? null)
    setConstraints(f.constraints ?? null)
    setMilitaryTermsState(f.militaryTerms ?? null)
    setQuickState({ ...(f.quick ?? defaultAnswers()), load: null })
    setGoalExtra(f.goalExtra ?? '')
    undoStack.current = []
    setUndoCount(0)
    setError(null)
    setHasSaved(!!f.profile)
    setStage(f.profile ? (f.strategies.length > 0 ? 'workspace' : 'goal') : 'landing')
    return true
  }

  /* ---------- v2: tap answers -> code plans (instant) -> optional AI advice ---------- */
  const preset = useMemo(() => toConstraints(quick, nextTerm), [quick, nextTerm])
  const termCaps = useMemo(() => toTermCaps(quick, nextTerm), [quick, nextTerm])
  // the note counts too ("Spring 2027 등록: …" pins those courses), read after typing settles
  const noteForPlans = useDeferredValue(goalExtra)
  const preview = useMemo(() => {
    if (!profile || !nextTerm) return []
    try {
      return codePlans(profile, noteForPlans, { lang, preset, termCaps }).candidates.map((c) => ({ id: c.strategy.id, name: c.strategy.name, ...c.metrics, strip: c.strategy.semesters.map((m) => ({ term: m.term, kind: m.kind, campus: m.campus, credits: m.courses.reduce((n, x) => n + x.credits, 0) })) }))
    } catch {
      return []
    }
  }, [profile, lang, preset, termCaps, nextTerm, noteForPlans])
  const branches = useMemo(() => {
    if (!profile || stage !== 'workspace' || strategies.length === 0) return []
    try {
      return gradeBranches(profile, goal, { lang, preset, termCaps }, selected?.name)
    } catch {
      return []
    }
  }, [profile, stage, strategies.length, goal, lang, preset, termCaps, selected?.name])
  const waitAlts = useMemo(() => {
    const wl = constraints?.waitlisted ?? []
    if (!profile || !selected || !wl.length) return []
    const next = selected.semesters.find((m) => m.kind === 'study' && m.courses.length)?.term ?? nextTerm
    const exclude = new Set([...profile.attempts.map((a) => a.code), ...selected.semesters.flatMap((m) => m.courses.map((c) => c.code)), ...wl])
    return wl.map((code) => ({ code, alts: waitlistAlternatives(code, next, exclude) }))
  }, [profile, selected, constraints, nextTerm])
  const calendar = useMemo(() => {
    if (!profile || !selected || stage !== 'workspace') return []
    const st = computeStanding(profile.attempts)
    const b = branches[0]
    const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)
    return decisionCalendar({
      today,
      lang,
      nextTerm: selected.semesters.find((m) => m.kind === 'study' && m.courses.length)?.term ?? nextTerm,
      semesters: selected.semesters,
      gradTerm: evals.get(selected.id)?.gradTerm ?? null,
      gpa: st.gpa,
      earned: st.earnedCredits,
      inProgress: st.inProgressCredits,
      mkStudent: /korea/i.test(profile.student.campus ?? ''),
      military: quick.next === 'military' || (militaryTerms ?? 0) > 0,
      waitlisted: constraints?.waitlisted,
      gate: b ? { code: b.code, minGrade: b.minGrade, unlocks: b.gates[0] ?? '' } : null,
    })
  }, [profile, selected, stage, branches, lang, nextTerm, evals, quick.next, militaryTerms, constraints])
  const setQuick = useCallback((a: QuickAnswers) => setQuickState(a), [])
  const goalFor = useCallback((extra: string) => toGoalText(quick, nextTerm, lang, extra), [quick, nextTerm, lang])

  const adopt = useCallback(
    (g: string, response: Parameters<typeof readResponse>[0], cons: GoalConstraints, prov: string | null, validIds: string[], openId?: string) => {
      const parsed = readResponse(response)
      if (!validIds.includes(parsed.analysis.recommendedId ?? '')) {
        parsed.analysis.recommendedId = undefined
        parsed.analysis.recommendWhy = undefined
      }
      setGoalState(g)
      setStrategies(parsed.strategies)
      setSelectedId((openId && parsed.strategies.some((x) => x.id === openId) ? openId : undefined) ?? parsed.analysis.recommendedId ?? validIds[0] ?? parsed.strategies[0]?.id ?? null)
      setAnalysis(parsed.analysis)
      setConstraints(cons)
      setProvider(prov)
      setHistory([])
      setLastChange(null)
      setDoc(null)
      undoStack.current = []
      setUndoCount(0)
      setStage('workspace')
      window.scrollTo?.(0, 0)
    },
    [],
  )

  const showPlans = useCallback(
    (extra: string) => {
      if (!profile) return
      setGoalExtra(extra)
      setError(null)
      const g = toGoalText(quick, nextTerm, lang, extra)
      const r = codePlans(profile, g, { lang, preset, termCaps })
      const strategies = r.validation.strategies.map((v) => v.strategy)
      const ok = r.validation.strategies.filter((v) => !v.issues.some((i) => i.severity === 'error')).map((v) => v.strategy.id)
      // no AI: point at the plan the student's own answers ask for (stated load, "graduate sooner", "raise GPA")
      const want = preferredPlan(quick)
      const pick = want && ok.includes(want) ? want : ''
      const why = pick ? preferredWhy(quick, lang) : ''
      // open on the earliest-graduating valid plan: the same plan as the big number on step 2
      const evOk = r.validation.strategies.filter((v) => ok.includes(v.strategy.id))
      const first = evOk.reduce<(typeof evOk)[number] | undefined>((b, v) => {
        const g1 = v.strategy.graduationTermClaim
        const g0 = b?.strategy.graduationTermClaim
        return !b || (g1 && g0 && compareTerms(g1, g0) < 0) ? v : b
      }, undefined)
      adopt(g, { understanding: '', findings: [], strategies, recommendation: { strategyId: pick, why }, nextActions: [], advisorQuestions: [] }, r.constraints, null, ok, pick && opensPreferred(quick) ? pick : first?.strategy.id)
    },
    [profile, quick, nextTerm, lang, preset, termCaps, adopt],
  )

  const runAdvise = useCallback(
    async (extra: string) => {
      if (!profile) return
      setGoalExtra(extra)
      const g = toGoalText(quick, nextTerm, lang, extra)
      const ctl = new AbortController()
      abort.current = ctl
      setError(null)
      setBusy({ kind: 'analyze', phase: 'wait', startedAt: Date.now() })
      try {
        const facts = adviceFacts(profile, g, { lang, preset, termCaps, plan: preferredPlan(quick) })
        const result = await runAnalysisV2(profile, g, apiTransport(ctl.signal), { lang, preset, termCaps, facts })
        if (ctl.signal.aborted) return
        if (!result.ok) {
          if (result.error === 'aborted') return
          showPlans(extra)
          setError({ scope: 'analyze', kind: result.error as api.ApiErrorKind })
          return
        }
        const { state } = result
        const ok = state.validation.strategies.filter((v) => !v.issues.some((i) => i.severity === 'error')).map((v) => v.strategy.id)
        adopt(g, state.response, state.constraints, state.meta.provider || null, ok)
        // required storage consent was given with the send consent (docs/DIRECTIVES.md #13): keep the de-identified case.
        // Best effort: a failed save never blocks the result.
        // the made-up sample student is never stored: it would only fill the dataset with copies of one fake record
        if (hasStoreConsent() && !isSample) void sendCase(buildCasePayload(profile, g, readResponse(state.response).strategies, (x) => x.graduationTermClaim ?? null, { lang })).catch(() => undefined)
      } catch (e) {
        const err = e instanceof ApiError ? e : new ApiError('unavailable', String(e))
        if (err.kind === 'aborted') return
        showPlans(extra)
        setError({ scope: 'analyze', kind: err.kind })
      } finally {
        setBusy(null)
        abort.current = null
      }
    },
    [profile, isSample, quick, nextTerm, lang, preset, termCaps, adopt, showPlans],
  )

  /** Puts the AI document's schedule on the plan board as its own card and opens it. */
  const adoptDoc = useCallback((next: DocState, plan: Strategy) => {
    setDoc(next)
    setStrategies((prev) => [...prev.filter((x) => x.id !== AI_PLAN_ID), plan])
    setSelectedId(AI_PLAN_ID)
    setProvider(next.provider || null)
  }, [])

  const runStrategy = useCallback(
    async (extra: string) => {
      if (!profile) return
      // the code plans first: the student sees them at once and they stay if the AI call fails
      showPlans(extra)
      const g = toGoalText(quick, nextTerm, lang, extra)
      const ctl = new AbortController()
      abort.current = ctl
      setBusy({ kind: 'analyze', phase: 'wait', startedAt: Date.now() })
      try {
        const out = await runStrategyDoc(profile, g, apiTransport(ctl.signal), {
          lang,
          preset,
          termCaps,
          life: quick.life,
          plan: preferredPlan(quick),
          onCall: (k) => setBusy((b) => (b ? { ...b, phase: k === 'repair' ? 'check' : 'wait' } : b)),
        })
        if (ctl.signal.aborted) return
        if (!out.ok) {
          if (out.error === 'aborted') return
          setError({ scope: 'analyze', kind: out.error as api.ApiErrorKind })
          return
        }
        adoptDoc({ doc: out.doc, issues: out.check.issues, repaired: out.repaired, provider: out.provider, asked: [] }, readStrategy(out.check.strategy, 0)!)
      } catch (e) {
        const err = e instanceof ApiError ? e : new ApiError('unavailable', String(e))
        if (err.kind !== 'aborted') setError({ scope: 'analyze', kind: err.kind })
      } finally {
        setBusy(null)
        abort.current = null
      }
    },
    [profile, quick, nextTerm, lang, preset, termCaps, showPlans, adoptDoc],
  )

  const askDoc = useCallback(
    async (question: string) => {
      const q = question.trim()
      if (!profile || !doc || !q) return
      const g = toGoalText(quick, nextTerm, lang, goalExtra)
      const ctl = new AbortController()
      abort.current = ctl
      setError(null)
      setBusy({ kind: 'revise', phase: 'wait', startedAt: Date.now() })
      try {
        const out = await runStrategyDoc(profile, g, apiTransport(ctl.signal), { lang, preset, termCaps, life: quick.life, plan: preferredPlan(quick), previous: trimDoc(doc.doc), question: q, onCall: (k) => setBusy((b) => (b ? { ...b, phase: k === 'repair' ? 'check' : 'wait' } : b)) })
        if (ctl.signal.aborted) return
        if (!out.ok) {
          if (out.error !== 'aborted') setError({ scope: 'revise', kind: out.error as api.ApiErrorKind })
          return
        }
        adoptDoc({ doc: out.doc, issues: out.check.issues, repaired: out.repaired, provider: out.provider, asked: [...doc.asked, q].slice(-10) }, readStrategy(out.check.strategy, 0)!)
      } catch (e) {
        const err = e instanceof ApiError ? e : new ApiError('unavailable', String(e))
        if (err.kind !== 'aborted') setError({ scope: 'revise', kind: err.kind })
      } finally {
        setBusy(null)
        abort.current = null
      }
    },
    [profile, doc, quick, nextTerm, lang, goalExtra, preset, termCaps, adoptDoc],
  )

  const runAnalyze = useCallback(
    async (g: string) => {
      if (!profile) return
      const ctl = new AbortController()
      abort.current = ctl
      setError(null)
      setGoalState(g)
      setBusy({ kind: 'analyze', phase: 'prepare', startedAt: Date.now() })
      try {
        await new Promise((r) => setTimeout(r, 120))
        // the service length from the goal form (only when the goal mentions the military and states no length itself)
        const military = MILITARY_WORDS.test(g) && militaryTermsFrom(g) === null && militaryTerms ? militaryTerms : undefined
        const result = await runAnalysis(profile, military ? `${g}\n${t('mil.line', { n: military })}` : g, apiTransport(ctl.signal), {
          lang,
          militaryTerms: military,
          onCall: () => setBusy((b) => (b ? { ...b, phase: 'wait' } : b)),
        })
        if (ctl.signal.aborted) return
        if (!result.ok) {
          if (result.error === 'aborted') return
          finishWithBaseline(g, { scope: 'analyze', kind: result.error as api.ApiErrorKind })
          return
        }
        setBusy((b) => (b ? { ...b, phase: 'check' } : b))
        const { state } = result
        const provider = (state.repaired ? state.repairMeta?.provider : undefined) || state.meta.provider || undefined
        const parsed = readResponse(state.response)
        const valid = state.validation.strategies.filter((plan) => !plan.issues.some((issue) => issue.severity === 'error'))
        if (!valid.some((plan) => plan.strategy.id === parsed.analysis.recommendedId)) {
          parsed.analysis.recommendedId = undefined
          parsed.analysis.recommendWhy = undefined
        }
        setStrategies(parsed.strategies)
        setSelectedId(parsed.analysis.recommendedId ?? valid[0]?.strategy.id ?? parsed.strategies[0]?.id ?? null)
        setAnalysis(parsed.analysis)
        setConstraints(state.constraints)
        setProvider(provider ?? null)
        setHistory([])
        setLastChange(null)
        undoStack.current = []
        setUndoCount(0)
        setStage('workspace')
        window.scrollTo?.(0, 0)
      } catch (e) {
        const err = e instanceof ApiError ? e : new ApiError('unavailable', String(e))
        if (err.kind === 'aborted') return
        finishWithBaseline(g, { scope: 'analyze', kind: err.kind })
      } finally {
        setBusy(null)
        abort.current = null
      }
    },
    [profile, lang, t, militaryTerms, finishWithBaseline],
  )

  const select = useCallback((id: string) => setSelectedId(id), [])

  const edit = useCallback(
    (id: string, fn: (s: Strategy) => Strategy | null, label: string) => {
      if (!profile) return
      const cur = strategies.find((s) => s.id === id)
      if (!cur) return
      const next = fn(cur)
      if (!next || next === cur) return
      const before = evals.get(id) ?? evaluate(profile, cur, prereqs)
      const after = evaluate(profile, next, prereqs)
      pushUndo(strategies, selectedId, lastChange)
      setStrategies(strategies.map((s) => (s.id === id ? next : s)))
      setLastChange({
        by: 'user',
        strategyId: id,
        label,
        before: { grad: before.gradTerm, credits: before.credits },
        after: { grad: after.gradTerm, credits: after.credits },
      })
    },
    [profile, strategies, evals, prereqs, selectedId, lastChange, pushUndo],
  )

  const sendRevise = useCallback(
    async (message: string) => {
      const target = strategies.find((plan) => plan.id === selectedId) ?? strategies[0]
      if (!profile || !message.trim() || !target) return
      const ctl = new AbortController()
      abort.current = ctl
      setError(null)
      setBusy({ kind: 'revise', phase: 'wait', startedAt: Date.now() })
      setHistory((h) => [...h, { role: 'user', text: message.trim(), at: Date.now() }])
      try {
        // same pipeline as the first analysis: restore the state from what is on screen, then revise, validate, repair, complete, verify
        const request = cleanForAi(message, profile.pii, 1500)
        const military = militaryTerms ?? undefined
        const prev = restoreState(profile, goal || message, [toAiStrategy(target)], { lang, constraints: constraints ?? undefined, militaryTerms: military })
        const res = await runRevision(profile, prev, request, apiTransport(ctl.signal), { targetId: target.id, militaryTerms: military })
        if (ctl.signal.aborted) return
        if (!res.ok) {
          if (res.error === 'aborted') return
          const kinds: api.ApiErrorKind[] = ['quota', 'unavailable', 'network', 'timeout', 'invalid', 'input']
          const kind = kinds.find((k) => k === res.error) ?? (/rate|quota|429/i.test(res.error) ? 'quota' : 'unavailable')
          setError({ scope: 'revise', kind })
          return
        }
        const parsed = readResponse(res.state.response)
        const revised = parsed.strategies.find((plan) => plan.id === target.id)
        if (!revised) throw new ApiError('invalid', 'selected strategy missing')
        const before = evals.get(target.id) ?? evaluate(profile, target, prereqs)
        const after = evaluate(profile, revised, prereqs)
        const diff = res.diffs.find((d) => d.strategyId === target.id)
        const courses = diff ? courseDiff(diff) : undefined
        const unchanged = !!courses && courseDiffCount(courses) === 0 && before.gradTerm === after.gradTerm && before.credits === after.credits
        const checked = [t('rev.validated', { n: after.errors }), res.state.repairRounds > 0 ? t('rev.repaired', { n: res.state.repairRounds }) : ''].filter(Boolean).join(' · ')
        const asked = [...new Set(message.match(/\b(?:Spring|Summer|Fall) \d{4}\b/gi) ?? [])].map((x) => x.replace(/^./, (c) => c.toUpperCase()))
        const keptLeave = asked.filter((term) => res.state.constraints.leaveTerms.includes(term) && revised.semesters.find((m) => m.term === term)?.kind === 'leave')
        const kept = keptLeave.map((term) => t('rev.leaveKept', { term })).join(' ')
        const said = parsed.analysis.understanding || parsed.changes.map((c) => c.after).filter(Boolean).join(' / ')
        if (!unchanged) {
          pushUndo(strategies, selectedId, lastChange)
          setStrategies(strategies.map((plan) => (plan.id === target.id ? revised : plan)))
          setLastChange({
            by: 'ai',
            strategyId: target.id,
            label: parsed.changes.find((change) => change.strategyId === target.id)?.after ?? '',
            before: { grad: before.gradTerm, credits: before.credits },
            after: { grad: after.gradTerm, credits: after.credits },
            ...(courses ? { courses } : {}),
            errors: after.errors,
          })
          setConstraints(res.state.constraints)
          if (parsed.analysis.nextActions.length || parsed.analysis.advisorQuestions.length) {
            setAnalysis((a) => (a ? { ...a, nextActions: parsed.analysis.nextActions.length ? parsed.analysis.nextActions : a.nextActions, advisorQuestions: parsed.analysis.advisorQuestions.length ? parsed.analysis.advisorQuestions : a.advisorQuestions } : a))
          }
        }
        setProvider((p) => res.state.meta.provider || p)
        setHistory((h) => [...h, { role: 'ai', text: [said, kept, unchanged ? t('rev.noChange') : '', checked].filter(Boolean).join(' · '), at: Date.now() }])
      } catch (e) {
        const err = e instanceof ApiError ? e : new ApiError('unavailable', String(e))
        if (err.kind !== 'aborted') setError({ scope: 'revise', kind: err.kind })
      } finally {
        setBusy(null)
        abort.current = null
      }
    },
    [profile, strategies, goal, lang, t, evals, prereqs, selectedId, lastChange, constraints, militaryTerms, pushUndo],
  )

  const undo = useCallback(() => {
    const prev = undoStack.current.pop()
    if (!prev) return
    setUndoCount(undoStack.current.length)
    setStrategies(prev.strategies)
    setSelectedId(prev.selectedId)
    setLastChange(prev.lastChange)
  }, [])

  const dismissError = useCallback(() => setError(null), [])

  const clearAll = useCallback(() => {
    abort.current?.abort()
    try {
      localStorage.removeItem(KEY)
    } catch {
      /* ignore */
    }
    clearConsent()
    api.clearAdviseCache()
    reset()
    setProfileState(null)
    setIsSample(false)
    setGoalState('')
    setDocs([])
    setHasSaved(false)
    setStage('landing')
  }, [reset])

  const value: Store = {
    lang,
    t,
    stage,
    profile,
    isSample,
    goal,
    strategies,
    selectedId: selected?.id ?? null,
    analysis,
    provider,
    history,
    lastChange,
    busy,
    error,
    docs,
    canUndo: undoCount > 0,
    hasSaved,
    militaryTerms,
    quick,
    branches,
    doc,
    runStrategy,
    askDoc,
    calendar,
    waitAlts,
    goalExtra,
    setGoalExtra,
    nextTerm,
    preview,
    prereqs,
    baseline,
    baselineEval,
    evals,
    localFindings,
    setLang,
    go,
    loadFiles,
    loadSample,
    manualProfile,
    setProfile,
    setGoal,
    setMilitaryTerms,
    runAnalyze,
    showBaseline,
    setQuick,
    exportFile,
    importFile,
    goalFor,
    showPlans,
    runAdvise,
    cancel,
    select,
    edit,
    sendRevise,
    undo,
    dismissError,
    clearAll,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
