// Core data types. Every academic fact carries a source and a verification status
// so the UI can separate official rules from observations and assumptions.

export type Season = 'Spring' | 'Summer' | 'Fall'

export interface Term {
  season: Season
  year: number
}

export type Verification =
  | 'official' // stated on an official GMU / Mason Korea page
  | 'observed' // seen in official data (e.g. section listings) but not promised
  | 'inferred' // our reading of official rules; confirm with an advisor
  | 'assumption' // modelling choice with no official basis
  | 'unknown'

export interface Source {
  label: string
  url?: string
  accessed?: string // YYYY-MM-DD
  status: Verification
  note?: string
}

/** Prerequisite expression. A string is a course code. */
export type Prereq =
  | string
  | { all: Prereq[] }
  | { any: Prereq[] }
  | { minCredits: number }
  | { coreq: string } // may be taken in the same term
  | { category: SlotCategory } // any completed slot of this category

export interface Course {
  code: string
  title: string
  credits: number
  prereq?: Prereq
  prereqText?: string
  /** "C or higher" required by the four-year plan. */
  minC?: boolean
  upper: boolean
  source?: Source
}

export type Campus = 'Songdo' | 'Fairfax'
export type PlanVariant = 'ffx67' | 'ffx78'

export type SlotCategory =
  | 'course' // a named course (or one of options)
  | 'extcore' // CDS extended core elective that can be taken in Songdo
  | 'extcore-ffx' // CDS extended core planned in Fairfax
  | 'arts'
  | 'literature'
  | 'social'
  | 'natsci' // natural science non-lab
  | 'global-context'
  | 'scieng' // science or engineering elective (major)
  | 'general' // general elective

/** One line of the official four-year plan. */
export interface PlanSlot {
  id: string
  label: string
  credits: number
  category: SlotCategory
  /** Course codes that satisfy the slot (any one). */
  options?: string[]
  /** Semester number in each official plan variant (1–8). */
  semester: Record<PlanVariant, number>
  fairfaxOnly?: boolean
  minC?: boolean
  upper?: boolean
}

export interface FourYearPlan {
  id: string
  program: string
  catalogYears: string
  slots: PlanSlot[]
  /** Last semester whose courses must be complete before Fairfax, per variant. */
  gateThrough: Record<PlanVariant, number>
  /** Semester numbers spent in Fairfax, per variant. */
  fairfaxSemesters: Record<PlanVariant, [number, number]>
  source: Source
}

export type RecordStatus = 'completed' | 'in-progress'

export interface CourseRecord {
  code: string
  title?: string
  credits: number
  status: RecordStatus
  term?: Term
  grade?: string
  /** Slot category chosen by the student for courses that don't match a named slot. */
  assign?: SlotCategory
  /** Scenario: the student may not pass this in-progress course (needs retake). */
  atRisk?: boolean
}

export interface PlanItem {
  id: string
  label: string
  credits: number
  slotId: string
  category: SlotCategory
  course?: string // set when the item is a specific course
  hint: number // semester number in the official plan
  fairfaxOnly: boolean
  upper: boolean
  gate: boolean
}

export interface PlannedTerm {
  term: Term
  kind: 'study' | 'away'
  campus?: Campus
  semesterNo?: number // enrolled regular-semester count (1-based); summers have none
  reason?: string
  items: PlanItem[]
  credits: number
}

export interface Scenario {
  /** Terms the student is not enrolled, with a reason, keyed by termKey. */
  away: Record<string, string>
  /** Courses (codes) treated as not passed. */
  failed: string[]
  /** Per-term credit cap overrides keyed by termKey. */
  caps: Record<string, number>
  useSummer: boolean
}

export interface StudentProfile {
  firstTerm: Term // first semester at Mason Korea
  variant: PlanVariant
  maxCredits: number // normal semester cap
  summerCredits: number
  birthYear?: number // optional, stays in the browser
}

export interface Warning {
  level: 'risk' | 'info'
  text: string
  sourceId?: string
}

export interface PlanResult {
  terms: PlannedTerm[]
  fairfaxTerms: Term[]
  gateCompleteBy: Term | null
  graduationTerm: Term | null
  unplaced: { item: PlanItem; reason: string }[]
  creditsDone: number
  creditsPlanned: number
  upperLevelPlanned: number
  songdoSemesters: number
  warnings: Warning[]
  remainingGate: PlanItem[]
}
