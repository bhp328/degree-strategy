import { useState } from 'react'
import type { FormEvent } from 'react'
import { parseTerm } from '../../lib/terms'
import { prereqText } from '../../ai/prereqs'
import type { PrereqExpr } from '../../lib/engine'
import { issueText } from '../issues'
import type { PCourse, Semester, Strategy } from '../model'
import { addCourse, courseLabel, moveCourse, removeCourse, setKind, swapCorePick } from '../plan'
import { coreCourse } from '../../plan/masonCore'
import { ordinalLabel, regularTermsDone } from '../planStrip'
import { useStore } from '../store'
import { isFairfax } from './Compare'
import { IconCheck, IconChev } from './Glyphs'

const kinds: Semester['kind'][] = ['study', 'leave', 'summer', 'intern']

const isOpenCourse = (c: PCourse): boolean => c.source === 'code-fill' || /^FREE\b/.test(c.code)
const isUpperOpen = (c: PCourse): boolean => /^FREE [34]/.test(c.code) || /상급|300번대|300\+|upper/i.test(c.why ?? '')
const hasRegisteredCourse = (term: Semester): boolean =>
  term.courses.some((c) => /이미 등록|already registered|대기|waitlist/i.test(c.why ?? ''))

type LaneKind = 'mk' | 'leave' | 'fx'
interface Lane {
  kind: LaneKind
  terms: Semester[]
  mkIndex: number
}

function laneKindOf(m: Semester): LaneKind {
  if (m.kind === 'leave' || (m.kind === 'intern' && m.courses.length === 0)) return 'leave'
  if (/fairfax/i.test(m.campus ?? '')) return 'fx'
  return 'mk'
}

function groupIntoLanes(semesters: readonly Semester[]): Lane[] {
  const lanes: Lane[] = []
  let mkCount = 0
  for (const m of semesters) {
    const kind = laneKindOf(m)
    const last = lanes[lanes.length - 1]
    if (last && last.kind === kind) last.terms.push(m)
    else lanes.push({ kind, terms: [m], mkIndex: kind === 'mk' ? ++mkCount : 0 })
  }
  return lanes
}

/** Compact summary helper retained for callers/tests. */
export function summarizeTermCourses(term: Semester, lang: 'ko' | 'en', t: (k: 'kind.leave' | 'ws.emptyTerm' | 'ws.codesMore', vars?: Record<string, string | number>) => string): { main: string; extra: number } {
  if (term.kind === 'leave') return { main: t('kind.leave'), extra: 0 }
  if (term.courses.length === 0) return { main: t('ws.emptyTerm'), extra: 0 }
  const open = term.courses.filter(isOpenCourse)
  const named = term.courses.filter((c) => !isOpenCourse(c))
  const openCr = open.reduce((n, c) => n + c.credits, 0)
  const hasUpperOpen = open.some((c) => /^FREE 3/.test(c.code))
  const openTag =
    openCr > 0
      ? lang === 'ko'
        ? `안 정한 과목 ${openCr}학점${hasUpperOpen ? ' (300번대 이상 포함)' : ''}`
        : `${openCr} cr to choose${hasUpperOpen ? ' (incl. 300+)' : ''}`
      : null
  const shown = named.slice(0, openTag ? 3 : 4).map((c) => c.code)
  const extra = Math.max(0, named.length - shown.length)
  if (openTag) shown.push(openTag)
  return { main: shown.join(' · '), extra }
}

/** "CDS 230 C+ · MATH 203 C+ · CDS 303 C+": what a course needs first, in the planner's own prerequisite data. */
export { prereqText }

export function openSlotText(c: PCourse, lang: 'ko' | 'en', t: (k: 'ws.placeholder' | 'ws.placeholderUp' | 'ws.codeFill' | 'ws.codeFillUp' | 'ws.credits', vars?: Record<string, string | number>) => string): string {
  const upper = isUpperOpen(c)
  const note = c.why?.trim() ?? ''
  if (note && !/^졸업 학점 채우기$|^Credits to reach 120$/i.test(note)) {
    const upperSuffix = upper && !/상급|300번대|300\+|upper/i.test(note) ? (lang === 'ko' ? ' · 300번대 이상' : ' · 300+ upper') : ''
    return lang === 'ko' ? `안 정함 · ${note}${upperSuffix}` : `Open · ${note}${upperSuffix}`
  }
  if (c.source === 'code-fill' || /^FREE\b/.test(c.code)) {
    return lang === 'ko'
      ? `안 정함${upper ? ' · 300번대 이상' : ''}`
      : `Open slot${upper ? ' · 300+ upper' : ''}`
  }
  return courseLabel(c, t, false)
}

