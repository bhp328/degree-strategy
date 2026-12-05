const archive = 'https://catalog.gmu.edu/archives/2025-2026/';
const datedSource = (title, path) => ({ title: `GMU 2025–26 · ${title}`, url: archive + path });
const degree = datedSource('Computational and Data Sciences, BS', 'colleges-schools/science/computational-data-sciences/computational-data-sciences-bs/');
const sources = {
  degree,
  catalog: degree,
  cds: datedSource('Computational and Data Sciences courses', 'courses/cds/'),
  math: datedSource('Mathematics courses', 'courses/math/'),
  stat: datedSource('Statistics courses', 'courses/stat/'),
  engh: datedSource('English courses', 'courses/engh/'),
  csi: datedSource('Computational Sciences and Informatics courses', 'courses/csi/'),
  clim: datedSource('Climate Dynamics courses', 'courses/clim/'),
  musi: datedSource('Music courses', 'courses/musi/'),
  cos: datedSource('College of Science courses', 'courses/cos/'),
  evpp: datedSource('Environmental Science and Policy courses', 'courses/evpp/'),
  core: datedSource('Mason Core', 'mason-core/'),
  undergrad: datedSource('Bachelor’s degree and writing requirements', 'policies/academic/undergraduate-policies/#ap-5-3-2'),
  repeat: datedSource('AP.1.3.4 · Repeating a course', 'policies/academic/registration-attendance/#ap-1-3-4'),
  grading: datedSource('Undergraduate grading and GPA', 'policies/academic/grading/'),
  fairfax: { title: 'Mason Korea · Four-Year Plans and Fairfax policy', url: 'https://masonkorea.gmu.edu/advising-and-course-registration/four-year-plans' },
  spring2027: { title: 'Mason Korea · Spring 2027 published sections', url: 'https://masonkorea.gmu.edu/course_sections?term=202710' },
  military: { title: 'Mason Korea · Military leave', url: 'https://masonkorea.gmu.edu/advising-and-course-registration/korean-military-information/korean-military-information' },
  reenroll: { title: 'Mason Korea · Re-enrollment', url: 'https://masonkorea.gmu.edu/advising-and-course-registration/re-enrollments' },
};

const course = (name, credits, source, tags, options = {}) => ({
  name, credits, source, tags, prereq: [], ...options,
});
const gradeC = (...codes) => codes.flatMap((code) => [
  { course: code, min: 'C' }, { course: code, min: 'XS' },
]);
const gradeD = (...codes) => codes.flatMap((code) => [
  { course: code, min: 'D' }, { course: code, min: 'XS' }, { course: code, min: 'XP' },
]);

