import { parseAudit } from './parseAudit.ts'
import { parseTranscript } from './parseTranscript.ts'
import { emptyProfile, type AcademicProfile } from './types.ts'
import { pushUnique } from './textUtil.ts'

export interface ProfileInput {
  transcriptText?: string
  auditText?: string
}

/** Parses whichever documents were provided and merges them into one profile. */
export function buildProfile(input: ProfileInput): AcademicProfile {
  const p = emptyProfile()
  const addPii = (src: AcademicProfile['pii']): void => {
    for (const k of ['names', 'gNumbers', 'emails', 'advisors'] as const) for (const v of src[k]) pushUnique(p.pii[k], v)
  }

  if (input.transcriptText !== undefined) {
    const t = parseTranscript(input.transcriptText)
    p.sources.transcript = t.recognized
    p.attempts = t.attempts
    p.transcriptTotals = t.totals
    p.warnings.push(...t.warnings)
    addPii(t.pii)
    for (const x of t.student.program ?? []) pushUnique(p.student.program, x)
    for (const x of t.student.majors ?? []) pushUnique(p.student.majors, x)
    for (const x of t.student.minors ?? []) pushUnique(p.student.minors, x)
    if (t.student.college) p.student.college = t.student.college
    if (t.student.degree) p.student.degree = t.student.degree
    if (t.student.campus) p.student.campus = t.student.campus
    if (t.student.catalogYear) p.student.catalogYear = t.student.catalogYear
  }

  if (input.auditText !== undefined) {
    const a = parseAudit(input.auditText)
    p.sources.audit = a.recognized
    p.requirements = a.requirements
    p.exceptions = a.exceptions
    p.auditProgress = a.progress
    p.warnings.push(...a.warnings)
    addPii(a.pii)
    // audit program names are more specific than the transcript's; keep both (unique)
    for (const x of a.student.program ?? []) pushUnique(p.student.program, x)
    for (const x of a.student.majors ?? []) pushUnique(p.student.majors, x)
    for (const x of a.student.minors ?? []) pushUnique(p.student.minors, x)
    for (const x of a.student.plannedPrograms ?? []) pushUnique((p.student.plannedPrograms ??= []), x)
    if (a.student.catalogYear) p.student.catalogYear = a.student.catalogYear
    if (a.student.campus) p.student.campus = a.student.campus
    if (a.student.classStanding) p.student.classStanding = a.student.classStanding
    if (a.student.degree && !p.student.degree) p.student.degree = a.student.degree

    // courses the audit knows about but the transcript did not (e.g. no transcript uploaded)
    if (!input.transcriptText) p.attempts = attemptsFromAudit(a.requirements)
  }
  return p
}

function attemptsFromAudit(blocks: AcademicProfile['requirements']): AcademicProfile['attempts'] {
  const seen = new Map<string, AcademicProfile['attempts'][number]>()
  const walk = (bs: AcademicProfile['requirements']): void => {
    for (const b of bs) {
      for (const c of b.courses) {
        if (c.state === 'planned' || seen.has(`${c.code}|${c.term}`)) continue
        seen.set(`${c.code}|${c.term}`, {
          code: c.code,
          title: c.title ?? '',
          term: c.term,
          credits: c.credits,
          grade: c.grade,
          status: c.state === 'taken' ? 'completed' : c.state === 'transfer' ? 'transfer' : 'in_progress',
        })
      }
      walk(b.children)
    }
  }
  walk(blocks)
  return [...seen.values()]
}
