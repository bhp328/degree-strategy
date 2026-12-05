import { looksLikeInjection } from './deidentify.ts'
import { GRADE_TOKEN, isNonCreditGrade, normalizeGrade } from './grades.ts'
import { normalizeTerm } from './terms.ts'
import { pushUnique, round2, splitCells, toLines, toNumber } from './textUtil.ts'
import type { AttemptStatus, CourseAttempt, HoursTotals, ParseWarning, PiiBag, StudentInfo, TranscriptTotals } from './types.ts'

export interface TranscriptParseResult {
  recognized: boolean
  attempts: CourseAttempt[]
  totals?: TranscriptTotals
  /** Last "Cumulative" row of the period tables (fallback when no totals block was found). */
  cumulative?: HoursTotals
  terms: string[]
  student: Partial<StudentInfo>
  pii: PiiBag
  warnings: ParseWarning[]
}

type Section = 'none' | 'institution' | 'transfer' | 'test' | 'in_progress' | 'totals'

const GRADE_RE = new RegExp(`^${GRADE_TOKEN}$`)
const LEVELS = new Set(['UG', 'GR', 'LW', 'MD', 'DN', 'CE', 'NC', 'ND', 'PD'])
const SUBJECT_RE = /^[A-Z]{2,5}$/
const COURSE_NO_RE = /^[A-Z]?\d{3}[A-Z]?$/
const NUM_RE = /^\d+(?:\.\d+)?$/

