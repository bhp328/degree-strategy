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
import type { LifeContext } from './life.ts'

const MAX = 40
const cut = (s: string): string => (s.length > 230 ? `${s.slice(0, 229)}…` : s)

/** `plan`: the policy id of the plan the student's answers point to (facts follow that plan; default the first). */
export function adviceFacts(profile: AcademicProfile, goal: string, opts: V2Options & { plan?: string; life?: LifeContext } = {}, today?: string): string[] {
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
  const day = today ?? new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)
  const mk = /korea/i.test(profile.student.campus ?? '')
  if (first && opts.plan) out.push(`PREFERRED PLAN (from the student's answers): "${first.strategy.name}"; the facts below follow it`)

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
      today: day,
      lang: 'en',
      nextTerm: r.nextTerm,
      semesters: first.strategy.semesters,
      gradTerm: first.metrics.graduationTerm,
      gpa: st.gpa,
      earned: st.earnedCredits,
      inProgress: st.inProgressCredits,
      mkStudent: mk,
      military: !!r.constraints.leaveTerms?.length && /군|military|army|입대|enlist/i.test(goal),
      waitlisted: wl,
      gate,
    })
    for (const x of cal) out.push(cut(`DATE ${x.date ?? x.when}: ${x.what}${x.why ? ` (${x.why})` : ''}`))
  }

  // 6. policy facts the plan runs into: Fairfax entry gate, CPT, Dean's Merit (official rules, "confirm")
  if (first && mk) {
    const sems = first.strategy.semesters
    const iFx = sems.findIndex((m) => /fairfax/i.test(m.campus ?? '') && m.kind === 'study')
    if (iFx >= 0) {
      const past = new Set(profile.attempts.filter((a) => a.term && !/summer/i.test(a.term)).map((a) => a.term)).size
      const n = past + sems.slice(0, iFx).filter((m) => m.kind === 'study' && /spring|fall/i.test(m.term)).length
      out.push(cut(`FAIRFAX GATE (policy, confirm with advisor): before ${sems[iFx]!.term} finish every course of semesters 1-5 (6-7 plan) or 1-6 (7-8 plan) of the four-year plan, cumulative GPA 2.0+. This plan has ${n} regular Songdo terms by then${n < 5 ? ' (fewer than 5: confirm the gate is met; summer courses can count)' : ''}`))
    }
    const wantsCpt = opts.life?.usIntern === 'yes' || opts.life?.usIntern === 'maybe' || /\bcpt\b|미국\s*인턴|us internship/i.test(goal)
    if (wantsCpt) {
      const k = sems.filter((m) => /fairfax/i.test(m.campus ?? '') && m.kind === 'study' && /spring|fall/i.test(m.term)).length
      out.push(cut(`CPT RULE (OIPS policy, confirm): F-1 CPT needs 2 full-time regular semesters in the US first (Songdo, summer, online do not count). This plan has ${k} regular Fairfax terms ending in graduation, so ${k >= 3 ? 'CPT is possible from the 3rd' : 'no CPT during study; options: a 3rd Fairfax term (extra tuition, later graduation) or post-graduation OPT (confirm with OIPS)'}`))
    }
    const credits = st.earnedCredits + st.inProgressCredits
    const ok = st.gpa !== null && st.gpa >= 3.5 && credits >= 30
    const open = day <= '2026-12-13'
    out.push(cut(`SCHOLARSHIP Dean's Merit (Mason Korea, confirm with Financial Aid): $2,000/term, GPA 3.50+, 30+ credits, full-time${open ? ', apply by 2026-12-13 23:55 KST' : ''}. Now GPA ${st.gpa?.toFixed(2) ?? '?'}, ${credits} cr incl. in progress: ${ok ? 'can apply' : 'not eligible now; reach 3.50 for the next cycle'}. Fairfax Patriot Access $3,000/term is conditional`))
  }

  // 7. what each planned course fills (so prose never guesses a requirement)
  if (first) {
    const fills = first.strategy.semesters.flatMap((m) => m.courses.filter((c) => c.source !== 'code-fill').map((c) => `${c.code}=${c.satisfies?.[0]?.replace(/ with CDS 101.*$/, '').replace(/\s*\(.*$/, '').slice(0, 30) ?? (isUpperLevel(c.code) ? '300+ elective (confirm)' : 'confirm')}`))
    let line = ''
    for (const f of fills) {
      if (line && line.length + f.length > 220) {
        out.push(`FILLS ${line}`)
        line = ''
      }
      line = line ? `${line}; ${f}` : f
    }
    if (line) out.push(`FILLS ${line}`)
  }

  return out.slice(0, MAX)
}
