import { useMemo, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { computeStanding, GRADUATION_CREDITS } from '../../lib/engine'
import { compareTerms, normalizeTerm } from '../../lib/terms'
import { normalizeCode } from '../../lib/textUtil'
import type { AcademicProfile, CourseAttempt, RequirementBlock } from '../../lib/types'
import type { TFn } from '../i18n'
import { creditRingLabel } from '../ring'
import { useStore } from '../store'
import { TopBar } from './Chrome'
import { IconCheck, IconPlus, IconWarn } from './Glyphs'
import { MajorNotice } from './MajorNotice'

const GRADES = ['', 'A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D', 'F', 'W', 'S', 'P', 'T']

function Ring({ value, total, label }: { value: number; total: number; label: string }) {
  const r = 33
  const c = 2 * Math.PI * r
  const frac = Math.max(0, Math.min(1, value / total))
  return (
    <div className="ring" role="img" aria-label={label}>
      <svg viewBox="0 0 76 76">
        <circle className="tr" cx="38" cy="38" r={r} fill="none" strokeWidth="5" />
        <circle className="pg" cx="38" cy="38" r={r} fill="none" strokeWidth="5" strokeDasharray={`${(frac * c).toFixed(1)} ${c.toFixed(1)}`} />
      </svg>
      <b className="num">
        {Math.round(value)}
        <small>/ {total}</small>
      </b>
    </div>
  )
}

export function RingFor({ profile, t }: { profile: AcademicProfile; t: TFn }) {
  const st = useMemo(() => computeStanding(profile.attempts), [profile.attempts])
  const label = useMemo(() => creditRingLabel(profile, t), [profile, t])
  return <Ring value={st.earnedCredits} total={GRADUATION_CREDITS} label={label} />
}

function StatusGlyph({ status }: { status: RequirementBlock['status'] }) {
  if (status === 'complete') return <span className="rs ok"><IconCheck size={12} /></span>
  if (status === 'in_progress')
    return (
      <span className="rs">
        <svg viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="4.6" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M6 1.4a4.6 4.6 0 0 0 0 9.2z" fill="currentColor" /></svg>
      </span>
    )
  if (status === 'incomplete')
    return (
      <span className="rs">
        <svg viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="4.6" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
      </span>
    )
  return (
    <span className="rs">
      <svg viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="4.6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2.2 1.9" /></svg>
    </span>
  )
}

function flatten(blocks: readonly RequirementBlock[], depth = 0, out: { b: RequirementBlock; depth: number }[] = []): { b: RequirementBlock; depth: number }[] {
  for (const b of blocks) {
    out.push({ b, depth })
    if (depth < 1) flatten(b.children, depth + 1, out)
  }
  return out
}

export function ProfileCheck() {
  const s = useStore()
  const { t } = s
  const profile = s.profile
  const fileRef = useRef<HTMLInputElement>(null)
  const [showAllReqs, setShowAllReqs] = useState(false)
  const [newCode, setNewCode] = useState('')
  const [newCredits, setNewCredits] = useState('3')
  const [newTerm, setNewTerm] = useState('')
  const [newGrade, setNewGrade] = useState('')
  const [codeBad, setCodeBad] = useState(false)

  const standing = useMemo(() => (profile ? computeStanding(profile.attempts) : null), [profile])
  const groups = useMemo(() => {
    if (!profile) return []
    const m = new Map<string, { i: number; a: CourseAttempt }[]>()
    profile.attempts.forEach((a, i) => {
      const k = a.status === 'transfer' || a.status === 'test' ? '~transfer' : a.term || '~none'
      const list = m.get(k)
      if (list) list.push({ i, a })
      else m.set(k, [{ i, a }])
    })
    const keys = [...m.keys()].sort((x, y) => {
      if (x.startsWith('~') || y.startsWith('~')) return x.startsWith('~') ? (y.startsWith('~') ? x.localeCompare(y) : -1) : 1
      return compareTerms(x, y)
    })
    return keys.map((k) => ({ term: k, rows: m.get(k) ?? [] }))
  }, [profile])

  if (!profile || !standing) return null
  const p = profile

  const patch = (fn: (d: AcademicProfile) => AcademicProfile): void => s.setProfile(fn(structuredClone(p)))
  const setAttempt = (i: number, change: Partial<CourseAttempt>): void =>
    patch((d) => {
      const a = d.attempts[i]
      if (a) d.attempts[i] = { ...a, ...change, qualityPoints: undefined }
      return d
    })
  const setGrade = (i: number, g: string): void => {
    const a = p.attempts[i]
    if (!a) return
    const grade = g === '' ? null : g
    let status = a.status
    if (status === 'in_progress' && grade) status = 'completed'
    else if (status === 'completed' && !grade) status = 'in_progress'
    setAttempt(i, { grade, status })
  }
  const remove = (i: number): void =>
    patch((d) => {
      d.attempts.splice(i, 1)
      return d
    })
  const add = (e: FormEvent): void => {
    e.preventDefault()
    const code = normalizeCode(newCode)
    if (!code) {
      setCodeBad(true)
      return
    }
    setCodeBad(false)
    const grade = newGrade || null
    patch((d) => {
      d.attempts.push({
        code,
        title: '',
        term: normalizeTerm(newTerm),
        credits: Number(newCredits) > 0 ? Number(newCredits) : 3,
        grade,
        status: grade ? 'completed' : 'in_progress',
      })
      return d
    })
    setNewCode('')
  }
  const setStudent = (k: 'major' | 'catalog' | 'campus', v: string): void =>
    patch((d) => {
      if (k === 'major') {
        d.student.majors = v.trim() ? [v] : []
        d.student.program = []
        d.student.degree = undefined
      }
      else if (k === 'catalog') d.student.catalogYear = v || undefined
      else d.student.campus = v || undefined
      return d
    })
  const onAddPdf = (e: ChangeEvent<HTMLInputElement>): void => {
    if (e.target.files?.length) void s.loadFiles([...e.target.files])
    e.target.value = ''
  }

  const reqs = flatten(p.requirements)
  const shownReqs = showAllReqs ? reqs : reqs.slice(0, 8)
  const major = p.student.majors[0] ?? p.student.program[0] ?? ''

  return (
    <div className="page">
      <TopBar onBrand={() => s.go('landing')} />
      <main className="wrap">
        <div className="top">
          <h1 className="h1">{t('prof.title')}</h1>
          <p className="h1-sub">{t('prof.sub')}</p>
          <MajorNotice />
          {s.isSample ? (
            <p className="sample-tag">
              <b>{t('prof.sample')}</b> · {t('prof.sampleNote')}
            </p>
          ) : null}
        </div>

        <section className="sum" aria-label={t('prof.credits')}>
          <div className="ring-wrap">
            <RingFor profile={p} t={t} />
            <span className="cap">{t('prof.credits')}</span>
          </div>
          <dl className="stats">
            <div><dt>{t('prof.gpa')}</dt><dd className="num">{standing.gpa?.toFixed(2) ?? '—'}</dd></div>
            <div><dt>{t('prof.upper')}</dt><dd className="num">{standing.upperLevelCredits}</dd></div>
            <div><dt>{t('prof.inprog')}</dt><dd className="num">{standing.inProgressCredits}</dd></div>
          </dl>
        </section>

        <section className="fields" aria-label={t('prof.major')}>
          <label>
            <span>{t('prof.major')}</span>
            <input value={major} onChange={(e) => setStudent('major', e.target.value)} />
          </label>
          <label>
            <span>{t('prof.catalog')}</span>
            <input value={p.student.catalogYear ?? ''} onChange={(e) => setStudent('catalog', e.target.value)} />
          </label>
          <label>
            <span>{t('prof.campus')}</span>
            <input value={p.student.campus ?? ''} onChange={(e) => setStudent('campus', e.target.value)} />
          </label>
        </section>

        {p.warnings.length > 0 ? (
          <section className="warns" aria-label={t('prof.warn')}>
            {p.warnings.slice(0, 6).map((w, i) => (
              <p key={i} className="warn">
                <IconWarn />
                <span>{w.message}</span>
              </p>
            ))}
          </section>
        ) : null}

        <section aria-label={t('prof.reqs')}>
          <div className="h2">
            {t('prof.reqs')}
            <span className="grow" />
            <button type="button" className="link" onClick={() => fileRef.current?.click()}>
              {t('prof.addPdf')}
            </button>
            <input ref={fileRef} type="file" accept="application/pdf,.pdf" multiple className="sr" onChange={onAddPdf} tabIndex={-1} aria-hidden="true" />
          </div>
          {reqs.length === 0 ? (
            <p className="muted pad">{t('prof.reqNone')}</p>
          ) : (
            <ul className="reqs">
              {shownReqs.map(({ b, depth }, i) => {
                const frac = b.creditsRequired ? Math.min(1, (b.creditsApplied ?? 0) / b.creditsRequired) : null
                const label = t(b.status === 'complete' ? 'prof.complete' : b.status === 'in_progress' ? 'prof.inProgress' : b.status === 'incomplete' ? 'prof.remaining' : 'prof.unknown')
                return (
                  <li key={`${b.id}-${i}`} className={`req st-${b.status}`} style={{ paddingLeft: depth * 18 }}>
                    <StatusGlyph status={b.status} />
                    <span className="req-t">
                      {b.title}
                      <span className="sr"> — {label}</span>
                    </span>
                    {frac !== null ? (
                      <span className="bar" role="img" aria-label={`${b.creditsApplied ?? 0} / ${b.creditsRequired}`}>
                        <i style={{ width: `${frac * 100}%` }} />
                      </span>
                    ) : (
                      <span className="bar none" aria-hidden="true" />
                    )}
                    <span className="req-n num">{frac !== null ? `${b.creditsApplied ?? 0}/${b.creditsRequired}` : label}</span>
                  </li>
                )
              })}
            </ul>
          )}
          {reqs.length > 8 ? (
            <button type="button" className="link pad" onClick={() => setShowAllReqs(!showAllReqs)}>
              {showAllReqs ? t('prof.showLess') : t('prof.showMore')}
            </button>
          ) : null}
        </section>

        <section aria-label={t('prof.courses')}>
          <div className="h2">{t('prof.courses')}</div>
          {p.attempts.length === 0 ? <p className="muted pad">{t('prof.empty')}</p> : null}
          {groups.map((g) => (
            <div className="term-group" key={g.term}>
              <h3 className="term-h num">{g.term === '~transfer' ? t('prof.transfer') : g.term === '~none' ? '—' : g.term}</h3>
              <ul className="courses">
                {g.rows.map(({ i, a }) => (
                  <li key={i} className="crow">
                    <span className="c-code">{a.code}</span>
                    <span className="c-title">{a.title}</span>
                    <span className="c-cr num">{a.credits}</span>
                    <select aria-label={`${a.code} ${t('prof.grade')}`} value={a.grade ?? ''} onChange={(e) => setGrade(i, e.target.value)}>
                      {GRADES.map((g2) => (
                        <option key={g2} value={g2}>
                          {g2 || t('prof.noGrade')}
                        </option>
                      ))}
                      {a.grade && !GRADES.includes(a.grade) ? <option value={a.grade}>{a.grade}</option> : null}
                    </select>
                    <button type="button" className="icon-btn" onClick={() => remove(i)} aria-label={`${a.code} ${t('prof.remove')}`}>
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <form className="addrow" onSubmit={add}>
            <input aria-label={t('prof.code')} placeholder={t('prof.badCode')} value={newCode} onChange={(e) => setNewCode(e.target.value)} aria-invalid={codeBad} />
            <input aria-label={t('prof.credit')} className="w-cr num" inputMode="numeric" value={newCredits} onChange={(e) => setNewCredits(e.target.value)} />
            <input aria-label={t('prof.term')} className="w-term" placeholder="Fall 2026" value={newTerm} onChange={(e) => setNewTerm(e.target.value)} />
            <select aria-label={t('prof.grade')} value={newGrade} onChange={(e) => setNewGrade(e.target.value)}>
              {GRADES.map((g2) => (
                <option key={g2} value={g2}>
                  {g2 || t('prof.noGrade')}
                </option>
              ))}
            </select>
            <button type="submit" className="btn sm">
              <IconPlus /> {t('prof.add')}
            </button>
          </form>
          {codeBad ? <p className="field-err" role="alert">{t('prof.badCode')}</p> : null}
        </section>
      </main>
      <div className="actionbar">
        <button type="button" className="btn primary lg" onClick={() => s.go('goal')}>
          {t('prof.confirm')}
        </button>
      </div>
    </div>
  )
}