const courses = {
  'CDS 101': course('Introduction to Computational and Data Sciences', 3, 'cds', ['extended-core', 'natural-science'], { note: 'Use with CDS 102 for the lab pair and paired extended-core path.' }),
  'CDS 102': course('Introduction to Computational and Data Sciences Lab', 1, 'cds', ['extended-core', 'natural-science'], { recommended: 'CDS 101. Concurrent enrollment permitted.' }),
  'CDS 130': course('Computing for Scientists', 3, 'cds', ['major-core'], { recommended: 'Placement score for MATH 113.' }),
  'CDS 151': course('Data Ethics in an Information Society', 1, 'cds', ['major-core']),
  'CDS 201': course('Introduction to Computational Social Science', 3, 'cds', ['extended-core']),
  'CDS 205': course('Introduction to Agent-based Modeling and Simulation', 3, 'cds', ['extended-core']),
  'CDS 230': course('Modeling and Simulation I', 3, 'cds', ['major-core'], { recommended: 'CDS 130 or instructor permission.', degreeMin: 'C' }),
  'CDS 251': course('Introduction to Scientific Programming', 3, 'cds', ['extended-core'], { recommended: 'CDS 130.' }),
  'CDS 292': course('Introduction to Social Network Analysis', 3, 'cds', ['extended-core', 'quantitative-reasoning']),
  'CDS 301': course('Scientific Information and Data Visualization', 3, 'cds', ['major-core'], { recommended: 'CDS 101, CDS 130, equivalent, or instructor permission.' }),
  'CDS 302': course('Scientific Data and Databases', 3, 'cds', ['major-core', 'writing-intensive'], { recommended: 'CDS 101, CDS 130, equivalent, or instructor permission.' }),
  'CDS 303': course('Scientific Data Mining', 3, 'cds', ['major-core'], { recommended: 'CDS 101, CDS 130, equivalent, or instructor permission.' }),
  'CDS 321': course('Elements of Natural Language Processing', 3, 'cds', ['extended-core'], {
    prereq: ['CDS 101', 'CDS 130', 'CDS 230'].map((code) => [{ course: code, min: 'C' }]),
    recommended: 'CDS 303.', attempts: 2,
  }),
  'CDS 351': course('Elements of High Performance Computing', 3, 'cds', ['extended-core'], {
    prereq: [[{ course: 'CDS 251', min: 'C' }]], attempts: 2,
  }),
  'CDS 403': course('Machine Learning Applications in Science', 3, 'cds', ['extended-core'], {
    prereq: ['CDS 230', 'MATH 203', 'CDS 303'].map((code) => gradeC(code)),
  }),
  'CDS 410': course('Numerical Analysis II', 3, 'cds', ['math'], {
    recommended: 'MATH 214 and MATH 446 plus computing proficiency, or instructor permission.',
  }),
  'CDS 411': course('Modeling and Simulation II', 3, 'cds', ['extended-core'], {
    prereq: [[{ course: 'CDS 230', min: 'C' }]], recommended: 'See catalog for recommended mathematics and programming preparation.',
  }),
  'CDS 421': course('Computational Data Science', 3, 'cds', ['extended-core'], { recommended: 'CDS 251 or equivalent plus operating-system knowledge, or instructor permission.' }),
  'CDS 461': course('Molecular Dynamics and Monte Carlo Simulations', 3, 'cds', ['extended-core'], {
    prereq: [[{ course: 'CDS 251', min: 'C' }]], attempts: 2, recommended: 'See catalog for recommended physics, mathematics and programming preparation.',
  }),
  'CDS 468': course('Image Operators and Processing', 3, 'cds', ['extended-core'], { attempts: 2, recommended: 'CDS 230 or equivalent.' }),
  'CDS 492': course('Capstone in Data Science', 3, 'cds', ['mason-apex'], { recommended: 'CDS 230 plus CDS 301 or CDS 302, or instructor permission.' }),
  'CSI 500': course('Computational Science Tools', 3, 'csi', ['extended-core'], { manual: true, note: 'Graduate-level course. Confirm undergraduate enrollment approval and eligible class standing.' }),
  'CSI 501': course('Computational Science Programming', 3, 'csi', ['extended-core'], { manual: true, note: 'Graduate-level course. Confirm undergraduate enrollment approval and eligible class standing.' }),
  'CLIM 101': course('Global Warming: Weather, Climate, and Society', 3, 'clim', ['natural-science', 'science-engineering-candidate']),
  'COS 301': course('Great Ideas in Science', 3, 'cos', ['natural-science', 'science-engineering-candidate'], {
    note: 'Natural Science Overview. Check Science or Engineering placement in the personal audit. Current section lists sophomore standing as recommended.',
  }),
  'EVPP 108': course('Ecosphere: Introduction to Environmental Science I Lecture', 3, 'evpp', ['natural-science', 'science-engineering-candidate']),
  'EVPP 201': course('Environment and You: Issues for the Twenty-First Century', 3, 'evpp', ['natural-science', 'science-engineering-candidate']),
  'EVPP 109': course('Ecosphere: Introduction to Environmental Science I Lab', 1, 'evpp', ['natural-science', 'science-engineering-candidate'], {
    prereq: [[{ course: 'EVPP 108', min: 'C', concurrent: true }, { course: 'EVPP 108', min: 'XS' }]],
    note: 'The catalog permits concurrent EVPP 108 under the marked letter-graded route.',
  }),
  'ENGH 100': course('Composition for Multilingual Writers', 3, 'engh', ['lower-composition'], { degreeMin: 'C', manual: true, note: 'Verify placement and registration history if taking this route.' }),
  'ENGH 101': course('Composition', 3, 'engh', ['lower-composition'], { degreeMin: 'C', manual: true, note: 'Verify placement and registration history if taking this route.' }),
  'ENGH 201': course('Reading and Writing about Texts', 3, 'engh', ['literature'], { recommended: 'Three credits of 100-level English.' }),
  'ENGH 202': course('Texts and Contexts', 3, 'engh', ['literature'], { recommended: 'Three credits of 100-level English.' }),
  'ENGH 302': course('Advanced Composition', 3, 'engh', ['upper-composition'], {
    prereq: [
      [...gradeC('ENGH 100', 'ENGH 101', 'ENGH 122', 'HNRS 110', 'INTS 203'), { course: 'NCLC 203', min: 'C' }],
      gradeD('ENGH 201', 'ENGH 202', 'ENGH 203', 'ENGH 204', 'ENGH 206'),
    ],
    manual: true,
    recommended: '45 earned credits.',
    degreeMin: 'C',
    note: 'Freshmen may not enroll. The engine represents common pathways only. Confirm accepted literature, transfer codes, and banner registration rules for the term. Degree completion under 2025–26 requires C.',
  }),
  'MATH 113': course('Analytic Geometry and Calculus I', 4, 'math', ['math', 'quantitative-reasoning'], {
    prereq: [[...gradeC('MATH 105'), { course: 'MATH 104', min: 'C' }]],
    degreeMin: 'C', manual: true, note: 'Qualifying placement is an alternative. Check equivalencies.',
  }),
  'MATH 114': course('Analytic Geometry and Calculus II', 4, 'math', ['math'], {
    prereq: [
      [...gradeC('MATH 113', 'MATH 123'), { course: 'MATH 115', min: 'C' }],
      [...gradeC('MATH 113', 'MATH 124'), { course: 'MATH 115', min: 'C' }],
    ],
    degreeMin: 'C', manual: true, note: 'An official U113 equivalency is also accepted.',
  }),
  'MATH 125': course('Discrete Mathematics I', 3, 'math', ['math', 'quantitative-reasoning'], {
    prereq: [[...gradeC('MATH 105', 'MATH 108', 'MATH 113'), { course: 'MATH 115', min: 'C' }, { course: 'MATH 123', min: 'C' }]],
    manual: true, note: 'Qualifying placement and specified transfer equivalents are available.',
  }),
  'MATH 203': course('Linear Algebra', 3, 'math', ['math'], {
    prereq: [[...gradeC('MATH 114', 'MATH 116'), { course: 'MATH 114', transferOnly: true }]],
    note: 'The official MATH 114T transfer equivalent is also accepted. Review transfer codes before treating a missing letter grade as a failed prerequisite.',
  }),
  'MATH 213': course('Analytic Geometry and Calculus III', 3, 'math', [], {
    prereq: [[...gradeC('MATH 114', 'MATH 116'), { course: 'MATH 114', transferOnly: true }]], note: 'The official MATH 114T transfer equivalent is an additional path.',
  }),
  'MUSI 301': course('Music in Motion Pictures', 3, 'musi', ['arts'], { recommended: 'Thirty earned credits.' }),
  'STAT 250': course('Introductory Statistics I', 3, 'stat', ['statistics', 'quantitative-reasoning'], { recommended: 'High school algebra.', degreeMin: 'C' }),
  'STAT 344': course('Probability and Statistics for Engineers and Scientists I', 3, 'stat', ['statistics'], {
    prereq: [gradeC('MATH 114', 'MATH 116')], attempts: 2,
  }),
  'STAT 346': course('Probability for Engineers', 3, 'stat', ['statistics'], {
    prereq: [gradeC('MATH 213', 'MATH 215')], attempts: 2,
  }),
  'STAT 350': course('Introductory Statistics II', 3, 'stat', ['statistics'], {
    prereq: [gradeC('STAT 250', 'STAT 260')], attempts: 2,
  }),
};

