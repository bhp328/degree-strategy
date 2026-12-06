import { firstUniqueClaim, nearDuplicate, shapeOf } from '../ai/compare'
import type { PlanShape } from '../ai/compare'
import type { TFn } from './i18n'
import type { Claim, Strategy } from './model'
import type { Evaluated } from './plan'

/** What a comparison card shows beyond the graduation term: facts computed from the plan, and what only this plan risks. */
export interface CardFact {
  key: 'summers' | 'peak' | 'avg' | 'last' | 'upper'
  text: string
  /** The value is not the same in every strategy. */
  differs: boolean
}
export interface CardInfo {
  shape: PlanShape
  facts: CardFact[]
  /** First risk (or con) no other strategy repeats. */
  ownRisk?: Claim
  /** When there is no own risk: the first fact that differs from the others. */
  firstDifference?: string
  /** Index of the strategy this one has (nearly) the same term structure as. */
  twinOf?: number
}

const sameAll = <T>(xs: readonly T[]): boolean => xs.every((x) => x === xs[0])

function factsFor(shape: PlanShape, shapes: readonly PlanShape[], t: TFn): CardFact[] {
  const differs = (pick: (s: PlanShape) => string | number | null): boolean => !sameAll(shapes.map(pick))
  const upper = shape.upperTilt
  const out: CardFact[] = [
    { key: 'summers', text: shape.summers ? t('cmp.summers', { n: shape.summers }) : t('cmp.noSummers'), differs: differs((s) => s.summers) },
    { key: 'peak', text: t('cmp.peak', { n: shape.peak }), differs: differs((s) => s.peak) },
    { key: 'avg', text: t('cmp.avg', { n: shape.avg }), differs: differs((s) => Math.round(s.avg)) },
    { key: 'last', text: t('cmp.lastTerm', { n: shape.lastTermCourses }), differs: differs((s) => s.lastTermCourses) },
  ]
  if (upper) out.push({ key: 'upper', text: t(upper === 'back' ? 'cmp.upperBack' : upper === 'front' ? 'cmp.upperFront' : 'cmp.upperEven'), differs: differs((s) => s.upperTilt) })
  return out
}

export function buildCards(strategies: readonly Strategy[], evals: ReadonlyMap<string, Evaluated>, t: TFn): CardInfo[] {
  const shapes = strategies.map((s) => shapeOf(s, evals.get(s.id)?.gradTerm ?? null))
  return strategies.map((s, i) => {
    const shape = shapes[i]!
    const facts = factsFor(shape, shapes, t)
    const others = strategies.filter((_, j) => j !== i)
    const ownRisk = firstUniqueClaim(s.risks, others.map((o) => o.risks)) ?? firstUniqueClaim(s.cons, others.map((o) => [...o.risks, ...o.cons]))
    const firstDifference = ownRisk ? undefined : facts.find((f) => f.differs)?.text
    let twinOf: number | undefined
    for (let j = 0; j < i; j++) {
      if (nearDuplicate(strategies[j]!, s, evals.get(strategies[j]!.id)?.gradTerm ?? null, evals.get(s.id)?.gradTerm ?? null)) {
        twinOf = j
        break
      }
    }
    return { shape, facts, ownRisk, firstDifference, ...(twinOf !== undefined ? { twinOf } : {}) }
  })
}

/**
 * One line for strategies that graduate in the same term: what they trade against each other, computed from the plans
 * ("여름학기 2회 vs 없음 · 부담 3/5 vs 2/5"). Null when the terms differ (the cards already show it) or nothing differs.
 */
export function tradeoffLine(strategies: readonly Strategy[], evals: ReadonlyMap<string, Evaluated>, t: TFn): string | null {
  if (strategies.length < 2) return null
  const grads = strategies.map((s) => evals.get(s.id)?.gradTerm ?? null)
  if (grads.some((g) => !g) || !sameAll(grads)) return null
  const shapes = strategies.map((s, i) => shapeOf(s, grads[i] ?? null))
  const vs = (xs: readonly string[]): string => xs.join(' vs ')
  const parts: string[] = []
  if (!sameAll(shapes.map((s) => s.summers))) parts.push(t('cmp.tradeSummer', { v: vs(shapes.map((s) => (s.summers ? t('cmp.tradeTimes', { n: s.summers }) : t('cmp.tradeNone')))) }))
  const loads = strategies.map((s) => evals.get(s.id)?.load ?? 0)
  if (!sameAll(loads)) parts.push(t('cmp.tradeLoad', { v: vs(loads.map((n) => `${n}/5`)) }))
  if (!sameAll(shapes.map((s) => s.peak))) parts.push(t('cmp.tradePeak', { v: vs(shapes.map((s) => String(s.peak))) }))
  if (parts.length < 2 && !sameAll(shapes.map((s) => s.lastTermCourses))) parts.push(t('cmp.tradeLast', { v: vs(shapes.map((s) => String(s.lastTermCourses))) }))
  if (parts.length === 0) return null
  return `${t('cmp.sameGrad')} · ${parts.slice(0, 3).join(' · ')}`
}
