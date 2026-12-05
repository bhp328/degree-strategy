import type { Source } from '../engine/types'

const A = '2026-12-05'

/** Every rule and dataset the app relies on. Shown on the Sources page. */
export const SOURCES = {
  fourYearPlan: {
    label: 'Mason Korea — CDS Four-Year Plan (2024-25 catalog year & after)',
    url: 'https://masonkorea.gmu.edu/advising-and-course-registration/four-year-plans',
    accessed: A,
    status: 'official',
    note: 'Semester-by-semester plan, Fairfax 6–7 and 7–8 variants. Courses marked * need C or higher.',
  },
  fairfaxRule: {
    label: 'Mason Korea — Campus transition (two Fairfax semesters)',
    url: 'https://masonkorea.gmu.edu/campus-transition',
    accessed: A,
    status: 'official',
    note: 'At least two regular semesters in Fairfax (6th+7th or 7th+8th). Summer does not count.',
  },
  fairfaxGate: {
    label: 'Mason Korea — Fairfax Transition eligibility',
    url: 'https://masonkorea.gmu.edu/advising-and-course-registration/four-year-plans',
    accessed: A,
    status: 'official',
    note: 'All courses in semesters 1–5 (or 1–6) of the four-year plan and cumulative GPA ≥ 2.0; off-plan delays Fairfax.',
  },
  mkRate: {
    label: 'Mason Korea — MK rate in Fairfax (2 semesters)',
    url: 'https://masonkorea.gmu.edu/tuition-and-costs/tuition-rate/mk-rate-in-fairfax',
    accessed: A,
    status: 'official',
    note: 'MK rate applies for two Fairfax semesters; afterwards the out-of-state rate.',
  },
  military: {
    label: 'Mason Korea — Korean military information (leave of absence, deferment)',
    url: 'https://masonkorea.gmu.edu/advising-and-course-registration/korean-military-information',
    accessed: A,
    status: 'official',
    note: 'Leave needs MMA enlistment notice and registration in the semester before. Over 4 semesters needs special approval in advance. Student deferment until military age 24.',
  },
  loaPolicy: {
    label: 'GMU Catalog AP.1 — Leave of absence, active status',
    url: 'https://catalog.gmu.edu/policies/academic/registration-attendance/',
    accessed: A,
    status: 'official',
    note: 'LOA max two years unless it includes military service; students on approved LOA are active. Full-time 12 credits, max 18 without Dean approval.',
  },
  catalogYear: {
    label: 'GMU Catalog AP.4.2.2 — Catalog year',
    url: 'https://catalog.gmu.edu/policies/academic/degree-application-conferral-graduation/',
    accessed: A,
    status: 'official',
    note: 'May graduate under any catalog in effect while in degree status; 2+ years inactive → catalog at/after readmission.',
  },
  reenroll: {
    label: 'GMU — Re-enrollment without approved leave',
    url: 'https://catalog.gmu.edu/admissions/undergraduate-policies/',
    accessed: A,
    status: 'official',
    note: 'Missing a semester without approved leave → re-enrollment and new catalog-year requirements.',
  },
  catalogInference: {
    label: 'Inference — approved military leave keeps your catalog',
    status: 'inferred',
    note: 'Approved LOA = active status, and catalog rules key on active degree status. No page says this outright for military leave. Confirm with MKAA (mkaa@gmu.edu).',
  },
  scholarship: {
    label: 'Mason Korea — Entrance scholarships (up to six Korea semesters)',
    url: 'https://masonkorea.gmu.edu/tuition-and-costs/scholarships',
    accessed: A,
    status: 'official',
  },
  sections: {
    label: 'Mason Korea — Course sections by term (Spring 2025 – Spring 2027)',
    url: 'https://masonkorea.gmu.edu/course_sections?term=202710',
    accessed: A,
    status: 'observed',
    note: 'Offering patterns are what was scheduled in past terms, not a promise. Spring 2027 was already posted on 2026-12-05.',
  },
  oldProjection: {
    label: 'Mason Korea — 3-year course projection (stale: Fall 2021 – Spring 2024)',
    url: 'https://masonkorea.gmu.edu/international-students/us/courses-offered-3-year-projection',
    accessed: A,
    status: 'official',
    note: 'Showed CDS 230 Fall-only and CDS 301/303 Spring-only. Newer section listings show them every Fall and Spring, so the app does not use this table.',
  },
  calendar: {
    label: 'Mason Korea — Three-year academic calendar',
    url: 'https://masonkorea.gmu.edu/academic-calendars/three-year-calendar',
    accessed: A,
    status: 'official',
    note: 'Fall from late August; Spring from late Feb/early March to June; one summer term (late June–July). The app uses approximate dates.',
  },
  catalogCds: {
    label: 'GMU Catalog 2025-26 — Computational and Data Sciences, BS',
    url: 'https://catalog.gmu.edu/archives/2025-2026/colleges-schools/science/computational-data-sciences/computational-data-sciences-bs/',
    accessed: A,
    status: 'official',
    note: '120 credits, 45 upper-level; 2026-27 major requirements unchanged.',
  },
  courseCatalog: {
    label: 'GMU Catalog 2025-26 — Course descriptions (CDS, MATH, STAT, ENGH)',
    url: 'https://catalog.gmu.edu/archives/2025-2026/courses/cds/',
    accessed: A,
    status: 'official',
    note: 'Prerequisites. The app also follows recommended prerequisites when ordering courses.',
  },
  serviceLength: {
    label: 'Military Manpower Administration — service length',
    url: 'https://www.mma.go.kr/',
    accessed: A,
    status: 'official',
    note: 'Army/Marines 18 months, Navy 20, Air Force 21 (as reported in research; check your own notice).',
  },
  militaryCredit: {
    label: 'Mason Korea — Military Service Credit (up to 6 credits)',
    url: 'https://masonkorea.gmu.edu/advising-and-course-registration/korean-military-information/military-service-credit',
    accessed: A,
    status: 'official',
    note: 'Apply with at least one semester left before graduation.',
  },
  doubleCount: {
    label: 'Observed in a Stellic audit — natural science counted for Science or Engineering too',
    status: 'observed',
    note: 'A real audit counted EVPP 108 toward both Mason Core Natural Science and the major\'s Science or Engineering block. Check your own audit.',
  },
} satisfies Record<string, Source>

export type SourceId = keyof typeof SOURCES