const section = (name, days, start, end, options = {}) => ({ section: name, days, start, end, ...options });
const regular = ['Tue', 'Thu'];
const mondayWednesday = ['Mon', 'Wed'];
const spring2027 = {
  campus: 'Mason Korea',
  source: 'spring2027',
  checked: '2026-12-05',
  sections: {
    'CDS 101': [section('K01', mondayWednesday, '15:30', '16:45')],
    'CDS 102': [section('2K1', ['Thu'], '12:00', '13:15'), section('2K2', ['Tue'], '12:00', '13:15'), section('2K3', ['Mon'], '10:30', '11:45')],
    'CDS 151': [section('K01', ['Mon'], '10:30', '11:45')],
    'CDS 230': [section('K01', ['Tue'], '13:30', '16:10')],
    'CDS 292': [section('K01', mondayWednesday, '09:00', '10:15')],
    'CDS 301': [section('K01', ['Mon'], '09:00', '11:40')],
    'CDS 302': [section('K01', ['Wed'], '14:00', '16:40')],
    'CDS 303': [section('K01', mondayWednesday, '15:30', '16:45')],
    'CLIM 101': [section('K01', ['Fri'], '09:00', '11:40')],
    'COS 301': [section('K01', ['Thu'], '15:00', '17:40')],
    'ENGH 201': [section('K01', regular, '09:00', '10:15'), section('K02', regular, '10:30', '11:45')],
    'ENGH 202': [section('K01', mondayWednesday, '14:00', '15:15'), section('K02', mondayWednesday, '15:30', '16:45')],
    'ENGH 302': [section('K01', regular, '13:30', '14:45'), section('K02', mondayWednesday, '14:00', '15:15'), section('K03', mondayWednesday, '15:30', '16:45')],
    'EVPP 201': [section('KD1', [], '', '', { mode: 'asynchronous' })],
    'MATH 114': [section('K01', regular, '09:00', '10:50', { linked: [section('3K1', ['Tue'], '11:00', '11:50')] })],
    'MATH 203': [section('K01', ['Tue'], '12:00', '14:40')],
    'MATH 213': [section('K01', regular, '16:30', '17:45', { linked: [section('3K1', ['Thu'], '18:00', '18:50')] })],
    'MUSI 301': [section('KD1', mondayWednesday, '09:00', '10:15', { mode: 'online-scheduled' }), section('KD2', mondayWednesday, '10:30', '11:45', { mode: 'online-scheduled' })],
    'STAT 250': [section('K01', regular, '10:30', '11:45'), section('K02', regular, '13:30', '14:45')],
    'STAT 350': [section('K01', mondayWednesday, '14:00', '15:15')],
  },
};

