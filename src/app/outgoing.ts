import type { AnalyzeRequest, Lang } from './apiTypes'

/**
 * What an AI request contains, derived from the real request object (src/ai/context.ts builds it), so the
 * privacy panel cannot drift from what is sent. Every key of `context` must be described here; the test
 * fails when a new field is added without a line for it.
 */
export interface OutgoingItem {
  id: string
  label: string
  count?: number
  samples: string[]
}

type Ctx = AnalyzeRequest['context']

const L: Record<string, Record<Lang, string>> = {
  goal: { ko: '내가 적은 고민 (이름·학번은 자동으로 가려요)', en: 'Your goal text (names and IDs are masked automatically)' },
  asOf: { ko: '오늘 날짜', en: "Today's date" },
  student: { ko: '전공·카탈로그 연도·캠퍼스·학년', en: 'Program, catalog year, campus, class standing' },
  standing: { ko: '학점·GPA 숫자와 다음 학기', en: 'Credit and GPA numbers, next term' },
  completed: { ko: '들은 과목 (과목코드·성적·학기, 과목명 없음)', en: 'Completed courses (code, grade, term; no titles)' },
  inProgress: { ko: '수강 중인 과목', en: 'Courses in progress' },
  transfer: { ko: '편입·시험으로 인정받은 과목', en: 'Transfer and test credit' },
  remaining: { ko: '남은 졸업 조건', en: 'Remaining requirements' },
  satisfied: { ko: '이미 채운 조건 이름', en: 'Names of completed requirements' },
  chains: { ko: '먼저 들어야 하는 과목 순서', en: 'Prerequisite chains' },
  exceptions: { ko: 'Audit에 적힌 예외·면제', en: 'Exceptions and waivers quoted from the audit' },
  notes: { ko: '참고 메모 (빠진 자료, 군휴학 등)', en: 'Data notes (missing documents, leave assumptions)' },
  codeFindings: { ko: '자동으로 찾은 확인할 점', en: 'Checks already found by code' },
  policyIds: { ko: '적용할 학교 규정 번호 (서버가 공개된 규정 문구를 붙여요)', en: 'Policy ids (the server adds the public rule text)' },
}

/** Ids that have a label (used by the test). */
export const L_IDS = new Set(Object.keys(L))

/** Context keys that are display settings, not student data. */
export const NOT_DATA = new Set(['ruleChars'])

const cut = (s: string, n = 64): string => (s.length > n ? `${s.slice(0, n - 1)}…` : s)
const list = (xs: readonly string[], n = 3): string[] => xs.slice(0, n).map((x) => cut(x))

export function describeOutgoing(req: AnalyzeRequest, lang: Lang): OutgoingItem[] {
  const c: Ctx = req.context
  const label = (id: string): string => L[id]?.[lang] ?? id
  const items: OutgoingItem[] = [{ id: 'goal', label: label('goal'), count: req.goal.length, samples: [cut(req.goal, 80)] }]
  const add = (id: string, samples: string[], count?: number): void => {
    items.push({ id, label: label(id), samples, ...(count === undefined ? {} : { count }) })
  }
  const s = c.standing
  for (const key of Object.keys(c) as (keyof Ctx)[]) {
    if (NOT_DATA.has(key)) continue
    switch (key) {
      case 'asOf':
        add(key, [c.asOf])
        break
      case 'student':
        add(key, [[c.student.program, c.student.catalogYear, c.student.campus, c.student.classStanding].filter(Boolean).join(' · ')].map((x) => cut(x, 110)))
        break
      case 'standing':
        add(key, [`GPA ${s.gpa === null ? '-' : s.gpa.toFixed(2)} · ${s.earnedCredits} cr · ${s.inProgressCredits} cr in progress · next ${s.nextTerm}`])
        break
      case 'completed':
      case 'inProgress':
      case 'transfer':
      case 'remaining':
      case 'satisfied':
      case 'chains':
      case 'exceptions':
      case 'notes':
      case 'codeFindings':
      case 'policyIds':
        if (c[key].length > 0) add(key, list(c[key]), c[key].length)
        break
      default:
        // A field this panel does not know yet: still shown, so it is never silently omitted.
        add(String(key), [cut(JSON.stringify(c[key] ?? ''), 80)])
    }
  }
  return items
}

export const NOT_SENT: Record<Lang, string> = {
  ko: '보내지 않는 것: PDF 속 이름·학번(G번호)·이메일·어드바이저 이름, PDF 원본, 과목명. 직접 적은 글의 학번·이메일·전화번호 형식은 지워서 보내지만, 다른 사람 이름 같은 내용은 걸러지지 않으니 적지 마세요.',
  en: 'Never sent: the name, student (G) number, email and advisor name in your PDFs, the PDF files, and course titles. In text you type, ID, email and phone formats are removed; other personal details are not, so leave them out.',
}
