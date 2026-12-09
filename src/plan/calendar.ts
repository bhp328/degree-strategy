/**
 * Dated decision calendar: the next few things a student must decide or file, with dates
 * from the Mason Korea three-year calendar and policy facts (src/knowledge/policies.json).
 * Code computes every date; nothing here is guessed by AI.
 */
import cal from '../knowledge/mkCalendar.json' with { type: 'json' }
import { parseTerm } from '../lib/terms.ts'

type Lang = 'ko' | 'en'

interface TermDates {
  registrationBegins: string | null
  firstDay: string | null
  lastAdd: string | null
  drop100: string | null
  examsEnd: string | null
  conferral: string | null
}

const TERMS = cal.terms as Record<string, TermDates>
export const MK_CALENDAR_SOURCE: string = cal.source

export const termDates = (term: string): TermDates | undefined => TERMS[term]

export interface CalItem {
  /** ISO date when known; null = "before X" with no published date. */
  date: string | null
  /** Display text for when (e.g. "12/13 (일) 23:55", "Fall 2027 시작 전"). */
  when: string
  what: string
  why?: string
  url?: string
}

export interface CalendarInput {
  today: string
  lang: Lang
  /** The next regular term the plan starts with (e.g. "Spring 2027"). */
  nextTerm: string
  semesters: readonly { term: string; kind: string; campus?: string | null }[]
  gradTerm?: string | null
  gpa: number | null
  earned: number
  inProgress: number
  mkStudent: boolean
  military?: boolean
  waitlisted?: readonly string[]
  /** First gate from grade branches: "MATH 114" needs "C" for "MATH 203". */
  gate?: { code: string; minGrade: string; unlocks: string } | null
}

const URL = {
  deans: 'https://masonkorea.gmu.edu/scholarships-detail/scholarships-overview',
  military: 'https://masonkorea.gmu.edu/advising-and-course-registration/korean-military-information/korean-military-information',
  fairfax: 'https://masonkorea.gmu.edu/campus-transition',
  grad: 'https://registrar.gmu.edu/students/graduation/graduation-timelines/',
  waitlist: 'https://registrar.gmu.edu/topics/waitlists/',
}

const KO_DOW = ['일', '월', '화', '수', '목', '금', '토']
const EN_DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const EN_MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function fmtDate(iso: string, lang: Lang, thisYear?: number): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number]
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  const yr = thisYear && thisYear === y ? '' : lang === 'ko' ? `${y}. ` : `, ${y}`
  return lang === 'ko' ? `${yr}${m}/${d} (${KO_DOW[dow]})` : `${EN_DOW[dow]} ${EN_MON[m - 1]} ${d}${yr}`
}

/** Regular term before `term` ("Spring 2027" → "Fall 2026"). */
export function prevRegular(term: string): string | null {
  const t = parseTerm(term)
  if (!t) return null
  if (t.season === 'Spring') return `Fall ${t.year - 1}`
  if (t.season === 'Fall') return `Spring ${t.year}`
  return `Spring ${t.year}`
}