export const knowledge = {
  program: 'Computational and Data Sciences, BS',
  catalog: '2025–26',
  checked: '2026-12-05',
  sources,
  courses,
  offerings: { 'Spring 2027': spring2027 },
  requirements: {
    total: 120,
    upper: 45,
    residency: 30,
    majorUpperResidency: 12,
    minimumGpa: 2,
    majorCore: ['CDS 130', 'CDS 151', 'CDS 230', 'CDS 301', 'CDS 302', 'CDS 303'],
    extendedCore: 24,
    extendedCorePair: ['CDS 101', 'CDS 102'],
    eligibleExtendedCore: ['CDS 201', 'CDS 205', 'CDS 251', 'CDS 292', 'CDS 321', 'CDS 351', 'CDS 403', 'CDS 411', 'CDS 421', 'CDS 461', 'CDS 468', 'CSI 500', 'CSI 501'],
    mathematics: 10,
    mathematicsAlternatives: ['CDS 410', 'MATH 446', 'MATH 447'],
    statistics: 6,
    scienceEngineering: 6,
    writingIntensive: 'CDS 302',
    masonApexCandidate: 'CDS 492',
  },
  policies: {
    repeat: { attempts: 3, useLatestGrade: true, duplicateCredits: false, source: 'repeat' },
    fairfax: {
      regularSemesters: 2, minimumGpa: 2, earliestSemester: 6, latestStandardStart: 7,
      summerCounts: false, advisorApproval: true, source: 'fairfax',
      note: 'Complete preceding plan coursework before transition. Obtain advisor approval for deviations and submit the transition application.',
    },
    military: {
      regularLeaveMaxSemesters: 4, source: 'military',
      note: 'Submit a formal leave request with official enlistment notice. For service requiring over four terms, request advance special approval. Confirm the re-enrollment path and approved end date.',
    },
    composition: { catalogGrade: 'C', source: 'undergrad' },
  },
};
