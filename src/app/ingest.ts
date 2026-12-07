import { extractPdfText, PdfError } from '../lib/pdf'
import type { PdfErrorCode } from '../lib/pdf'
import { buildProfile } from '../lib/profile'
import { verifyAgainstTranscript } from '../lib/engine'
import { parseAudit } from '../lib/parseAudit'
import { parseTranscript } from '../lib/parseTranscript'
import type { AcademicProfile } from '../lib/types'

export type DocKind = 'transcript' | 'audit'
export interface DocResult {
  name: string
  kind?: DocKind
  error?: PdfErrorCode | 'unrecognized' | 'different-student'
}

/** Imported academic data can be combined without retaining extracted PDF text. */
export function mergeImportedProfiles(previous: AcademicProfile, incoming: AcademicProfile): AcademicProfile | null {
  const oldIds = previous.pii.gNumbers.map((id) => id.toUpperCase())
  const newIds = incoming.pii.gNumbers.map((id) => id.toUpperCase())
  if (oldIds.length && newIds.length && !newIds.some((id) => oldIds.includes(id))) return null
  const transcript = incoming.sources.transcript ? incoming : previous
  const audit = incoming.sources.audit ? incoming : previous
  const newest = incoming.sources.audit ? audit : transcript
  const uniq = (a: string[], b: string[]) => [...new Set([...a, ...b])]
  return {
    ...newest,
    student: {
      ...previous.student, ...incoming.student,
      program: uniq(audit.student.program, transcript.student.program),
      majors: uniq(audit.student.majors, transcript.student.majors),
      minors: uniq(audit.student.minors, transcript.student.minors),
      catalogYear: audit.student.catalogYear ?? transcript.student.catalogYear,
      campus: audit.student.campus ?? transcript.student.campus,
    },
    attempts: transcript.sources.transcript ? transcript.attempts : audit.attempts,
    transcriptTotals: transcript.transcriptTotals,
    requirements: audit.requirements,
    auditProgress: audit.auditProgress,
    exceptions: audit.exceptions,
    warnings: [...transcript.warnings.filter((w) => w.source === 'transcript'), ...audit.warnings.filter((w) => w.source === 'audit')],
    sources: { ...previous.sources, ...incoming.sources },
    pii: {
      names: uniq(previous.pii.names, incoming.pii.names),
      gNumbers: uniq(previous.pii.gNumbers, incoming.pii.gNumbers),
      emails: uniq(previous.pii.emails, incoming.pii.emails),
      advisors: uniq(previous.pii.advisors, incoming.pii.advisors),
    },
  }
}

export function detectKind(text: string): DocKind | null {
  const isAudit = /Degree Audit|stellic|Courses Progress/i.test(text)
  const isTranscript = /Unofficial Academic Transcript|TRANSCRIPT TOTALS|INSTITUTION CREDIT/i.test(text)
  if (isAudit && !isTranscript) return 'audit'
  if (isTranscript && !isAudit) return 'transcript'
  if (isAudit && isTranscript) return /Degree Audit/i.test(text.slice(0, 600)) ? 'audit' : 'transcript'
  if (parseTranscript(text).recognized) return 'transcript'
  if (parseAudit(text).recognized) return 'audit'
  return null
}

export async function ingestFiles(files: File[], gpaWarn: (a: string, b: string) => string, previous?: AcademicProfile): Promise<{ profile: AcademicProfile | null; docs: DocResult[] }> {
  const docs: DocResult[] = []
  let profile = previous
  let imported = false
  for (const f of files) {
    try {
      const r = await extractPdfText(f)
      const kind = detectKind(r.text)
      if (!kind) {
        docs.push({ name: f.name, error: 'unrecognized' })
        continue
      }
      const candidate = buildProfile(kind === 'transcript' ? { transcriptText: r.text } : { auditText: r.text })
      if (!candidate.sources[kind]) {
        docs.push({ name: f.name, error: 'unrecognized' })
        continue
      }
      const merged = profile ? mergeImportedProfiles(profile, candidate) : candidate
      if (!merged) {
        docs.push({ name: f.name, error: 'different-student' })
        continue
      }
      profile = merged
      imported = true
      docs.push({ name: f.name, kind })
    } catch (e) {
      docs.push({ name: f.name, error: e instanceof PdfError ? e.code : 'read-failed' })
    }
  }
  if (!imported || !profile) return { profile: null, docs }
  const v = verifyAgainstTranscript(profile)
  if (v.gpaMatches === false && v.computedGpa !== null && v.reportedGpa !== null) {
    profile.warnings.push({ source: 'transcript', message: gpaWarn(v.computedGpa.toFixed(2), v.reportedGpa.toFixed(2)) })
  }
  return { profile, docs }
}

/** Loads the synthetic sample student: a typical Mason Korea CDS sophomore (lazy, out of the main bundle). */
export async function sampleProfile(): Promise<AcademicProfile> {
  const fx = await import('../lib/sampleKorea')
  return buildProfile({ transcriptText: fx.SAMPLE_TRANSCRIPT, auditText: fx.SAMPLE_AUDIT })
}
