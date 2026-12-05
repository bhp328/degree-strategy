import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { buildAnalyzeRequest } from '../ai/context'
import { ReviseResponseSchema, StrategyResponseSchema } from '../ai/schema'
import { issueLines, toCompact as compactValidated, validateStrategies } from '../ai/validate'
import { cleanForAi } from '../lib/deidentify'
import { prereqMapFor, resolveProgram } from '../ai/knowledge'
import { computeFindings } from '../lib/findings'
import type { AcademicProfile } from '../lib/types'
import { emptyProfile } from '../lib/types'
import type { PrereqMap } from '../lib/engine'
import * as api from './api'
import { ApiError } from './api'
import type { Lang } from './apiTypes'
import { ingestFiles, sampleProfile } from './ingest'
import type { DocResult } from './ingest'
import { makeT } from './i18n'
import type { TFn } from './i18n'
import { readResponse, toCompact } from './model'
import type { Analysis, Finding, Strategy } from './model'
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
  /* derived */
  prereqs: PrereqMap
  baseline: Strategy | null
  baselineEval: Evaluated | null
  evals: Map<string, Evaluated>
  localFindings: Finding[]
  /* actions */
  setLang(l: Lang): void
  go(stage: Stage): void
  loadFiles(files: File[]): Promise<void>
  loadSample(): Promise<void>
  manualProfile(): void
  setProfile(p: AcademicProfile): void
  setGoal(g: string): void
  runAnalyze(goal: string): Promise<void>
  showBaseline(goal: string): void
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
  const [busy, setBusy] = useState<Busy | null>(null)
  const [error, setError] = useState<AppError | null>(null)
  const [docs, setDocs] = useState<DocResult[]>([])
  const [hasSaved, setHasSaved] = useState(!!saved?.profile)
  const undoStack = useRef<{ strategies: Strategy[]; selectedId: string | null; lastChange: Change | null }[]>([])
  const [undoCount, setUndoCount] = useState(0)
  const abort = useRef<AbortController | null>(null)

  const t = useMemo(() => makeT(lang), [lang])

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  // persistence: everything stays in this browser
  useEffect(() => {
    const id = setTimeout(() => {
      try {
        const data: Saved = { v: 1, lang, stage, profile, isSample, goal, strategies, selectedId, analysis, provider, history: history.slice(-30), lastChange }
        localStorage.setItem(KEY, JSON.stringify(data))
      } catch {
        /* storage full or blocked: the app keeps working in memory */
      }
    }, 250)
    return () => clearTimeout(id)
  }, [lang, stage, profile, isSample, goal, strategies, selectedId, analysis, provider, history, lastChange])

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
  const localFindings = useMemo<Finding[]>(() => {
    if (!profile) return []
    try {
      return computeFindings(profile, { prereqs, lang, plan: selected ? toPlan(selected) : undefined }).map((f) => ({
        id: `local:${f.id}`,
        kind: f.kind,
        title: f.title,
        detail: f.detail,
        basis: f.basis,
        severity: f.severity,
        local: true,
      }))
    } catch {
      return []
    }
  }, [profile, prereqs, lang, selected])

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
    setError(null)
  }, [])

  /* ---------- actions ---------- */
  const setLang = useCallback((l: Lang) => setLangState(l), [])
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
    const p = await sampleProfile()
    setProfileState(p)
    setIsSample(true)
    setHasSaved(true)
    setDocs([])
    reset()
    setGoalState('')
    setStage('profile')
  }, [reset])

  const manualProfile = useCallback(() => {
    setProfileState(emptyProfile())
    setIsSample(false)
    setHasSaved(true)
    reset()
    setStage('profile')
  }, [reset])

  const setGoal = useCallback((g: string) => setGoalState(g), [])

  const cancel = useCallback(() => {
    abort.current?.abort()
  }, [])

  const finishWithBaseline = useCallback(
    (g: string, err: AppError | null) => {
      setGoalState(g)
      setStrategies(baseline ? [baseline] : [])
      setSelectedId(baseline?.id ?? null)
      setAnalysis(null)
      setProvider(null)
      setLastChange(null)
      undoStack.current = []
      setUndoCount(0)
      setError(err)
      setStage('workspace')
    },
    [baseline],
  )

  const showBaseline = useCallback((g: string) => finishWithBaseline(g, null), [finishWithBaseline])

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
        const req = buildAnalyzeRequest(profile, g, { lang })
        setBusy((b) => (b ? { ...b, phase: 'wait' } : b))
        const res = await api.analyze(req, ctl.signal)
        setBusy((b) => (b ? { ...b, phase: 'check' } : b))
        const raw = StrategyResponseSchema.safeParse(res.data)
        if (!raw.success || raw.data.strategies.length === 0) throw new ApiError('invalid', 'no strategies')
        const constraints = { programId: req.context.student.programId, earliestTerm: req.context.standing.nextTerm }
        let result = raw.data
        let validation = validateStrategies(profile, result.strategies, constraints)
        let provider = res.provider
        if (validation.severe.length && !ctl.signal.aborted) {
          setBusy((b) => b ? { ...b, phase: 'wait' } : b)
          try {
            const fix = await api.revise({
              ...req,
              mode: 'repair',
              request: 'Fix the issues while preserving the student constraints and the differences between options.',
              issues: issueLines(validation),
              current: validation.strategies.slice(0, 4).map(compactValidated),
            }, ctl.signal)
            const revised = ReviseResponseSchema.safeParse(fix.data)
            if (revised.success) {
              const updates = revised.data
              const strategies = result.strategies.map((plan) => updates.strategies.find((update) => update.id === plan.id) ?? plan)
              const repaired = validateStrategies(profile, strategies, constraints)
              // A repair must not introduce new hard failures into a previously valid strategy.
              const improves = repaired.severe.length < validation.severe.length
                && repaired.strategies.every((plan, i) => plan.issues.filter((issue) => issue.severity === 'error').length
                  <= (validation.strategies[i]?.issues.filter((issue) => issue.severity === 'error').length ?? 0))
              if (improves) {
                result = { ...result, strategies, recommendation: updates.recommendation }
                validation = repaired
                provider = fix.provider ?? provider
              }
            }
          } catch (e) {
            if (ctl.signal.aborted) throw e
          }
        }
        if (ctl.signal.aborted) return
        const parsed = readResponse(result)
        const valid = validation.strategies.filter((plan) => !plan.issues.some((issue) => issue.severity === 'error'))
        if (!valid.some((plan) => plan.strategy.id === parsed.analysis.recommendedId)) {
          parsed.analysis.recommendedId = undefined
          parsed.analysis.recommendWhy = undefined
        }
        setStrategies(parsed.strategies)
        setSelectedId(parsed.analysis.recommendedId ?? valid[0]?.strategy.id ?? parsed.strategies[0]?.id ?? null)
        setAnalysis(parsed.analysis)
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
    [profile, lang, finishWithBaseline],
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
        const context = buildAnalyzeRequest(profile, goal || message, { lang })
        const res = await api.revise(
          {
            ...context,
            current: [toCompact(target, evals.get(target.id)?.gradTerm ?? null)],
            request: cleanForAi(message, profile.pii, 1500),
            mode: 'user',
          },
          ctl.signal,
        )
        const parsed = readResponse(res.data)
        const revised = parsed.strategies.find((plan) => plan.id === target.id)
        if (!revised) throw new ApiError('invalid', 'selected strategy missing')
        const before = evals.get(target.id) ?? evaluate(profile, target, prereqs)
        const after = evaluate(profile, revised, prereqs)
        pushUndo(strategies, selectedId, lastChange)
        setStrategies(strategies.map((plan) => plan.id === target.id ? revised : plan))
        setProvider((p) => res.provider ?? p)
        setLastChange({
          by: 'ai',
          strategyId: target.id,
          label: parsed.changes.find((change) => change.strategyId === target.id)?.after ?? '',
          before: { grad: before.gradTerm, credits: before.credits },
          after: { grad: after.gradTerm, credits: after.credits },
        })
        const reply = parsed.analysis.understanding || parsed.changes.map((c) => c.after).filter(Boolean).join(' / ')
        setHistory((h) => [...h, { role: 'ai', text: reply || '✓', at: Date.now() }])
      } catch (e) {
        const err = e instanceof ApiError ? e : new ApiError('unavailable', String(e))
        if (err.kind !== 'aborted') setError({ scope: 'revise', kind: err.kind })
      } finally {
        setBusy(null)
        abort.current = null
      }
    },
    [profile, strategies, goal, lang, evals, prereqs, selectedId, lastChange, pushUndo],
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
    runAnalyze,
    showBaseline,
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
