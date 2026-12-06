import { completeStrategy } from '../ai/complete'
import { addMilitaryAssumption } from '../ai/annotate'
import { parseGoalConstraints, hasConstraints } from '../ai/constraints'
import type { PrereqMap } from '../lib/engine'
import type { AcademicProfile } from '../lib/types'
import type { Strategy as AiStrategy } from '../ai/schema'
import { studentCampusOf } from '../ai/validate'
import { readStrategy, type Strategy } from './model'
import { startTermFor } from './plan'

/**
 * The "no AI" draft, adapted to the student's goal: leave terms and Fairfax rules parsed from the goal text are
 * applied, overloaded terms are rebalanced and missing credits are filled with labelled slots. No model is involved.
 */
export function baselineForGoal(profile: AcademicProfile, baseline: Strategy, goal: string, lang: 'ko' | 'en', prereqs: PrereqMap, now = new Date()): Strategy {
  const campus = studentCampusOf(profile)
  const constraints = parseGoalConstraints(goal, { asOf: now.toISOString().slice(0, 10), nextTerm: startTermFor(profile, now) })
  const ai: AiStrategy = {
    id: baseline.id,
    name: baseline.name,
    thesis: baseline.thesis ?? '',
    semesters: baseline.semesters.map((m) => ({
      term: m.term,
      kind: m.kind,
      campus: m.kind === 'leave' || m.kind === 'intern' ? 'None' : m.campus === 'Fairfax' || m.campus === 'Songdo' ? m.campus : campus ?? 'Songdo',
      courses: m.courses.map((c) => ({ code: c.code, credits: c.credits, why: c.why ?? '', satisfies: c.satisfies ?? [], ...(c.source ? { source: c.source } : {}) })),
    })),
    pros: baseline.pros,
    cons: baseline.cons,
    risks: baseline.risks,
    graduationTermClaim: '',
  }
  const done = completeStrategy(ai, { profile, constraints, prereqs, studentCampus: campus, lang }).strategy
  const noted = addMilitaryAssumption(constraints, lang, { findings: [], advisorQuestions: [], strategies: [done] }).strategies[0] ?? done
  const read = readStrategy(noted, 0)
  if (!read) return baseline
  const applied = hasConstraints(constraints)
  return {
    ...read,
    id: baseline.id,
    name: baseline.name,
    thesis: applied
      ? lang === 'ko' ? '학점 배분 초안 · 목표 글의 휴학·캠퍼스 요청은 반영했어요. 과목은 직접 골라 주세요' : 'Credit-split draft · leave and campus requests from your goal are applied; pick the courses yourself'
      : baseline.thesis,
    origin: 'baseline',
  }
}