/**
 * A Mason Core course code picked from the official list: marked "suggested, you can change it", with the other
 * courses of the same list as one-tap swaps.
 */
export function CorePick({ strategy, term, index, course, compact = false }: { strategy: Strategy; term: string; index: number; course: PCourse; compact?: boolean }) {
  const { edit, busy, lang } = useStore()
  const ko = lang === 'ko'
  const alts = course.alts ?? []
  return (
    <>
      <span className="pick-main">
        <b title={coreCourse(course.code)?.title}>{course.code}</b>
        <span className="pick-tag">{ko ? '추천 · 바꿀 수 있어요' : 'Suggested · changeable'}</span>
      </span>
      {!compact && course.why ? <span className="pick-why">{course.why}</span> : null}
      <span className="pick-alts">
        {alts.length ? (
          <>
            {ko ? '다른 후보' : 'Or'}
            {alts.map((a) => (
              <button
                key={a}
                type="button"
                className="pick-alt num"
                disabled={!!busy}
                title={coreCourse(a)?.title}
                aria-label={ko ? `${course.code} 대신 ${a}` : `${a} instead of ${course.code}`}
                onClick={() => edit(strategy.id, (plan) => swapCorePick(plan, term, index, a), `${course.code} → ${a}`)}
              >
                {a}
              </button>
            ))}
          </>
        ) : ko ? (
          '학과 계획 권장 과목'
        ) : (
          "program's recommended course"
        )}
      </span>
    </>
  )
}