/** Lines that can never be a wrapped title fragment. */
const STOP_RE =
  /^(?:Period Totals|Current Period|Cumulative|Overall|Total |Transcript|TRANSCRIPT|COURSE|INSTITUTION|TRANSFER|TEST|Term:|Period:|Academic Standing|Additional Standing|Subject|Hours|Points|\(Undergraduate|\(Graduate|Good Standing|Dean's List|STUDENT|Name$|Current Program|College|Unofficial|George Mason|This is not|Transcript Data|https?:|Page \d)/i

const LABELS = new Set([
  'name',
  'current program',
  'college',
  'major',
  'minor',
  'concentration',
  'campus',
  'level',
  'class',
  'catalog term',
  'admit term',
  'student type',
  'program',
])

function parseHours(cells: string[]): HoursTotals | undefined {
  const n = cells.map(toNumber)
  if (n.length < 6 || n.slice(0, 6).some((x) => x === undefined)) return undefined
  const [attemptHours, passedHours, earnedHours, gpaHours, qualityPoints, gpa] = n as number[]
  return {
    attemptHours: attemptHours ?? 0,
    passedHours: passedHours ?? 0,
    earnedHours: earnedHours ?? 0,
    gpaHours: gpaHours ?? 0,
    qualityPoints: qualityPoints ?? 0,
    gpa: gpa ?? 0,
  }
}

function emptyPii(): PiiBag {
  return { names: [], gNumbers: [], emails: [], advisors: [] }
}

/** GMU Unofficial Transcript text (cells joined with " | ") -> structured data. */
export function parseTranscript(text: string): TranscriptParseResult {
  const lines = toLines(text)
  const warnings: ParseWarning[] = []
  const warn = (message: string): void => {
    if (warnings.length < 25) warnings.push({ source: 'transcript', message })
  }
  const attempts: CourseAttempt[] = []
  const student: Partial<StudentInfo> = {}
  const pii = emptyPii()
  const terms: string[] = []
  const totals: TranscriptTotals = {}
  let cumulative: HoursTotals | undefined

  let recognized = /Unofficial Academic Transcript|TRANSCRIPT TOTALS|INSTITUTION CREDIT|Subject\s*\|\s*Course\s*\|\s*Level/i.test(text)
  let section: Section = 'none'
  let term = ''
  let last: CourseAttempt | undefined
  let continuation = 0
  let skippedRows = 0
  let injectionFlagged = false

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? ''
    const cells = splitCells(line)
    const first = cells[0] ?? ''

    // ---- section headers
    if (/^INSTITUTION CREDIT/i.test(line)) { section = 'institution'; last = undefined; continue }
    if (/^TRANSFER CREDIT/i.test(line)) { section = 'transfer'; term = ''; last = undefined; continue }
    if (/^(?:TEST|OTHER|EXAM(?:INATION)?) CREDIT/i.test(line)) { section = 'test'; term = ''; last = undefined; continue }
    if (/^COURSE\(?S\)? IN PROGRESS/i.test(line)) { section = 'in_progress'; last = undefined; continue }
    if (/^TRANSCRIPT TOTALS/i.test(line)) { section = 'totals'; last = undefined; continue }

    const periodMatch = /^(?:Period|Term)\s*:\s*(.+)$/i.exec(line)
    if (periodMatch) {
      const t = normalizeTerm(periodMatch[1])
      term = t
      if (t && !terms.includes(t)) terms.push(t)
      last = undefined
      continue
    }

    // ---- totals rows
    const totalLabel = /^(Total Institution|Total Transfer|Overall|Current Period|Cumulative)$/i.exec(first)
    if (totalLabel && cells.length >= 7) {
      const h = parseHours(cells.slice(1))
      const key = (totalLabel[1] ?? '').toLowerCase()
      if (h) {
        if (key === 'total institution') totals.institution = h
        else if (key === 'total transfer') totals.transfer = h
        else if (key === 'overall') totals.overall = h
        else if (key === 'cumulative') cumulative = h
      } else warn('A totals row could not be read.')
      last = undefined
      continue
    }

    // ---- student info: label line followed by value line
    const labelCells = cells.map((c) => c.toLowerCase())
    if (cells.length > 0 && labelCells.every((c) => LABELS.has(c))) {
      const next = lines[i + 1]
      if (next !== undefined) {
        const values = splitCells(next)
        if (!(values.length > 0 && values.every((v) => LABELS.has(v.toLowerCase())))) {
          labelCells.forEach((label, idx) => {
            const v = values[idx]
            if (!v) return
            if (label === 'name') pushUnique(pii.names, v)
            else if (label === 'current program' || label === 'program') student.degree = v
            else if (label === 'college') student.college = v
            else if (label === 'major') pushUnique((student.majors ??= []), v)
            else if (label === 'minor') pushUnique((student.minors ??= []), v)
            else if (label === 'campus') student.campus = v
            else if (label === 'catalog term') student.catalogYear = (/\b(20\d{2})\b/.exec(v)?.[1]) ?? v
          })
          i++
          last = undefined
          continue
        }
      }
    }

    // ---- G number / email anywhere
    const g = /\bG\d{8}\b/.exec(line)
    if (g) pushUnique(pii.gNumbers, g[0])
    const em = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.exec(line)
    if (em) pushUnique(pii.emails, em[0])

    // ---- course rows
    let row = cells
    if (row.length >= 1 && /^[A-Z]{2,5} [A-Z]?\d{3}[A-Z]?$/.test(row[0] ?? '')) {
      const [subj, num] = (row[0] ?? '').split(' ')
      row = [subj ?? '', num ?? '', ...row.slice(1)]
    }
    if (row.length >= 4 && SUBJECT_RE.test(row[0] ?? '') && COURSE_NO_RE.test(row[1] ?? '') && section !== 'none' && section !== 'totals') {
      const attempt = parseCourseRow(row, section, term, warn)
      if (attempt) {
        attempts.push(attempt)
        last = attempt
        continue
      }
      skippedRows++
      last = undefined
      continue
    }

    // ---- wrapped title continuation
    if (
      last &&
      continuation < 3 &&
      !line.includes(' | ') &&
      line.length <= 60 &&
      !STOP_RE.test(line) &&
      !/^\d+(\.\d+)?$/.test(line) &&
      !looksLikeInjection(line)
    ) {
      last.title = `${last.title} ${line}`.trim()
      continuation++
      continue
    }
    if (looksLikeInjection(line) && !injectionFlagged) {
      injectionFlagged = true
      warn('The document contains text that looks like instructions to an AI. It was ignored.')
    }
    last = undefined
    continuation = 0
  }

  // transcript programme: map "Bachelor of Science" etc. as degree/program
  if (student.degree) student.program = [student.degree]

  // period-table "Cumulative" row can stand in for missing totals
  if (!totals.overall && !totals.institution && cumulative) totals.overall = cumulative

  if (!recognized && attempts.length > 0) recognized = true
  if (!recognized) warn('This text does not look like a GMU Unofficial Transcript.')
  else if (attempts.length === 0) warn('No course rows were found in the transcript.')
  if (skippedRows > 0) warn(`${skippedRows} course row(s) could not be read and were skipped.`)

  for (const a of attempts) if (a.term && !terms.includes(a.term)) terms.push(a.term)

  return {
    recognized,
    attempts,
    totals: Object.keys(totals).length ? totals : undefined,
    cumulative,
    terms,
    student,
    pii,
    warnings,
  }
}

function parseCourseRow(
  row: string[],
  section: Section,
  term: string,
  warn: (m: string) => void,
): CourseAttempt | null {
  const code = `${row[0]} ${row[1]}`
  let rest = row.slice(2)
  let level: string | undefined
  if (rest[0] && LEVELS.has(rest[0])) {
    level = rest[0]
    rest = rest.slice(1)
  }
  const j = rest.findIndex((c) => NUM_RE.test(c))
  if (j < 0) {
    warn(`Course row ${code} has no credit value.`)
    return null
  }
  let titleCells = rest.slice(0, j)
  let grade: string | null = null
  const lastCell = titleCells[titleCells.length - 1]
  if (titleCells.length >= 1 && lastCell !== undefined && GRADE_RE.test(lastCell) && (section !== 'in_progress')) {
    grade = normalizeGrade(lastCell)
    titleCells = titleCells.slice(0, -1)
  }
  const credits = toNumber(rest[j]) ?? 0
  const afterCredits = rest.slice(j + 1)
  let qualityPoints: number | undefined
  let repeatFlag: string | undefined
  for (const c of afterCredits) {
    if (qualityPoints === undefined && NUM_RE.test(c)) qualityPoints = toNumber(c)
    else if (/^[A-Z]$/.test(c) && repeatFlag === undefined) repeatFlag = c
  }
  let status: AttemptStatus
  if (section === 'transfer') status = 'transfer'
  else if (section === 'test') status = 'test'
  else if (section === 'in_progress') status = 'in_progress'
  else if (grade === null || grade === 'IP') status = 'in_progress'
  else status = 'completed'
  if (grade === 'IP') grade = null
  // withdrawn / incomplete rows stay "completed" attempts with a non-credit grade
  if (grade !== null && isNonCreditGrade(grade) && status === 'in_progress') status = 'completed'
  return {
    code,
    title: titleCells.join(' ').trim(),
    term: status === 'transfer' || status === 'test' ? term : term,
    credits: round2(credits),
    grade,
    status,
    ...(repeatFlag ? { repeatFlag } : {}),
    ...(qualityPoints !== undefined ? { qualityPoints } : {}),
    ...(level ? { level } : {}),
  }
}
