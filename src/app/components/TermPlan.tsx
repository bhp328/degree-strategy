import { useState } from 'react'
import type { FormEvent } from 'react'
import { issueText } from '../issues'
import type { Semester, Strategy } from '../model'
import { addCourse, isPlaceholder, moveCourse, removeCourse, setKind } from '../plan'
import { useStore } from '../store'
import { isFairfax, sqKind } from './Compare'
import { IconChev, Sq } from './Glyphs'

const kinds: Semester['kind'][] = ['study', 'leave', 'summer', 'intern']

export function TermPlan({ strategy }: { strategy: Strategy }) {
  const s = useStore()
  const { t } = s
  const evaluation = s.evals.get(strategy.id)
  const courseName = (code: string, credits?: number) => isPlaceholder(code) ? `${t(code.startsWith('FREE 3') ? 'ws.placeholderUp' : 'ws.placeholder')}${credits ? ` ${credits}${t('ws.credits')}` : ''}` : code

  return <ol className="tl">
    {strategy.semesters.map((term) => (
      <li className={term.kind === 'leave' ? 'lv' : ''} key={term.term}>
        <details>
          <summary className="rowbtn">
            <span className="t-term num">{term.term}<small>{term.campus || t(`kind.${term.kind}`)}</small></span>
            <span className="mk"><Sq kind={sqKind(term)} fx={isFairfax(term)} grad={evaluation?.gradTerm === term.term} /></span>
            <span className="codes">
              {term.kind === 'leave' ? t('kind.leave') : term.courses.slice(0, 3).map((c) => courseName(c.code, c.credits)).join(' · ') || t('ws.emptyTerm')}
              {term.kind !== 'leave' && term.courses.length > 3 ? <em> {t('ws.codesMore', { n: term.courses.length - 3 })}</em> : null}
            </span>
            <span className="cr num">{term.kind === 'leave' ? 0 : term.courses.reduce((n, c) => n + c.credits, 0)} <small>{t('ws.credits')}</small></span>
            <span className="edit-hint">{s.lang === 'ko' ? '계획 수정' : 'Edit plan'}<IconChev /></span>
          </summary>
          <TermEditor strategy={strategy} term={term} />
          {(evaluation?.issuesByTerm.get(term.term) ?? []).map((issue, i) => (
            <p key={i} className={`term-issue ${issue.severity}`}>{issueText(issue, s.lang)}</p>
          ))}
        </details>
      </li>
    ))}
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
        const name = isPlaceholder(course.code) ? t(course.code.startsWith('FREE 3') ? 'ws.placeholderUp' : 'ws.placeholder') : course.code
        return <li key={i}>
          <span><b>{name}</b> · {course.credits} {t('ws.credits')}{course.why ? <small>{course.why}</small> : null}</span>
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
