import { looksLikeInjection } from './deidentify.ts'
import { GRADE_TOKEN, normalizeGrade } from './grades.ts'
import { normalizeTerm } from './terms.ts'
import { pushUnique, splitCells, toLines, toNumber } from './textUtil.ts'
import type {
  AppliedCourse,
  AppliedState,
  AuditProgress,
  ParseWarning,
  PiiBag,
  RequirementBlock,
  RequirementStatus,
  StillNeededOption,
  StudentInfo,
} from './types.ts'

export interface AuditParseResult {
  recognized: boolean
  student: Partial<StudentInfo>
  progress: AuditProgress
  requirements: RequirementBlock[]
  exceptions: string[]
  pii: PiiBag
  warnings: ParseWarning[]
}

const MAX_LINES = 6000
const MAX_BLOCKS = 400

const GRADE_RE = new RegExp(`^${GRADE_TOKEN}$`)
const CODE_CELL_RE = /^[A-Z]{2,5} [A-Z]?\d{3}[A-Z]?$/
const CREDITS_CELL_RE = /^(\d+(?:\.\d+)?)\s*CREDITS?$/
const STATUS_RE =
  /^(TAKEN|CURRENTLY TAKING|REGISTERED|PLANNED|TRANSFER(?:RED)?|IN PROGRESS)(?:\s+(?:IN|FOR|AT))?\s*(.*)$/i
