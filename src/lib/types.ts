/**
 * Major-agnostic academic profile. Built from a GMU Unofficial Transcript and/or a
 * Stellic Degree Audit. Nothing in here may hardcode a particular major's rules.
 */

export type AttemptStatus = 'completed' | 'in_progress' | 'transfer' | 'test'

export interface CourseAttempt {
  /** Normalised "SUBJ 123" (upper case, single space). */
  code: string
  title: string
  /** Normalised "Spring 2026" | "Summer 2026" | "Fall 2026"; '' when unknown (transfer/test often). */
  term: string
  credits: number
  /** Letter grade as printed (A+, B-, W, T...). null while in progress / unknown. */
  grade: string | null
  status: AttemptStatus
  /** Raw repeat column of the transcript: 'E' (excluded from GPA) | 'I' (included) | other raw value. */
  repeatFlag?: string
  /** Quality points printed on the transcript row (credits x grade value). */
  qualityPoints?: number
  /** Level column (UG, GR...). */
  level?: string
}

export interface HoursTotals {
  attemptHours: number
  passedHours: number
  earnedHours: number
  gpaHours: number
  qualityPoints: number
  gpa: number
}

export interface TranscriptTotals {
  institution?: HoursTotals
  transfer?: HoursTotals
  overall?: HoursTotals
}

export type RequirementStatus = 'complete' | 'in_progress' | 'incomplete' | 'unknown'
export type AppliedState = 'taken' | 'in_progress' | 'registered' | 'planned' | 'transfer' | 'unknown'

export interface AppliedCourse {
  code: string
  title?: string
  term: string
  grade: string | null
  credits: number
  state: AppliedState
}

/** Parsed form of a "Take at least N ... that match ..." rule. */
export interface StillNeededOption {
  /** "atLeast" = must still take; "atMost" = cap, not a need. */
  mode: 'atLeast' | 'atMost'
  quantity: number
  unit: 'courses' | 'credits'
  /** Explicit course codes (e.g. "1 of: X 101, Y 202"). */
  codes: string[]
  /** Patterns such as "CDS 3XX/4XX" or "** 3~ to ** 6~". */
  patterns: string[]
  /** Attribute descriptions such as "Arts [UFA]". */
  attributes: string[]
  /** Original rule text (first line + option lines). */
  text: string
}

export interface StillNeeded {
  /** Free text, de-duplicated rule lines for this block. */
  text: string
  options: StillNeededOption[]
}

export interface RequirementBlock {
  id: string
  title: string
  kind: 'degree' | 'major' | 'minor' | 'certificate' | 'core' | 'section'
  /** Program code in brackets, e.g. "BS-XYZ" (only for programs). */
  code?: string
  status: RequirementStatus
  creditsRequired?: number
  creditsApplied?: number
  /** Leading badge number printed by Stellic (remaining items), if any. */
  remaining?: number
  /** Program GPA printed for this block (PGPA). */
  pgpa?: number
  courses: AppliedCourse[]
  /** Every "Take at least/most ..." rule printed under this block (satisfied or not). */
  rules: StillNeededOption[]
  /** Rules that are not yet satisfied (empty when the block is complete). */
  stillNeeded: StillNeeded
  /** "Following courses will not count" items (raw). */
  notCounted: string[]
  /** Unrecognised or informational lines kept verbatim. */
  rawLines: string[]
  children: RequirementBlock[]
}

export interface StudentInfo {
  program: string[]
  majors: string[]
  minors: string[]
  /** Programs shown only as "Only available in Planned View" (not declared). */
  plannedPrograms?: string[]
  catalogYear?: string
  campus?: string
  classStanding?: string
  college?: string
  degree?: string
}

export interface ParseWarning {
  source: 'transcript' | 'audit' | 'pdf'
  message: string
}

/** Data that identifies the person. Kept local; NEVER sent to any AI call. */
export interface PiiBag {
  names: string[]
  gNumbers: string[]
  emails: string[]
  advisors: string[]
}

export interface AuditProgress {
  taken?: number
  registered?: number
  remaining?: number
  milestonesTaken?: number
  milestonesRemaining?: number
  cgpa?: number
}

export interface AcademicProfile {
  student: StudentInfo
  attempts: CourseAttempt[]
  transcriptTotals?: TranscriptTotals
  requirements: RequirementBlock[]
  auditProgress?: AuditProgress
  /** Exceptions / waivers / substitutions mentioned in the audit (raw text). */
  exceptions: string[]
  warnings: ParseWarning[]
  sources: { transcript?: boolean; audit?: boolean }
  pii: PiiBag
}

export function emptyProfile(): AcademicProfile {
  return {
    student: { program: [], majors: [], minors: [] },
    attempts: [],
    requirements: [],
    exceptions: [],
    warnings: [],
    sources: {},
    pii: { names: [], gNumbers: [], emails: [], advisors: [] },
  }
}