export function decisionCalendar(inp: CalendarInput): CalItem[] {
  const ko = inp.lang === 'ko'
  const year = Number(inp.today.slice(0, 4))
  const out: CalItem[] = []
  const at = (iso: string) => fmtDate(iso, inp.lang, year)
  const cur = prevRegular(inp.nextTerm)
  const curD = cur ? termDates(cur) : undefined
  const nextD = termDates(inp.nextTerm)

  // 1. Dean's Merit (Mason Korea, published deadline)
  const DM = '2026-12-13'
  if (inp.mkStudent && inp.gpa !== null && inp.gpa >= 3.5 && inp.earned + inp.inProgress >= 30 && inp.today <= DM) {
    out.push({
      date: DM,
      when: `${at(DM)} 23:55`,
      what: ko ? "Dean's Merit 장학금 신청 마감" : "Dean's Merit scholarship application deadline",
      why: ko ? `조건: 누적 GPA 3.5 이상 · 30학점 이상. 지금 ${inp.gpa.toFixed(2)} · ${inp.earned + inp.inProgress}학점(수강 중 포함)` : `Needs GPA 3.5+ and 30+ credits. Now ${inp.gpa.toFixed(2)} · ${inp.earned + inp.inProgress} cr incl. in progress`,
      url: URL.deans,
    })
  }

  // 2. Grades post → decide by branch
  if (curD?.examsEnd && inp.today <= curD.examsEnd && inp.inProgress > 0) {
    const g = inp.gate
    out.push({
      date: curD.examsEnd,
      when: ko ? `${at(curD.examsEnd)} 기말 끝 → 성적 나오면 바로` : `${at(curD.examsEnd)} exams end → as soon as grades post`,
      what: g
        ? ko
          ? `${g.code} 성적 확인: ${g.minGrade} 이상이면 계획대로, 아래면 ${g.code} 재수강·${g.unlocks} 미루기`
          : `Check ${g.code}: ${g.minGrade} or better keeps the plan; below → retake ${g.code}, move ${g.unlocks} later`
        : ko
          ? `${cur} 성적 확인 후 다음 학기 과목 다시 확인`
          : `Re-check next term once ${cur} grades post`,
      why: g ? (ko ? '위 "성적에 따라 달라져요" 표 참고' : 'See the grade table above') : undefined,
    })
  }

  // 3. Next term add deadline + refund drop
  if (nextD?.lastAdd && inp.today <= nextD.lastAdd) {
    const wl = inp.waitlisted?.length ? inp.waitlisted.join(', ') : ''
    out.push({
      date: nextD.lastAdd,
      when: at(nextD.lastAdd),
      what: wl
        ? ko
          ? `${inp.nextTerm} 추가 마감: ${wl} 대기 안 풀리면 대체 과목으로 등록`
          : `${inp.nextTerm} add deadline: if ${wl} stays waitlisted, register a backup`
        : ko
          ? `${inp.nextTerm} 과목 추가 마감`
          : `${inp.nextTerm} last day to add`,
      why: ko ? '대기는 자동 등록이 아니에요. 자리가 나면 오는 48시간 알림 안에 직접 등록' : 'Waitlists do not auto-enroll: register within the 48-hour override email',
      url: URL.waitlist,
    })
  }
  if (nextD?.drop100 && inp.today <= nextD.drop100) {
    out.push({
      date: nextD.drop100,
      when: at(nextD.drop100),
      what: ko ? `${inp.nextTerm} 100% 환불 받고 뺄 수 있는 마지막 날` : `${inp.nextTerm} last day to drop with 100% refund`,
    })
  }

  // 4. Leave (military) and return
  const sems = inp.semesters
  const firstLeave = sems.findIndex((m) => m.kind === 'leave')
  if (firstLeave >= 0) {
    const leave = sems[firstLeave]!
    const d = termDates(leave.term)
    out.push({
      date: null,
      when: inp.military ? (ko ? `${leave.term} 시작 전 (입대 전)` : `Before ${leave.term} (before enlisting)`) : ko ? `${leave.term} 시작 전` : `Before ${leave.term}`,
      what: inp.military
        ? ko
          ? '군휴학 신청: 입영통지서를 Mason Korea 학사팀(MKAA)에 제출'
          : 'Military leave: submit the enlistment notice to Mason Korea Academic Affairs'
        : ko
          ? '휴학 신청 (Advisor 승인)'
          : 'File the leave of absence (advisor approval)',
      why: d?.firstDay ? (ko ? `${leave.term} 개강 ${at(d.firstDay)}` : `${leave.term} starts ${at(d.firstDay)}`) : undefined,
      url: inp.military ? URL.military : undefined,
    })
    const back = sems.slice(firstLeave).find((m) => m.kind === 'study')
    if (back) {
      const bd = termDates(back.term)
      out.push({
        date: bd?.registrationBegins ?? null,
        when: bd?.registrationBegins ? at(bd.registrationBegins) : ko ? `${back.term} 개강 약 3개월 전` : `~3 months before ${back.term}`,
        what: ko ? `${back.term} 복학 수강신청 (전역일이 늦어지면 다음 학기로 밀려요)` : `${back.term} return registration (a later discharge pushes this a term)`,
      })
    }
  }

  // 5. Fairfax transition
  const ff = sems.find((m) => m.campus === 'Fairfax' && m.kind === 'study')
  if (ff && inp.mkStudent) {
    const before = prevRegular(ff.term)
    out.push({
      date: null,
      when: ko ? `${before ?? ff.term} 중` : `During ${before ?? ff.term}`,
      what: ko ? 'Fairfax Transition Application 제출 + Advisor와 두 학기 계획' : 'Submit the Fairfax Transition Application + plan both terms with an advisor',
      why: ko ? '공식 마감일은 공개되지 않았어요. Advisor에게 날짜를 물어보세요' : 'No published deadline: ask your advisor for the date',
      url: URL.fairfax,
    })
  }

  // 6. Graduation application (opens Nov 1 before a spring graduation)
  const gt = inp.gradTerm ? parseTerm(inp.gradTerm) : null
  if (gt) {
    const iso = gt.season === 'Spring' ? `${gt.year - 1}-11-01` : null
    out.push({
      date: iso,
      when: iso ? (ko ? `${at(iso)}부터` : `From ${at(iso)}`) : ko ? `${inp.gradTerm} 시작 전` : `Before ${inp.gradTerm}`,
      what: ko ? `${inp.gradTerm} 졸업 신청 (Patriot Web, 자동 아님)` : `Apply to graduate for ${inp.gradTerm} (Patriot Web, not automatic)`,
      url: URL.grad,
    })
  }

  return out
}
