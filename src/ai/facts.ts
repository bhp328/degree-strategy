/**
 * Structured facts code computed, handed to the one AI advice call (/api/advise) so the counselor reasons over the
 * same branches, chains and dates the student sees: grade branches with GPA, prerequisite chains of planned courses,
 * when 45 upper-level credits are reached, the dated decision calendar and ordered waitlist backups.
 * English, one fact per line, no personal data (codes, terms, numbers only).
 */
import { computeStanding, isUpperLevel, type PrereqExpr } from '../lib/engine.ts'
import type { AcademicProfile } from '../lib/types.ts'
import { decisionCalendar } from '../plan/calendar.ts'
import { waitlistAlternatives } from '../plan/masonCore.ts'
import { gradeBranches } from './branches.ts'
import { prereqMapFor, resolveProgram } from './knowledge.ts'
import { codePlans, type V2Options } from './pipelineV2.ts'
import { prereqText } from './prereqs.ts'

const MAX = 40
const cut = (s: string): string => (s.length > 230 ? `${s.slice(0, 229)}…` : s)

/** `plan`: the policy id of the plan the student's answers point to (facts follow that plan; default the first). */
export function adviceFacts(profile: AcademicProfile, goal: string, opts: V2Options & { plan?: string } = {}, today?: string): string[] {
  const out: string[] = []
  let r: ReturnType<typeof codePlans>
  try {
    r = codePlans(profile, goal, opts)
  } catch {
    return []
  }
  const programId = resolveProgram(profile.student)?.id
  const prereqs = prereqMapFor(programId).map
  const st = computeStanding(profile.attempts)
  const upperNow = st.upperLevelCredits + profile.attempts.filter((a) => a.status === 'in_progress' && isUpperLevel(a.code)).reduce((n, a) => n + (a.credits ?? 0), 0)
  const first = r.candidates.find((c) => c.policy === opts.plan) ?? r.candidates[0]

  // 1. grade branches (computed by re-running the plans with each grade)
  let gate: { code: string; minGrade: string; unlocks: string } | null = null
  try {
    const branches = gradeBranches(profile, goal, opts, first?.strategy.name)
    for (const b of branches) {
      gate ??= { code: b.code, minGrade: b.minGrade, unlocks: b.gates[0] ?? '' }
      // group grades with the same outcome: "A..C: GPA 3.77-3.51, plan as is, graduate Spring 2031"
      const groups: (typeof b.rows)[] = []
      for (const x of b.rows) {
        const g = groups[groups.length - 1]
        const y = g?.[0]
        if (g && y && y.action === x.action && y.graduationTerm === x.graduationTerm) g.push(x)
        else groups.push([x])
      }
      const rows = groups.map((g) => {
        const a = g[0]!
        const z = g[g.length - 1]!
        const gpa = g.length > 1 ? `${a.gpa.toFixed(2)}-${z.gpa.toFixed(2)}` : a.gpa.toFixed(2)
        return `${g.length > 1 ? `${a.grade}..${z.grade}` : a.grade}: GPA ${gpa}, ${a.action}, graduate ${a.graduationTerm ?? '?'}${a.later ? ` (+${a.later} term)` : ''}`
      })
      out.push(cut(`GRADE BRANCH ${b.code} (in progress; ${b.gates.join(', ')} needs ${b.minGrade} or better): ${rows.join(' | ')}`))
    }
    if (branches[0]) out.push(`GRADE BRANCH NOTE: GPA assumes other in-progress courses at ${branches[0].othersAt.toFixed(2)}; a retake replaces the grade in GPA (policy repeat-policy).`)
  } catch {
    /* branches are optional */
  }

  // 2. per plan: when 45 upper-level credits are reached
  for (const c of r.candidates) {
    let up = upperNow
    let at: string | null = null
    for (const m of c.strategy.semesters) {
      up += m.courses.filter((x) => isUpperLevel(x.code)).reduce((n, x) => n + x.credits, 0)
      if (!at && up >= 45) at = m.term
    }
    out.push(`UPPER 45 (${c.strategy.name}): reached in ${at ?? 'not reached'}; graduation ${c.metrics.graduationTerm}`)
  }

  // 3. prerequisite chains of courses planned in the first plan (required minimum grades)
  if (first) {
    let n = 0
    for (const m of first.strategy.semesters) {
      for (const c of m.courses) {
        const e = prereqs[c.code] as PrereqExpr | undefined
        if (!e || n >= 10) continue
        n++
        out.push(cut(`CHAIN ${c.code} (${m.term}, ${first.strategy.name}) <- ${prereqText(e, false)}`))
      }
    }
  }

  // 4. waitlist backups in order (same requirement, on the next term's official Songdo list)
  const wl = r.constraints.waitlisted ?? []
  if (wl.length && first) {
    const exclude = new Set([...profile.attempts.map((a) => a.code), ...first.strategy.semesters.flatMap((m) => m.courses.map((c) => c.code)), ...wl])
    for (const code of wl) {
      const alts = waitlistAlternatives(code, r.nextTerm, exclude)
      if (alts.length) out.push(cut(`WAITLIST ${code} (not an enrolled seat): backups in order ${alts.map((a) => a.code).join(' > ')}; same requirement ${alts[0]!.cats.join('/')}${alts[0]!.atSongdo ? `, on the ${r.nextTerm} Songdo section list` : ''}; check time clashes and the 18-credit max`))
    }
  }

  // 5. dated decision calendar
  if (first) {
    const cal = decisionCalendar({
      today: today ?? new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10),
      lang: 'en',
      nextTerm: r.nextTerm,
      semesters: first.strategy.semesters,
      gradTerm: first.metrics.graduationTerm,
      gpa: st.gpa,
      earned: st.earnedCredits,
      inProgress: st.inProgressCredits,
      mkStudent: /korea/i.test(profile.student.campus ?? ''),
      military: !!r.constraints.leaveTerms?.length && /군|military|army|입대|enlist/i.test(goal),
      waitlisted: wl,
      gate,
    })
    for (const x of cal) out.push(cut(`DATE ${x.date ?? x.when}: ${x.what}${x.why ? ` (${x.why})` : ''}`))
  }

  return out.slice(0, MAX)
}
