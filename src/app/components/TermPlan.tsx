import { useState } from 'react'
import type { FormEvent } from 'react'
import { issueText } from '../issues'
import type { Semester, Strategy } from '../model'
import { addCourse, courseLabel, moveCourse, removeCourse, setKind } from '../plan'
import { useStore } from '../store'
import { isFairfax, sqKind } from './Compare'
import { IconChev, Sq } from './Glyphs'

const kinds: Semester['kind'][] = ['study', 'leave', 'summer', 'intern']

const isOpenCourse = (c: Semester['courses'][number]): boolean => c.source === 'code-fill' || /^FREE\b/.test(c.code)

/** Compact summary for a semester row: named courses first, then open/FREE slots grouped into one clear badge. */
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
        ? `과목 미정 ${openCr}학점${hasUpperOpen ? ' (상급 300+ 포함)' : ''}`
        : `${openCr} cr to choose${hasUpperOpen ? ' (incl. 300+)' : ''}`
      : null
  const shown = named.slice(0, openTag ? 3 : 4).map((c) => c.code)
  const extra = Math.max(0, named.length - shown.length)
  if (openTag) shown.push(openTag)
  return { main: shown.join(' · '), extra }
}

export function TermPlan({ strategy }: { strategy: Strategy }) {
  const s = useStore()
  const { t } = s
  const evaluation = s.evals.get(strategy.id)

  return <ol className="tl">
    {strategy.semesters.map((term) => {
      const cr = term.kind === 'leave' ? 0 : term.courses.reduce((n, c) => n + c.credits, 0)
      const summary = summarizeTermCourses(term, s.lang, t)
      return (
      <li className={term.kind === 'leave' ? 'lv' : ''} key={term.term}>
        <details>
          <summary className="rowbtn">
            <span className="t-term num">
              {term.term}
              <small>
                {term.campus || t(`kind.${term.kind}`)}
                <span className="cr-m"> · {cr}{t('ws.credits')}</span>
              </small>
            </span>
            <span className="mk"><Sq kind={sqKind(term)} fx={isFairfax(term)} grad={evaluation?.gradTerm === term.term} /></span>
            <span className="codes">
              {summary.main}
              {summary.extra > 0 ? <em> {t('ws.codesMore', { n: summary.extra })}</em> : null}
            </span>
            <span className="cr num">{cr} <small>{t('ws.credits')}</small></span>
            <span className="edit-hint">{s.lang === 'ko' ? '수정' : 'Edit'}<IconChev /></span>
          </summary>
          <TermEditor strategy={strategy} term={term} />
          {(evaluation?.issuesByTerm.get(term.term) ?? []).map((issue, i) => (
            <p key={i} className={`term-issue ${issue.severity}`}>{issueText(issue, s.lang)}</p>
          ))}
        </details>
      </li>
      )
    })}
  </ol>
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
  return <fieldset className="term-editor" disabled={!!busy} aria-label={term.term}>
    <label>{t('ws.editKind')} <select value={term.kind} onChange={(e) => {
      const kind = e.target.value as Semester['kind']
      edit(strategy.id, (plan) => setKind(plan, term.term, kind), `${term.term} · ${t(`kind.${kind}`)}`)
    }}>{kinds.map((kind) => <option key={kind} value={kind}>{t(`kind.${kind}`)}</option>)}</select></label>
    {term.kind === 'leave' && term.courses.length > 0 ? <p className="muted">{t('ws.pausedCourses')}</p> : null}
    {term.kind !== 'leave' ? <>
      <ul className="edit-courses">{term.courses.map((course, i) => {
        const name = courseLabel(course, t, false)
        return <li key={i}>
          <span><b>{name}</b> · {course.credits} {t('ws.credits')}{course.source === 'code-fill' ? <small>{t('ws.codeFillNote')}</small> : course.why ? <small>{course.why}</small> : null}</span>
          <select value="" aria-label={`${name} · ${t('ws.moveTo')}`} onChange={(e) => {
            const target = e.target.value
            edit(strategy.id, (plan) => moveCourse(plan, term.term, i, target), `${name} · ${term.term} → ${target}`)
          }}>
            <option value="" disabled>{t('ws.move')}</option>
            {strategy.semesters.filter((m) => m.term !== term.term && m.kind !== 'leave').map((m) => <option key={m.term}>{m.term}</option>)}
          </select>
          <button type="button" className="btn sm" aria-label={`${name} · ${t('ws.remove')}`} onClick={() => edit(strategy.id, (plan) => removeCourse(plan, term.term, i), `${name} · ${t('ws.remove')}`)}>{t('ws.remove')}</button>
        </li>
      })}</ul>
      <form className="addrow" onSubmit={add}>
        <input name="code" required maxLength={24} placeholder="CDS 302" aria-label={t('ws.addCode')} />
        <input name="credits" required type="number" min="1" max="18" defaultValue="3" aria-label={t('ws.addCredits')} />
        <button className="btn sm">{t('ws.addBtn')}</button>
      </form>
      {invalid ? <p role="alert" className="field-err">{t('ws.badCode')}</p> : null}
    </> : null}
  </fieldset>
}
