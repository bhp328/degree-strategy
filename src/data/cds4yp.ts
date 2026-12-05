import type { FourYearPlan, PlanSlot, PlanVariant, SlotCategory } from '../engine/types'
import { SOURCES } from './sources'

// Mason Korea CDS Four-Year Plan, catalog year 2024-25 & after (PDF dated 2026-06-25).
// Semester numbers: [Fairfax 6–7 plan, Fairfax 7–8 plan].

function s(
  id: string,
  label: string,
  credits: number,
  category: SlotCategory,
  sem: [number, number],
  extra: Partial<PlanSlot> = {},
): PlanSlot {
  const semester: Record<PlanVariant, number> = { ffx67: sem[0], ffx78: sem[1] }
  return { id, label, credits, category, semester, ...extra }
}

const course = (code: string, credits: number, sem: number, extra: Partial<PlanSlot> = {}) =>
  s(code, code, credits, 'course', [sem, sem], { options: [code], ...extra })

export const CDS_4YP: FourYearPlan = {
  id: 'cds-2024',
  program: 'BS Computational and Data Sciences',
  catalogYears: '2024-25 and later',
  gateThrough: { ffx67: 5, ffx78: 6 },
  fairfaxSemesters: { ffx67: [6, 7], ffx78: [7, 8] },
  source: SOURCES.fourYearPlan,
  slots: [
    // Semester 1
    course('MATH 113', 4, 1, { minC: true }),
    course('CDS 101', 3, 1),
    course('CDS 102', 1, 1),
    s('ge-1', 'General elective', 3, 'general', [1, 1]),
    s('writing-1', 'ENGH 100 or 101', 3, 'course', [1, 1], { options: ['ENGH 101', 'ENGH 100'], minC: true }),
    // Semester 2
    course('MATH 114', 4, 2, { minC: true }),
    course('CDS 130', 3, 2),
    course('HIST 125', 3, 2),
    s('social', 'Social & behavioral science', 3, 'social', [2, 2]),
    course('COMM 101', 3, 2),
    // Semester 3
    course('STAT 250', 3, 3, { minC: true }),
    course('CDS 230', 3, 3, { minC: true }),
    s('arts', 'Arts', 3, 'arts', [3, 3]),
    s('literature', 'Literature', 3, 'literature', [3, 3]),
    s('ext-2', 'CDS extended core 2', 3, 'extcore', [3, 3]),
    // Semester 4
    s('math-4', 'MATH 125 or MATH 203', 3, 'course', [4, 4], { options: ['MATH 125', 'MATH 203'] }),
    course('STAT 350', 3, 4),
    course('CDS 303', 3, 4, { upper: true }),
    course('CDS 151', 1, 4),
    s('natsci', 'Natural science (non-lab)', 3, 'natsci', [4, 4]),
    s('ge-4', 'General elective', 3, 'general', [4, 4]),
    // Semester 5
    course('CDS 301', 3, 5, { upper: true }),
    course('CDS 302', 3, 5, { upper: true }),
    s('ext-3', 'CDS extended core 3', 3, 'extcore', [5, 5]),
    course('ENGH 302', 3, 5, { minC: true, upper: true }),
    s('ge-5', 'General elective', 3, 'general', [5, 5]),
    // First Fairfax semester (6 in the 6–7 plan, 7 in the 7–8 plan)
    s('ext-4', 'CDS extended core 4', 3, 'extcore-ffx', [6, 7], { fairfaxOnly: true, upper: true }),
    s('ext-5', 'CDS extended core 5', 3, 'extcore-ffx', [6, 7], { fairfaxOnly: true, upper: true }),
    s('ext-6', 'CDS extended core 6', 3, 'extcore-ffx', [6, 7], { fairfaxOnly: true, upper: true }),
    s('scieng-1', 'Science or engineering 1', 3, 'scieng', [6, 7]),
    s('ge-6', 'General elective', 3, 'general', [6, 7]),
    // Second Fairfax semester
    s('ext-7', 'CDS extended core 7', 3, 'extcore-ffx', [7, 8], { fairfaxOnly: true, upper: true }),
    s('ext-8', 'CDS extended core 8', 3, 'extcore-ffx', [7, 8], { fairfaxOnly: true, upper: true }),
    s('CDS 492', 'CDS 492 (Mason Apex)', 3, 'course', [7, 8], { options: ['CDS 492'], fairfaxOnly: true, upper: true }),
    s('scieng-2', 'Science or engineering 2', 3, 'scieng', [7, 8]),
    // Songdo semester (8 in the 6–7 plan, 6 in the 7–8 plan)
    s('ge-8a', 'General elective', 3, 'general', [8, 6]),
    s('ge-8b', 'General elective', 3, 'general', [8, 6]),
    s('ge-8c', 'General elective', 3, 'general', [8, 6]),
    s('ge-8d', 'General elective', 4, 'general', [8, 6]),
    s('global', 'Global context', 3, 'global-context', [8, 6]),
  ],
}

/** Defaults for courses on a record that don't match a named slot. Students can change these. */
export const DEFAULT_ASSIGN: Record<string, SlotCategory> = {
  'EVPP 108': 'natsci',
  'EVPP 109': 'natsci',
  'EVPP 337': 'natsci',
  'ECON 103': 'social',
  'ECON 104': 'social',
  'PSYC 100': 'social',
  'ANTH 114': 'social',
  'GOVT 132': 'social',
  'GOVT 133': 'social',
  'ENGH 201': 'literature',
  'ENGH 202': 'literature',
  'MUSI 102': 'arts',
  'AVT 104': 'arts',
}

export const CATEGORY_LABEL: Record<SlotCategory, string> = {
  course: 'Named course',
  extcore: 'CDS extended core',
  'extcore-ffx': 'CDS extended core (Fairfax)',
  arts: 'Arts',
  literature: 'Literature',
  social: 'Social & behavioral science',
  natsci: 'Natural science (non-lab)',
  'global-context': 'Global context',
  scieng: 'Science or engineering',
  general: 'General elective',
}