const TAKE_RE = /^Take\s+(at least|at most|exactly)?\s*(\d+(?:\.\d+)?)\s+(credits?|courses?)\b/i
const PAGE_HEADER_RE = /Degree Audit/i
const FOOTER_RE = /^https?:\/\/\S+(?:\s*\|\s*\d+\/\d+)?$/i
const ATTR_RE = /([A-Za-z][A-Za-z/&'()\- ]*?)\s*\[(U[A-Z]{2,3})\]/g

type Block = RequirementBlock & { _parent?: Block; _badge?: number; _hasTotals?: boolean }

function newBlock(id: number, title: string, kind: RequirementBlock['kind']): Block {
  return {
    id: `b${id}`,
    title,
    kind,
    status: 'unknown',
    courses: [],
    rules: [],
    stillNeeded: { text: '', options: [] },
    notCounted: [],
    rawLines: [],
    children: [],
  }
}

function isCodeListLine(line: string): boolean {
  const cells = splitCells(line)
  return cells.length > 0 && cells.every((c) => CODE_CELL_RE.test(c) || /^[A-Z]{2,5} [A-Z0-9~*\/-]{1,12}$/.test(c) || /^\*+ ?\d~/.test(c))
}

function parseCourseLine(line: string): {
  code: string
  title: string
  credits: number
  state?: AppliedState
  term: string
  grade: string | null
} | null {
  const cells = splitCells(line)
  const code = cells[0]
  if (!code || !CODE_CELL_RE.test(code)) return null
  let credits: number | undefined
  let state: AppliedState | undefined
  let term = ''
  let grade: string | null = null
  const titleParts: string[] = []
  for (const c of cells.slice(1)) {
    const cr = CREDITS_CELL_RE.exec(c)
    if (cr) {
      credits = toNumber(cr[1])
      continue
    }
    const st = STATUS_RE.exec(c)
    if (st) {
      state = statusToState(st[1] ?? '')
      term = normalizeTerm(st[2]) || term
      continue
    }
    if (GRADE_RE.test(c)) {
      grade = normalizeGrade(c)
      continue
    }
    titleParts.push(c)
  }
  if (credits === undefined) return null
  return { code, title: titleParts.join(' '), credits, state, term, grade }
}

function statusToState(word: string): AppliedState {
  const w = word.toUpperCase()
  if (w.startsWith('TAKEN')) return 'taken'
  if (w.startsWith('CURRENTLY') || w.startsWith('IN PROGRESS')) return 'in_progress'
  if (w.startsWith('REGISTERED')) return 'registered'
  if (w.startsWith('PLANNED')) return 'planned'
  if (w.startsWith('TRANSFER')) return 'transfer'
  return 'unknown'
}

/** Break the option text of a rule into explicit codes, patterns and attributes. */
export function parseRuleOptions(text: string): { codes: string[]; patterns: string[]; attributes: string[] } {
  let t = text.replace(/\|/g, ' ').replace(/\s+/g, ' ')
  const attributes: string[] = []
  for (const m of t.matchAll(ATTR_RE)) {
    const name = (m[1] ?? '')
      .replace(/^(?:with(?:\s+one\s+of\s+these)?\s+attributes?:?|(?:Course|Courses)\s+with\s+(?:an\s+|one\s+of\s+these\s+)?attributes?:?|or|,)\s*/gi, '')
      .trim()
    attributes.push(`${name} [${m[2] ?? ''}]`.trim())
  }
  t = t.replace(ATTR_RE, ' ')
  const patterns: string[] = []
  // ranges: "MLSC 100 to MLSC 399", "** 3~ to ** 6~"
  t = t.replace(/\b[A-Z]{2,5} \d{3}[A-Z]? to [A-Z]{2,5} \d{3}[A-Z]?\b/g, (m) => {
    patterns.push(m)
    return ' '
  })
  t = t.replace(/\*+ ?[\dX~]+~? to \*+ ?[\dX~]+~?/g, (m) => {
    patterns.push(m)
    return ' '
  })
  t = t.replace(/\b[A-Z]{2,5} (?:[A-Z]?[\dX]{1,3}[X*~-]+[\w/*~-]*|[~*][\w/*~-]*|\d[X]{2}(?:\/\d[X]{2})*)(?![\w])/g, (m) => {
    patterns.push(m)
    return ' '
  })
  t = t.replace(/\*+ ?\d~/g, (m) => {
    patterns.push(m)
    return ' '
  })
  const codes: string[] = []
  for (const m of t.matchAll(/\b([A-Z]{2,5}) ([A-Z]?\d{3}[A-Z]?)\b/g)) {
    const c = `${m[1]} ${m[2]}`
    if (!codes.includes(c)) codes.push(c)
  }
  return { codes, patterns: [...new Set(patterns)], attributes: [...new Set(attributes)] }
}

function worst(a: RequirementStatus, b: RequirementStatus): RequirementStatus {
  const rank: Record<RequirementStatus, number> = { incomplete: 3, in_progress: 2, unknown: 1, complete: 0 }
  return rank[a] >= rank[b] ? a : b
}

/** Stellic Degree Audit text (browser print -> PDF.js text) -> requirement tree. */
export function parseAudit(text: string): AuditParseResult {
  const raw = toLines(text)
  const warnings: ParseWarning[] = []
  const warn = (message: string): void => {
    if (warnings.length < 25) warnings.push({ source: 'audit', message })
  }
  const pii: PiiBag = { names: [], gNumbers: [], emails: [], advisors: [] }
  const student: Partial<StudentInfo> = {}
  const progress: AuditProgress = {}
  const exceptions: string[] = []
  const roots: Block[] = []

  const recognized = /Degree Audit|stellic|Courses Progress|Take at (?:least|most)|CURRENTLY TAKING|TAKEN IN/i.test(text)
  if (!recognized) {
    warn('This text does not look like a Stellic Degree Audit.')
    return { recognized, student, progress, requirements: [], exceptions, pii, warnings }
  }
  if (raw.length > MAX_LINES) warn(`The audit is very long; only the first ${MAX_LINES} lines were read.`)
  const lines = raw.slice(0, MAX_LINES)

  let blockCount = 0
  let root: Block | undefined
  let cur: Block | undefined
  let hasDegree = false
  let injectionFlagged = false

  // rule collection
  let rule: { target: Block; mode: 'atLeast' | 'atMost'; qty: number; unit: 'credits' | 'courses'; lines: string[] } | undefined
  let notCount: Block | undefined
  // course lines that may get status/grade on following lines
  let pending: { block: Block; code: string; title: string; credits: number; state?: AppliedState; term: string; grade: string | null; line: string } | undefined

  const container = (): Block | undefined => cur ?? root

  function finishRule(): void {
    if (!rule) return
    const optionText = rule.lines.join(' ')
    const parsed = parseRuleOptions(optionText)
    const o: StillNeededOption = {
      mode: rule.mode,
      quantity: rule.qty,
      unit: rule.unit,
      codes: parsed.codes,
      patterns: parsed.patterns,
      attributes: parsed.attributes,
      text: rule.lines.join(' | ').slice(0, 600),
    }
    rule.target.rules.push(o)
    rule = undefined
  }

  function flushPending(): void {
    if (!pending) return
    const p = pending
    pending = undefined
    if (p.state) {
      const c: AppliedCourse = { code: p.code, term: p.term, grade: p.grade, credits: p.credits, state: p.state }
      if (p.title) c.title = p.title
      p.block.courses.push(c)
    } else {
      // a course listed under a requirement without any status = still needed
      p.block.rules.push({
        mode: 'atLeast',
        quantity: 1,
        unit: 'courses',
        codes: [p.code],
        patterns: [],
        attributes: [],
        text: p.line,
      })
    }
  }

  function addHeading(title: string, kind: RequirementBlock['kind'], badge: number | undefined, extra: { applied?: number; code?: string }): Block {
    flushPending()
    finishRule()
    notCount = undefined
    blockCount++
    const same = cur
    if (
      kind === 'section' && same && same.kind === 'section' && same.title.toLowerCase() === title.toLowerCase() &&
      same.courses.length === 0 && same.rules.length === 0 && same.children.length === 0
    ) {
      blockCount--
      if (badge !== undefined) { same._badge = badge; same.remaining = badge }
      if (extra.applied !== undefined) same.creditsApplied = extra.applied
      return same
    }
    const b = newBlock(blockCount, title, kind)
    if (badge !== undefined) b._badge = badge
    if (badge !== undefined) b.remaining = badge
    if (extra.applied !== undefined) b.creditsApplied = extra.applied
    if (extra.code) b.code = extra.code
    if (kind === 'degree' || kind === 'major' || kind === 'minor' || kind === 'certificate' || kind === 'core') {
      root = b
      cur = b
      roots.push(b)
      return b
    }
    // nesting heuristic (the printed audit carries no depth information)
    const top = cur ?? root
    let parent: Block | undefined
    if (!root) {
      // sections before any program heading: make an implicit root
      blockCount++
      const r = newBlock(blockCount, 'Audit', 'section')
      root = r
      roots.push(r)
    }
    if (/requirements?$/i.test(title) || !top) parent = root
    else if (top === root || (top.courses.length === 0 && top.rules.length === 0 && top.children.length >= 0 && !top._hasTotals)) parent = top
    else parent = top._parent ?? root
    b._parent = parent
    parent.children.push(b)
    cur = b
    return b
  }

  function headingParts(line: string): { badge?: number; title: string; applied?: number; extras: string[]; totalsLine?: { required: number; applied?: number } } | null {
    const cells = splitCells(line)
    let badge: number | undefined
    let idx = 0
    while (idx < cells.length && idx < 2 && /^\d{1,3}$/.test(cells[idx] ?? '')) {
      if (idx === 0) badge = Number(cells[idx])
      idx++
    }
    const rest = cells.slice(idx)
    if (rest.length === 0) return null
    const credits: number[] = []
    const others: string[] = []
    for (const c of rest) {
      const m = /^(\d+(?:\.\d+)?)\s+credits?$/i.exec(c)
      if (m) credits.push(Number(m[1]))
      else if (/^credits?$/i.test(c)) continue
      else others.push(c)
    }
    if (others.length === 0) {
      return credits.length > 0 && badge !== undefined
        ? { title: '', extras: [], totalsLine: { required: credits[0] ?? 0, applied: credits[1] } }
        : null
    }
    const [title, ...extras] = others
    if (!title || /^\d+(\.\d+)?$/.test(title)) return null
    if (rest.length === cells.length && badge === undefined && credits.length === 0) return null
    return { badge, title, applied: credits.length ? credits[credits.length - 1] : undefined, extras }
  }

  /** Title-like plain line: could be a section name (judged together with what follows). */
  function titleLike(line: string): boolean {
    if (line.length > 80 || line.length < 3) return false
    if (!/^[A-Z0-9]/.test(line)) return false
    if (/[:;,]$/.test(line) || /\.$/.test(line)) return false
    if (/with attribute|\[U[A-Z]{2,3}\]|^\d+(?:\.\d+)?\s+credits?\b/i.test(line)) return false
    if (/^(?:For |Take |Count |Following|Level:|Course|Courses|Applied Version|Catalog Term|PGPA|CGPA|Cumulative GPA|MINOR|No unmatched|These courses|https?:)/i.test(line)) return false
    if (isCodeListLine(line) && splitCells(line).length > 1) return false
    if (parseCourseLine(line)) return false
    if (STATUS_RE.test(line)) return false
    if (GRADE_RE.test(line)) return false
    return true
  }

  function startsSection(line: string | undefined): boolean {
    if (line === undefined) return false
    if (TAKE_RE.test(line) || /^(?:Following courses will not count|Count courses only|Level:)/i.test(line)) return true
    if (parseCourseLine(line)) return false
    const h = headingParts(line)
    return !!(h && h.title && (h.badge !== undefined || h.applied !== undefined))
  }

  function isLookaheadHeading(i: number, depth = 0): boolean {
    const line = lines[i]
    if (line === undefined || !titleLike(line)) return false
    const next = lines[i + 1]
    if (next === undefined) return false
    if (startsSection(next)) return true
    if (depth < 3 && titleLike(next) && !CODE_CELL_RE.test(next)) return isLookaheadHeading(i + 1, depth + 1)
    return false
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? ''
    const cells = splitCells(line)

    // ---- page furniture
    if (PAGE_HEADER_RE.test(line) && /George Mason/i.test(line)) {
      const nm = /Degree Audit\s*[:：_-]\s*([^|]+)/i.exec(line)
      if (nm?.[1]) pushUnique(pii.names, nm[1].trim())
      continue
    }
    if (FOOTER_RE.test(line)) continue

    // ---- identity / header area
    if (cells.some((c) => /^Level$/i.test(c)) && cells.some((c) => /^Campus$/i.test(c))) {
      const labelIdx = cells.findIndex((c) => /^Level$/i.test(c))
      const labels = cells.slice(labelIdx)
      if (labelIdx > 0) pushUnique(pii.names, cells.slice(0, labelIdx).join(' '))
      else if (i > 0) {
        const prev = lines[i - 1] ?? ''
        if (prev && !prev.includes('|') && prev.length < 60) pushUnique(pii.names, prev)
      }
      const next = splitCells(lines[i + 1] ?? '')
      let values = next
      const g = /^G\d{8}$/.exec(values[0] ?? '')
      if (g) {
        pushUnique(pii.gNumbers, g[0])
        values = values.slice(1)
      }
      labels.forEach((label, k) => {
        const v = values[k]
        if (!v) return
        if (/^Level$/i.test(label)) student.classStanding = v
        else if (/^Campus$/i.test(label)) student.campus = v
        else if (/Success Team|Advisor/i.test(label)) pushUnique(pii.advisors, v)
      })
      if (g || values.length) i++
      continue
    }
    const prog = /^(Courses|Milestones) Progress\s*\|(.*)$/i.exec(line)
    if (prog) {
      const nums = [...(prog[2] ?? '').matchAll(/(\d+)\s*(taken|registered|remaining)/gi)]
      for (const m of nums) {
        const n = Number(m[1])
        const k = (m[2] ?? '').toLowerCase()
        if (/^Courses/i.test(prog[1] ?? '')) {
          if (k === 'taken') progress.taken = n
          else if (k === 'registered') progress.registered = n
          else progress.remaining = n
        } else if (k === 'taken') progress.milestonesTaken = n
        else if (k === 'remaining') progress.milestonesRemaining = n
      }
      continue
    }
    const gpaCell = cells.findIndex((c) => /^(?:PGPA|CGPA)$/i.test(c))
    if (gpaCell >= 0) {
      const val = toNumber(cells[gpaCell + 1])
      const label = (cells[gpaCell] ?? '').toUpperCase()
      if (val !== undefined) {
        if (label === 'CGPA') progress.cgpa = val
        else if (root) root.pgpa = val
      }
      const cr = cells.map((c) => /^(\d+(?:\.\d+)?)\s+credits?$/i.exec(c)).find(Boolean)
      if (label === 'PGPA' && cr && root && root.creditsApplied === undefined) root.creditsApplied = Number(cr[1])
      continue
    }

    // ---- program headings (bracketed code containing a hyphen)
    const progHead = /^(?:\d{1,3}\s*\|\s*)*(.+?)\s*\[([A-Z0-9]+-[A-Z0-9-]+)\](.*)$/.exec(line)
    if (progHead && !/^(?:Take|Course|Courses|Following)/i.test(line) && !/\bwith attribute\b/i.test(line)) {
      const title = (progHead[1] ?? '').replace(/\s*\|\s*$/, '').trim()
      const code = progHead[2] ?? ''
      const planned = /Only available in Planned View/i.test(progHead[3] ?? '')
      const badgeCell = /^(\d{1,3})\s*\|/.exec(line)
      const badge = badgeCell ? Number(badgeCell[1]) : undefined
      const kind: RequirementBlock['kind'] = /-MINOR$/i.test(code)
        ? 'minor'
        : /-(?:CERT|CRT|CERTIFICATE)\b/i.test(code)
          ? 'certificate'
          : hasDegree
            ? 'major'
            : 'degree'
      if (kind === 'degree') {
        hasDegree = true
        pushUnique((student.program ??= []), title)
      } else if (kind === 'major') pushUnique((student.majors ??= []), title)
      else if (kind === 'minor') {
        if (planned) pushUnique((student.plannedPrograms ??= []), title)
        else pushUnique((student.minors ??= []), title)
      }
      const b = addHeading(title, kind, badge, { code })
      if (planned) b.rawLines.push('Only available in Planned View')
      continue
    }
    const core = /^(?:\d{1,3}\s*\|\s*)*(Mason Core\b.*?)(?:\s*\|.*)?$/i.exec(line)
    if (core) {
      const coreTitle = core[1] ?? 'Mason Core'
      const badgeCell = /^(\d{1,3})\s*\|/.exec(line)
      const b = addHeading(coreTitle, 'core', badgeCell ? Number(badgeCell[1]) : undefined, {})
      const cat = /Catalog\s+(\d{4})/i.exec(coreTitle)
      if (cat) b.rawLines.push(`Catalog ${cat[1]}`)
      continue
    }

    // ---- degree description / applied version
    const applied = /^Applied Version:\s*Catalog\s+(\d{4})/i.exec(line)
    if (applied) {
      if (root) root.rawLines.push(line)
      if (root && root.kind === 'major') student.catalogYear = applied[1]
      const dm = cells.slice(1).map((c) => c.replace(/^[•\s]+/, ''))
      if (dm[0] && !student.degree) student.degree = dm[0]
      continue
    }
    if (/^Catalog Term:/i.test(line)) {
      if (root) root.rawLines.push(line)
      continue
    }
    if (root && root.kind === 'degree' && root.children.length === 0 && !root.rawLines.length && /(?:Bachelor|Master|Associate|Doctor|Certificate)[^|]*Catalog\s+\d{4}/i.test(line)) {
      const d = /((?:Bachelor|Master|Associate|Doctor|Certificate)[^|]*?)\s*(?:\||$)/i.exec(line)
      if (d?.[1]) student.degree = d[1].replace(/\s*Catalog.*$/i, '').trim()
      const cy = /Catalog\s+(\d{4})(?!\s*&\s*Forward)/i.exec(line)
      if (cy && !student.catalogYear) student.catalogYear = cy[1]
      root.rawLines.push(line)
      continue
    }

    // ---- status / grade continuation of the previous course line
    if (pending) {
      const st = cells.map((c) => STATUS_RE.exec(c)).find(Boolean)
      if (st && cells.every((c) => STATUS_RE.test(c) || GRADE_RE.test(c))) {
        pending.state = pending.state ?? statusToState(st[1] ?? '')
        pending.term = normalizeTerm(st[2]) || pending.term
        const gcell = cells.find((c) => GRADE_RE.test(c))
        if (gcell && pending.grade === null) pending.grade = normalizeGrade(gcell)
        continue
      }
      if (cells.length === 1 && GRADE_RE.test(cells[0] ?? '') && pending.grade === null) {
        pending.grade = normalizeGrade(cells[0] ?? null)
        continue
      }
    }

    // ---- course lines
    const course = parseCourseLine(line)
    if (course) {
      flushPending()
      finishRule()
      notCount = undefined
      const block = container()
      if (!block) {
        // course before any heading: attach to implicit root
        blockCount++
        const r = newBlock(blockCount, 'Audit', 'section')
        root = r
        cur = r
        roots.push(r)
      }
      pending = { block: container() as Block, code: course.code, title: course.title, credits: course.credits, state: course.state, term: course.term, grade: course.grade, line }
      continue
    }

    // ---- bare "150 Credits" style line without a badge: informational
    if (/^\d+(?:\.\d+)?\s+credits?\b/i.test(line) && !/^\d{1,3}\s*\|/.test(line)) {
      container()?.rawLines.push(line)
      continue
    }

    // ---- totals line under a heading: "30 | 120 Credits |  | 31 credits"
    const hp = headingParts(line)
    if (hp?.totalsLine && cur) {
      cur.creditsRequired = hp.totalsLine.required
      if (hp.totalsLine.applied !== undefined) cur.creditsApplied = hp.totalsLine.applied
      cur._hasTotals = true
      cur.rawLines.push(line)
      continue
    }

    // ---- rules
    const take = TAKE_RE.exec(line)
    if (take) {
      flushPending()
      finishRule()
      notCount = undefined
      const target = container()
      if (target) {
        const modeWord = (take[1] ?? 'at least').toLowerCase()
        rule = {
          target,
          mode: modeWord === 'at most' ? 'atMost' : 'atLeast',
          qty: Number(take[2]),
          unit: /^credit/i.test(take[3] ?? '') ? 'credits' : 'courses',
          lines: [line],
        }
        // anything after "match(es) the following:" on the same line is option text
        const after = /the following:?\s*(.*)$/i.exec(line)
        if (after?.[1]) rule.lines.push(after[1])
      }
      continue
    }
    if (/^Following courses will not count/i.test(line)) {
      flushPending()
      finishRule()
      notCount = container()
      continue
    }
    if (/^(?:Count courses only|Level:)/i.test(line) || /^Courses? with .*(?:may not count|grade)/i.test(line)) {
      flushPending()
      finishRule()
      notCount = undefined
      container()?.rawLines.push(line)
      continue
    }

    // ---- section headings
    let isHeading = false
    let h = hp
    if (h && h.title && (h.badge !== undefined || h.applied !== undefined)) isHeading = true
    else if (!notCount && !(rule && (isCodeListLine(line) || /[;,]$/.test(lines[i - 1] ?? ''))) && isLookaheadHeading(i)) {
      isHeading = true
      h = { title: cells[0] ?? line, extras: cells.slice(1) }
    }
    if (isHeading && h) {
      if (blockCount >= MAX_BLOCKS) {
        warn('The audit has more sections than can be read; the rest was kept as raw text.')
        container()?.rawLines.push(line)
        continue
      }
      const b = addHeading(h.title, 'section', h.badge, { applied: h.applied })
      if (h.extras.length) b.rawLines.push(h.extras.join(' | '))
      continue
    }

    // ---- everything else
    if (looksLikeInjection(line)) {
      if (!injectionFlagged) {
        injectionFlagged = true
        warn('The document contains text that looks like instructions to an AI. It was ignored.')
      }
      continue
    }
    if (/\b(?:exception|waiver|waived|substitut\w*|override)\b/i.test(line) && !/may not count/i.test(line)) {
      if (exceptions.length < 30) exceptions.push(line.slice(0, 240))
      container()?.rawLines.push(line.slice(0, 300))
      continue
    }
    if (rule && looksOptionLike(line, lines[i - 1] ?? '')) {
      rule.lines.push(line)
      continue
    }
    if (notCount) {
      notCount.notCounted.push(line.slice(0, 300))
      continue
    }
    flushPending()
    const target = container()
    if (target) target.rawLines.push(line.slice(0, 300))
  }
  flushPending()
  finishRule()

  // ---- derive status / stillNeeded (post-order)
  const derive = (b: Block): void => {
    for (const c of b.children) derive(c as Block)
    const taken = b.courses.filter((c) => c.state === 'taken' || c.state === 'transfer')
    const ip = b.courses.filter((c) => c.state === 'in_progress' || c.state === 'registered')
    const planned = b.courses.filter((c) => c.state === 'planned')
    const atLeast = b.rules.filter((r) => r.mode === 'atLeast')
    const credReq = atLeast.filter((r) => r.unit === 'credits').reduce((s, r) => s + r.quantity, 0)
    if (credReq > 0 && b.creditsRequired === undefined) b.creditsRequired = credReq
    if (b.creditsApplied === undefined && b.courses.length > 0) {
      b.creditsApplied = [...taken, ...ip].reduce((s, c) => s + c.credits, 0)
    }
    let own: RequirementStatus = 'unknown'
    const hasOwnEvidence = b.courses.length > 0 || b.rules.length > 0 || b._badge !== undefined
    if (b._badge !== undefined && b._badge > 0) own = 'incomplete'
    else if (b._badge === 0) own = 'complete'
    else if (b.courses.length > 0) {
      if (ip.length > 0 || planned.length > 0) own = 'in_progress'
      else if (atLeast.length === 0 || atLeast.every((r) => satisfied(r, taken))) own = 'complete'
      else own = 'incomplete'
      if (own === 'in_progress' && atLeast.some((r) => !satisfied(r, [...taken, ...ip]))) own = 'incomplete'
    } else if (atLeast.length > 0) own = 'incomplete'
    let status: RequirementStatus = hasOwnEvidence ? own : 'unknown'
    if (b.children.length > 0) {
      const childWorst = b.children.reduce<RequirementStatus>((acc, c) => worst(acc, c.status), 'complete')
      const allUnknown = b.children.every((c) => c.status === 'unknown')
      if (b._badge === undefined || b._badge === 0) {
        status = hasOwnEvidence && own !== 'unknown' ? worst(own, childWorst) : allUnknown ? 'unknown' : childWorst
      }
    }
    b.status = status
    if (status !== 'complete') {
      const open = b.rules.filter((r) => r.mode === 'atLeast' && !satisfied(r, taken))
      b.stillNeeded = { text: open.map((r) => r.text).join(' ; ').slice(0, 800), options: open }
    }
  }
  for (const r of roots) derive(r)

  // strip internal fields
  const clean = (b: Block): RequirementBlock => {
    const { _parent, _badge, _hasTotals, ...rest } = b
    void _parent
    void _badge
    void _hasTotals
    return { ...rest, children: b.children.map((c) => clean(c as Block)) }
  }
  const requirements = roots.map(clean)

  if (requirements.length === 0) warn('No program or requirement sections were found in the audit.')
  if (!student.program?.length && !student.majors?.length) warn('The degree program name was not found in the audit.')

  return { recognized, student, progress, requirements, exceptions, pii, warnings }
}

/** Does an otherwise unrecognised line look like the continuation of a rule's option list? */
function looksOptionLike(line: string, prev: string): boolean {
  return (
    isCodeListLine(line) ||
    /\[U[A-Z]{2,3}\]/.test(line) ||
    /^(?:Course|Courses)\s+(?:with|that)\b/i.test(line) ||
    /^with\s+attribute/i.test(line) ||
    /^[A-Z]{2,5} [A-Z]?\d/.test(line) ||
    /^\*+/.test(line) ||
    /[;,]$|\bor$/.test(prev) ||
    /^(?:[a-z]|or\b)/.test(line)
  )
}

/** Is a rule met by the given taken courses? Only decidable for explicit-code or attribute-free rules. */
function satisfied(r: StillNeededOption, taken: AppliedCourse[]): boolean {
  if (r.mode !== 'atLeast') return true
  // with an explicit course list only those courses count; otherwise anything applied to the block matches
  const explicit = r.codes.length > 0 && r.patterns.length === 0 && r.attributes.length === 0
  const pool = explicit ? taken.filter((c) => r.codes.includes(c.code)) : taken
  if (r.unit === 'credits') return pool.reduce((s, c) => s + c.credits, 0) >= r.quantity
  return pool.length >= r.quantity
}
