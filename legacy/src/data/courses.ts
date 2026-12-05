import type { Course, Prereq } from '../engine/types'

// Prerequisites from the GMU 2025-26 catalog (catalog.gmu.edu/archives/2025-2026/courses/).
// "req" = required, "rec" = recommended. Planning orders courses by both.
// Placement tests and instructor permission are not modelled.

function c(code: string, title: string, credits: number, prereq?: Prereq, prereqText?: string, minC = false): Course {
  const num = Number(code.split(' ')[1].slice(0, 3))
  return { code, title, credits, prereq, prereqText, minC, upper: num >= 300 }
}

const LIST: Course[] = [
  c('CDS 101', 'Introduction to Computational and Data Sciences', 3, undefined, 'rec: math placement'),
  c('CDS 102', 'Introduction to Computational and Data Sciences Lab', 1, { coreq: 'CDS 101' }, 'rec: CDS 101 (concurrent allowed)'),
  c('CDS 130', 'Computing for Scientists', 3, undefined, 'rec: math placement for MATH 113'),
  c('CDS 151', 'Data Ethics in an Information Society', 1),
  c('CDS 205', 'Introduction to Agent-based Modeling and Simulation', 3),
  c('CDS 230', 'Modeling and Simulation I', 3, 'CDS 130', 'rec: CDS 130', true),
  c('CDS 251', 'Introduction to Scientific Programming', 3, 'CDS 130', 'rec: CDS 130'),
  c('CDS 292', 'Introduction to Social Network Analysis', 3),
  c('CDS 301', 'Scientific Information and Data Visualization', 3, { any: ['CDS 101', 'CDS 130'] }, 'rec: CDS 101 or CDS 130'),
  c('CDS 302', 'Scientific Data and Databases', 3, { any: ['CDS 101', 'CDS 130'] }, 'rec: CDS 101 or CDS 130'),
  c('CDS 303', 'Scientific Data Mining', 3, { any: ['CDS 101', 'CDS 130'] }, 'rec: CDS 101 or CDS 130'),
  c('CDS 321', 'Elements of Natural Language Processing', 3, { all: ['CDS 101', 'CDS 130', 'CDS 230'] }, 'req: CDS 101, 130, 230 (C)'),
  c('CDS 351', 'Elements of High Performance Computing', 3, 'CDS 251', 'req: CDS 251 (C)'),
  c('CDS 403', 'Machine Learning Applications in Science', 3, { all: ['CDS 230', 'MATH 203', 'CDS 303'] }, 'req: CDS 230, MATH 203, CDS 303 (C)'),
  c('CDS 411', 'Modeling and Simulation II', 3, 'CDS 230', 'req: CDS 230 (C)'),
  c('CDS 421', 'Molecular Dynamics and Monte Carlo Simulations', 3, 'CDS 251', 'rec: CDS 251'),
  c('CDS 461', 'Image Operators and Processing', 3, 'CDS 251', 'req: CDS 251 (C)'),
  c('CDS 468', 'Advanced Topics in Computational and Data Sciences', 3, 'CDS 230', 'rec: CDS 230'),
  c('CDS 492', 'Capstone in Data Science', 3, { all: ['CDS 230', { any: ['CDS 301', 'CDS 302'] }] }, 'rec: CDS 230 and (CDS 301 or 302)'),
  c('MATH 113', 'Analytic Geometry and Calculus I', 4, undefined, 'req: placement or MATH 105 (C)', true),
  c('MATH 114', 'Analytic Geometry and Calculus II', 4, 'MATH 113', 'req: MATH 113 (C)', true),
  c('MATH 125', 'Discrete Mathematics I', 3, undefined, 'req: placement or MATH 105/108/113 (C)'),
  c('MATH 203', 'Linear Algebra', 3, 'MATH 114', 'req: MATH 114 (C)'),
  c('STAT 250', 'Introductory Statistics I', 3, undefined, 'rec: high school algebra', true),
  c('STAT 350', 'Introductory Statistics II', 3, 'STAT 250', 'req: STAT 250 (C)'),
  c('ENGH 100', 'Composition for Multilingual Writers', 4, undefined, undefined, true),
  c('ENGH 101', 'Composition', 3, undefined, undefined, true),
  c('ENGH 302', 'Advanced Composition', 3, { all: [{ any: ['ENGH 100', 'ENGH 101'] }, { category: 'literature' }, { minCredits: 30 }] }, 'req: ENGH 101 (C), a literature course; not freshman', true),
  c('COMM 101', 'Fundamentals of Communication', 3),
  c('HIST 125', 'Introduction to Global History', 3),
]

export const COURSES: Record<string, Course> = Object.fromEntries(LIST.map((x) => [x.code, x]))

/** CDS extended core list (catalog 2025-26). CDS 101/102 count as one pair. */
export const EXTENDED_CORE = [
  'CDS 201', 'CDS 205', 'CDS 251', 'CDS 292', 'CDS 321', 'CDS 351', 'CDS 403',
  'CDS 411', 'CDS 421', 'CDS 461', 'CDS 468', 'CSI 500', 'CSI 501',
]

/** Grades that do not satisfy a "C or higher" requirement. */
export const BELOW_C = new Set(['C-', 'D+', 'D', 'D-', 'F'])