export function TermPlan({ strategy }: { strategy: Strategy }) {
  const s = useStore()
  const { t, profile, lang } = s
  const ko = lang === 'ko'
  const evaluation = s.evals.get(strategy.id)
  const doneTerms = profile ? regularTermsDone(profile.attempts) : 0

  // Precompute ordinal index & Fairfax index for each semester
  let regCount = doneTerms
  let fxCount = 0
  const meta = new Map<string, { ord: number | null; fxNum: number | null }>()
  for (const term of strategy.semesters) {
    const isRegStudy = term.kind === 'study' && (term.courses.length > 0 || parseTerm(term.term)?.season !== 'Summer')
    const ord = isRegStudy ? ++regCount : null
    const fxNum = isFairfax(term) ? ++fxCount : null
    meta.set(term.term, { ord, fxNum })
  }

  const lanes = groupIntoLanes(strategy.semesters)

  return (
    <div className="tl board-lanes">
      {lanes.map((lane, laneIdx) => {
        const laneTitle =
          lane.kind === 'leave'
            ? ko
              ? '휴학·군복무'
              : 'Leave / Military leave'
            : lane.kind === 'fx'
              ? ko
                ? 'Fairfax 전환 (필수 2학기)'
                : 'Fairfax transition (2 required terms)'
              : lane.mkIndex > 1
                ? ko
                  ? 'Songdo 복학 후'
                  : 'Songdo (after leave)'
                : ko
                  ? 'Songdo 캠퍼스'
                  : 'Songdo campus'

        const regularInLane = lane.terms.filter((m) => m.kind === 'study').length
        const laneCount =
          lane.kind === 'leave'
            ? ko
              ? `${lane.terms.length}학기 · 0학점`
              : `${lane.terms.length} term${lane.terms.length > 1 ? 's' : ''} · 0 cr`
            : lane.kind === 'fx'
              ? ko
                ? `정규 ${regularInLane}학기`
                : `${regularInLane} regular`
              : ko
                ? `${lane.terms.length}학기`
                : `${lane.terms.length} term${lane.terms.length > 1 ? 's' : ''}`

        return (
          <section className={`lane lane-${lane.kind}`} key={`${lane.kind}-${laneIdx}`} aria-label={laneTitle}>
            <div className="lane-head">
              <span className={`lane-pill${lane.kind === 'fx' ? ' fx' : lane.kind === 'leave' ? ' lv' : ''}`}>{laneTitle}</span>
              <span className="lane-line" aria-hidden="true" />
              <span className="lane-count num">{laneCount}</span>
            </div>

            <div className="cards">
              {lane.terms.map((term) => {
                const isLeave = term.kind === 'leave' || (term.kind === 'intern' && term.courses.length === 0)
                const isSummer = term.kind === 'summer' || parseTerm(term.term)?.season === 'Summer'
                const fx = isFairfax(term)
                const isGrad = evaluation?.gradTerm === term.term
                const cr = term.kind === 'leave' ? 0 : term.courses.reduce((n, c) => n + c.credits, 0)
                const info = meta.get(term.term)
                const termIssues = evaluation?.issuesByTerm.get(term.term) ?? []
                const hasReg = hasRegisteredCourse(term)

                const subParts: string[] = []
                if (isLeave) {
                  subParts.push(ko ? (term.kind === 'intern' ? '인턴십 (수강 없음)' : '휴학·군복무 (0학점)') : term.kind === 'intern' ? 'Internship (no classes)' : 'Leave / Military (0 cr)')
                } else {
                  if (isSummer) {
                    subParts.push(ko ? '여름학기 (5주)' : 'Summer (5 wk)')
                  } else if (term.kind === 'intern') {
                    subParts.push(ko ? '인턴십 병행' : 'Internship')
                  } else if (info?.ord) {
                    subParts.push(ordinalLabel(info.ord, lang))
                  }
                  if (fx && info?.fxNum) {
                    subParts.push(ko ? `Fairfax #${info.fxNum}` : `Fairfax #${info.fxNum}`)
                  }
                  if (hasReg) {
                    subParts.push(ko ? '등록·대기 포함' : 'Incl. registered')
                  }
                }

                return (
                  <article
                    key={term.term}
                    className={`sem${isSummer ? ' summer' : ''}${fx ? ' fx' : ''}${isLeave ? ' leave' : ''}${isGrad ? ' grad-card' : ''}`}
                  >
                    <div className="sem-h num">
                      <b>
                        {term.term}
                        {isGrad ? (
                          <span className="grad-pill">
                            <IconCheck size={11} />
                            {ko ? '졸업' : 'Grad'}
                          </span>
                        ) : null}
                      </b>
                      <span>
                        {cr}
                        {ko ? '학점' : ' cr'}
                      </span>
                    </div>

                    <div className="sem-sub">{subParts.join(' · ')}</div>

                    {!isLeave ? (
                      <div className="load-bar" aria-hidden="true">
                        <i style={{ width: `${Math.min(100, (cr / 18) * 100)}%` }} />
                      </div>
                    ) : (
                      <div className="leave-break" aria-hidden="true" />
                    )}

                    {!isLeave ? (
                      <ul className="clist">
                        {term.courses.length === 0 ? (
                          <li className="open empty">{t('ws.emptyTerm')}</li>
                        ) : (
                          term.courses.map((course, idx) =>
                            course.source === 'core-pick' ? (
                              <li className="pick" key={`${course.code}-${idx}`}>
                                <CorePick strategy={strategy} term={term.term} index={idx} course={course} />
                                <small className="num pick-cr">{course.credits}cr</small>
                                {s.prereqs[course.code] ? (
                                  <span className="pre-chain">
                                    {ko ? '먼저: ' : 'After: '}
                                    {prereqText(s.prereqs[course.code] as PrereqExpr, ko)}
                                  </span>
                                ) : null}
                              </li>
                            ) : isOpenCourse(course) ? (
                              <li className="open" key={`${course.code}-${idx}`}>
                                {openSlotText(course, lang, t)}
                                <small className="num">{course.credits}cr</small>
                              </li>
                            ) : (
                              <li key={`${course.code}-${idx}`} className={s.prereqs[course.code] ? 'has-pre' : undefined}>
                                {course.code}
                                <small className="num">{course.credits}cr</small>
                                {s.prereqs[course.code] ? (
                                  <span className="pre-chain">
                                    {ko ? '먼저: ' : 'After: '}
                                    {prereqText(s.prereqs[course.code] as PrereqExpr, ko)}
                                  </span>
                                ) : null}
                              </li>
                            ),
                          )
                        )}
                      </ul>
                    ) : null}

                    {termIssues.length > 0 ? (
                      <div className="sem-issues">
                        {termIssues.map((issue, i) => (
                          <p key={i} className={`term-issue ${issue.severity}`}>
                            {issueText(issue, lang)}
                          </p>
                        ))}
                      </div>
                    ) : null}

                    <details className="sem-edit">
                      <summary className="sem-edit-btn">
                        {ko ? '수정' : 'Edit'}
                        <IconChev />
                      </summary>
                      <TermEditor strategy={strategy} term={term} />
                    </details>
                  </article>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}

function TermEditor({ strategy, term }: { strategy: Strategy; term: Semester }) {
  const { t, edit, busy } = useStore()
  const [invalid, setInvalid] = useState(false)
  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const data = new FormData(form)
    const code = String(data.get('code')).trim()
    const credits = Number(data.get('credits'))
    const updated = addCourse(strategy, term.term, code, credits)
    setInvalid(!updated)
    if (!updated) return
    edit(strategy.id, () => updated, code)
    form.reset()
  }
  return (
    <fieldset className="term-editor" disabled={!!busy} aria-label={term.term}>
      <label>
        {t('ws.editKind')}{' '}
        <select
          value={term.kind}
          onChange={(e) => {
            const kind = e.target.value as Semester['kind']
            edit(strategy.id, (plan) => setKind(plan, term.term, kind), `${term.term} · ${t(`kind.${kind}`)}`)
          }}
        >
          {kinds.map((kind) => (
            <option key={kind} value={kind}>
              {t(`kind.${kind}`)}
            </option>
          ))}
        </select>
      </label>
      {term.kind === 'leave' && term.courses.length > 0 ? <p className="muted">{t('ws.pausedCourses')}</p> : null}
      {term.kind !== 'leave' ? (
        <>
          <ul className="edit-courses">
            {term.courses.map((course, i) => {
              const name = courseLabel(course, t, false)
              return (
                <li key={i}>
                  <span>
                    <b>{name}</b> · {course.credits} {t('ws.credits')}
                    {course.source === 'code-fill' ? <small>{t('ws.codeFillNote')}</small> : course.why ? <small>{course.why}</small> : null}
                  </span>
                  <select
                    value=""
                    aria-label={`${name} · ${t('ws.moveTo')}`}
                    onChange={(e) => {
                      const target = e.target.value
                      edit(strategy.id, (plan) => moveCourse(plan, term.term, i, target), `${name} · ${term.term} → ${target}`)
                    }}
                  >
                    <option value="" disabled>
                      {t('ws.move')}
                    </option>
                    {strategy.semesters
                      .filter((m) => m.term !== term.term && m.kind !== 'leave')
                      .map((m) => (
                        <option key={m.term}>{m.term}</option>
                      ))}
                  </select>
                  <button
                    type="button"
                    className="btn sm"
                    aria-label={`${name} · ${t('ws.remove')}`}
                    onClick={() => edit(strategy.id, (plan) => removeCourse(plan, term.term, i), `${name} · ${t('ws.remove')}`)}
                  >
                    {t('ws.remove')}
                  </button>
                </li>
              )
            })}
          </ul>
          <form className="addrow" onSubmit={add}>
            <input name="code" required maxLength={24} placeholder="CDS 302" aria-label={t('ws.addCode')} />
            <input name="credits" required type="number" min="1" max="18" defaultValue="3" aria-label={t('ws.addCredits')} />
            <button className="btn sm">{t('ws.addBtn')}</button>
          </form>
          {invalid ? (
            <p role="alert" className="field-err">
              {t('ws.badCode')}
            </p>
          ) : null}
        </>
      ) : null}
    </fieldset>
  )
}
