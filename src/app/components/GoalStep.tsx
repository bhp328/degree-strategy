import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store'
import { awayLength, upcomingTerms, type Aim, type FairfaxPlan, type NextPlan, type QuickAnswers } from '../quick'
import { resolveProgram } from '../../ai/knowledge'
import { computeStanding } from '../../lib/engine'
import { cellKind, changeLine, fastest, lossLine, ordinalLabel, ordinals, regularTermsDone, shortTerm, stripColumns } from '../planStrip'
import { StepBar, TopBar } from './Chrome'
import { RingFor } from './ProfileCheck'
import { FindingList } from './Findings'
import { HelpLinks } from './HelpLinks'
import { MajorNotice } from './MajorNotice'
import { useSendConsent, useStoreConsent } from '../consent'
import { ConsentPrompt, PrivacyNotice, SendConsent } from './PrivacyNotice'

/**
 * v2 goal step (docs/DESIGN-v2.md): no typing needed. The automatic diagnosis and code-built plans show first;
 * tap answers become planner constraints at once (the preview updates live, no AI). AI advice is optional.
 */

function useElapsed(startedAt: number | undefined): number {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!startedAt) return
    const tick = (): void => setN(Math.floor((Date.now() - startedAt) / 1000))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [startedAt])
  return n
}

/** Segmented choice. With `none`, nothing lit means the default and tapping the lit option clears it (keeps each row at 3 options). */
function Chips<T extends string | number | null>({ label, hint, value, options, onPick, disabled, none }: { label: string; hint?: string; value: T | T[]; options: { v: T; label: string }[]; onPick: (v: T) => void; disabled?: boolean; none?: T }) {
  const on = (v: T) => (Array.isArray(value) ? value.includes(v) : value === v)
  return (
    <div className="q-row" role="group" aria-label={label}>
      <span className="q-label">
        {label}
        {hint ? <small className="muted"> · {hint}</small> : null}
      </span>
      <span className="seg">
        {options.map((o) => (
          <button key={String(o.v)} type="button" className={`chip${on(o.v) ? ' on' : ''}`} aria-pressed={on(o.v)} disabled={disabled} onClick={() => onPick(none !== undefined && on(o.v) ? none : o.v)}>
            {o.label}
          </button>
        ))}
      </span>
    </div>
  )
}

const L = {
  ko: {
    answer: '졸업 예상 · 학점 기준',
    fastest: '가장 빠른 길 (18학점·여름 포함)',
    standardFastest: '표준 속도 · 가장 빠른 길',
    standardLabel: '표준 속도 (15학점 · 여름 없음)',
    open: (n: number) => `과목 미정 ${n}학점 포함 · 요건 충족은 확인 필요`,
    plan: '계획',
    grad: '졸업',
    terms: (n: number, s: number, m: number) => `${n}학기${s ? ` · 여름 ${s}` : ''} · 최대 ${m}학점`,
    legend: { study: '송도 학기', fx: 'Fairfax 학기', summer: '여름', leave: '휴학·인턴' },
    live: '줄을 누르면 학기별 학점이 보여요',
    changed: '방금 바꾼 조건으로',
    dist: (name: string) => `${name} · 학기별 학점`,
    distNote: '학기당 학점은 계획마다 자동으로 정해요. 부담이 한 학기에 몰리지 않게 나눴어요.',
    away: { leave: '휴학', intern: '인턴' } as Record<string, string>,
    cr: (n: number) => `${n}학점`,
    summerTag: '여름',
    yourGrad: (o: string, summer: boolean) => (summer ? `${o} 뒤 여름학기에 졸업` : `${o}에 졸업`),
    findings: '먼저 볼 것',
    none: '자동으로 찾은 문제가 없어요.',
    ask: '조건 바꿔 보기',
    askNote: '누르면 위 졸업 시점이 바로 다시 계산돼요',
    next: '다음 학기',
    nextHint: '안 고르면 평소대로',
    nextOpts: { leave: '휴학', military: '군입대', intern: '인턴' } as Record<Exclude<NextPlan, 'study'>, string>,
    from: '언제부터',
    howLong: '몇 학기',
    nTerms: (n: number) => `${n}학기`,
    milDefault: '모름(3학기)',
    intern: '인턴 중 수업',
    internOpts: ['수업 없음', '6학점 병행'],
    fairfax: 'Fairfax',
    ffHint: '안 고르면 마지막 2학기 (송도생 필수)',
    ffOpts: { no: '안 감', lastTwo: '마지막 2학기', term: '학기 지정' } as Record<Exclude<FairfaxPlan, 'unsure'>, string>,
    tell: '내 상황 알려주기',
    tellNote: 'AI가 이 글을 읽고 계획을 고쳐요. 등록한 과목을 적으면 위 표에도 바로 반영돼요.',
    aims: '목표 (여러 개)',
    aimOpts: { fast: '빨리 졸업', gpa: 'GPA 올리기', transfer: '편입', career: '취업·인턴' } as Record<Aim, string>,
    more: '더 적고 싶은 말',
    morePh: '예: Spring 2027 등록: MATH 203, CDS 302 / 수학이 약해요 / MATH 114 성적 아직 안 나옴 / 2029년 편입 고민 중',
    advise: 'AI 상담 받기',
    plansOnly: '계획만 보기',
    profile: '프로필 확인',
    credits: '취득',
    inprog: '수강 중',
    upper: '상급 300+',
    phases: ['기록과 조건을 정리하고 있어요', '계획들을 비교하고 있어요', '위험과 다음 할 일을 찾고 있어요', '거의 다 됐어요 · 보통 30초 안팎'],
    cancel: '취소',
    needConsent: '필수 동의 2개 체크하기 ↓',
  },
  en: {
    answer: 'Projected graduation · by credits',
    fastest: 'fastest path (up to 18 cr + summer)',
    standardFastest: 'standard pace · fastest path',
    standardLabel: 'Standard pace (15 cr · no summer)',
    open: (n: number) => `Includes ${n} cr not yet chosen · requirements need checking`,
    plan: 'Plan',
    grad: 'Graduate',
    terms: (n: number, s: number, m: number) => `${n} terms${s ? ` · ${s} summer` : ''} · max ${m} cr`,
    legend: { study: 'Songdo term', fx: 'Fairfax term', summer: 'Summer', leave: 'Leave/intern' },
    live: 'Tap a row to see credits per term',
    changed: 'After your change',
    dist: (name: string) => `${name} · credits per term`,
    distNote: 'Each plan sets its own credits per term and spreads the load so no term is overloaded.',
    away: { leave: 'Leave', intern: 'Intern' } as Record<string, string>,
    cr: (n: number) => `${n} cr`,
    summerTag: 'Summer',
    yourGrad: (o: string, summer: boolean) => (summer ? `Graduate in the summer after ${o}` : `Graduate in ${o}`),
    findings: 'Look at these first',
    none: 'No issues found automatically.',
    ask: 'Try other conditions',
    askNote: 'Tapping one recalculates graduation above at once',
    next: 'Next term',
    nextHint: 'none = study as usual',
    nextOpts: { leave: 'Leave', military: 'Military', intern: 'Internship' } as Record<Exclude<NextPlan, 'study'>, string>,
    from: 'Starting',
    howLong: 'How many terms',
    nTerms: (n: number) => `${n} term${n > 1 ? 's' : ''}`,
    milDefault: 'Not sure (3)',
    intern: 'Classes while interning',
    internOpts: ['No classes', '6 credits'],
    fairfax: 'Fairfax',
    ffHint: 'none = last 2 terms (required at Mason Korea)',
    ffOpts: { no: 'No', lastTwo: 'Last 2 terms', term: 'A specific term' } as Record<Exclude<FairfaxPlan, 'unsure'>, string>,
    tell: 'Tell us your situation',
    tellNote: 'The AI reads this and adjusts the plan. Courses you registered for show in the table at once.',
    aims: 'Goals (any)',
    aimOpts: { fast: 'Graduate sooner', gpa: 'Raise GPA', transfer: 'Transfer', career: 'Jobs/internships' } as Record<Aim, string>,
    more: 'Anything else',
    morePh: 'e.g. Registered for Spring 2027: MATH 203, CDS 302 / weak in math / a grade still pending / thinking of transferring',
    advise: 'Get AI advice',
    plansOnly: 'Just show plans',
    profile: 'Check profile',
    credits: 'Earned',
    inprog: 'In progress',
    upper: 'Upper 300+',
    phases: ['Organizing your record and answers', 'Comparing the plans', 'Finding risks and next steps', 'Almost done · usually about 30s'],
    cancel: 'Cancel',
    needConsent: 'Check 2 required consents ↓',
  },
}

export function GoalStep() {
  const s = useStore()
  const ko = s.lang === 'ko'
  const l = L[ko ? 'ko' : 'en']
  const q = s.quick
  const profile = s.profile
  const touched = useRef(false)
  const extra = s.goalExtra
  const setExtra = (v: string): void => {
    touched.current = true
    s.setGoalExtra(v)
  }
  const running = s.busy?.kind === 'analyze'
  const elapsed = useElapsed(running ? s.busy?.startedAt : undefined)
  const set = (patch: Partial<QuickAnswers>): void => {
    touched.current = true
    s.setQuick({ ...q, ...patch })
  }
  const [sendOn] = useSendConsent()
  const [storeOn] = useStoreConsent()
  const sendOk = sendOn && storeOn
  const terms = upcomingTerms(s.nextTerm, 6)
  const away = q.next !== 'study'
  const st = useMemo(() => (profile ? computeStanding(profile.attempts) : null), [profile])
  const cols = useMemo(() => stripColumns(s.preview), [s.preview])
  const best = fastest(s.preview)
  const standard = s.preview.find((p) => p.id === 'standard')
  const loss = lossLine(s.preview, ko ? 'ko' : 'en')
  const openMax = s.preview.reduce((m, p) => Math.max(m, p.openCredits), 0)
  const kinds = new Set(s.preview.flatMap((p) => p.strip.map(cellKind)))
  const phase = l.phases[elapsed < 6 ? 0 : elapsed < 15 ? 1 : elapsed < 30 ? 2 : 3]
  const done = useMemo(() => (profile ? regularTermsDone(profile.attempts) : 0), [profile])
  const [pick, setPick] = useState<string | null>(null)
  const shown = s.preview.find((p) => p.id === pick)
  const lastOrd = (p: typeof best): number | null => (p ? (ordinals(p.strip, done).filter((x) => x !== null).at(-1) ?? null) : null)
  const bestOrd = lastOrd(best)
  const stdOrd = lastOrd(standard)
  // say what the last change did to graduation, right where the answer is
  const grad = best?.graduationTerm ?? ''
  const prevGrad = useRef(grad)
  const [change, setChange] = useState('')
  useEffect(() => {
    if (touched.current) setChange(changeLine(prevGrad.current, grad, ko ? 'ko' : 'en'))
    prevGrad.current = grad
  }, [grad, q, extra, ko])
  const major = profile ? (resolveProgram(profile.student)?.name ?? profile.student.majors[0] ?? profile.student.program[0] ?? '') : ''

  return (
    <div className="page">
      <TopBar onBrand={() => s.go('landing')} />
      <main className="wrap goal g2">
        <StepBar at={2} />
        <div className="g2-grid">
          <aside className="g2-rail" aria-label={l.profile}>
            <div className="who">
              <b>{major}</b>
              {s.isSample ? <span className="sample-tag">{s.t('prof.sample')}</span> : null}
            </div>
            {profile ? <RingFor profile={profile} t={s.t} /> : null}
            {st ? (
              <dl className="g2-stats num">
                <div><dt>GPA</dt><dd>{st.gpa === null ? '–' : st.gpa.toFixed(2)}</dd></div>
                {st.inProgressCredits > 0 ? <div><dt>{l.inprog}</dt><dd>+{st.inProgressCredits}</dd></div> : null}
                <div><dt>{l.upper}</dt><dd>{st.upperLevelCredits} / 45</dd></div>
              </dl>
            ) : null}
            <button type="button" className="link" onClick={() => s.go('profile')}>
              {l.profile} →
            </button>
            <MajorNotice compact />
          </aside>

          <div className="g2-main">
            {best ? (
              <section className="g2-answer" aria-live="polite">
                <h1 className="label">{l.answer}</h1>
                <p className="big num">
                  {best.graduationTerm}{' '}
                  <small>{standard && standard.graduationTerm === best.graduationTerm ? l.standardFastest : l.fastest}</small>
                </p>
                {bestOrd ? <p className="ord">{l.yourGrad(ordinalLabel(bestOrd, ko ? 'ko' : 'en'), best.strip.filter((m) => (m.credits ?? 0) > 0).at(-1)?.kind === 'summer')}</p> : null}
                {standard && standard.graduationTerm !== best.graduationTerm ? (
                  <p className="std-grad num">
                    <b>{l.standardLabel}:</b> {standard.graduationTerm}
                    {stdOrd ? ` (${ordinalLabel(stdOrd, ko ? 'ko' : 'en')})` : ''}
                  </p>
                ) : null}
                {change ? (
                  <p className="change" key={change}>
                    <b>{l.changed}</b> {change}
                  </p>
                ) : null}
                {loss ? <p className="loss">{loss}</p> : null}
                {openMax > 0 ? <p className="muted small">{l.open(openMax)}</p> : null}
              </section>
            ) : null}

            {s.preview.length > 0 ? (
              <section className="g2-plans" aria-label={l.plan} style={{ ['--cols' as string]: cols.length }}>
                <div className="g2-head" aria-hidden="true">
                  <span className="label">{l.plan}</span>
                  <span className="g2-strip">
                    {cols.map((c) => (
                      <span key={c}>
                        {shortTerm(c).slice(0, 2)}
                        <br />
                        {shortTerm(c).slice(2)}
                      </span>
                    ))}
                  </span>
                  <span className="label g2-grad">{l.grad}</span>
                </div>
                {s.preview.map((p) => {
                  const byTerm = new Map(p.strip.map((m) => [m.term, m]))
                  return (
                    <button type="button" key={p.id} className={`g2-row${p.id === best?.id ? ' best' : ''}${p.id === shown?.id ? ' sel' : ''}`} aria-expanded={p.id === shown?.id} aria-controls="g2-dist" onClick={() => setPick(pick === p.id ? null : p.id)}>
                      <div className="g2-name">
                        <b>
                          {p.name} <span className="chev" aria-hidden="true" />
                        </b>
                        <small className="muted">{l.terms(p.terms, p.summers, p.maxLoad)}</small>
                      </div>
                      <span className="g2-strip" role="img" aria-label={p.strip.map((m) => `${m.term} ${l.legend[cellKind(m) as keyof typeof l.legend] ?? ''}`).join(', ')}>
                        {cols.map((c) => (
                          <i key={c} className={`sq ${cellKind(byTerm.get(c))}`} />
                        ))}
                      </span>
                      <b className="g2-grad num">{p.graduationTerm}</b>
                    </button>
                  )
                })}
                <div className="g2-legend">
                  {(['study', 'fx', 'summer', 'leave'] as const)
                    .filter((k) => kinds.has(k))
                    .map((k) => (
                      <span key={k}>
                        <i className={`sq ${k}`} aria-hidden="true" />
                        {l.legend[k]}
                      </span>
                    ))}
                  <span className="live">{l.live}</span>
                </div>
                {shown ? (
                  <div className="g2-dist" id="g2-dist">
                    <p className="label">{l.dist(shown.name)}</p>
                    <ol>
                      {shown.strip.map((m, i) => {
                        const ord = ordinals(shown.strip, done)[i]
                        const cr = m.credits ?? 0
                        return (
                          <li key={m.term} className={cellKind(m)}>
                            <span className="t num">
                              {m.term}
                              <small>
                                {ord ? ordinalLabel(ord, ko ? 'ko' : 'en') : m.kind === 'summer' ? l.summerTag : (l.away[m.kind] ?? l.away.leave)}
                                {m.campus === 'Fairfax' && shown.strip.some((x) => x.campus === 'Songdo') ? ' · Fairfax' : ''}
                              </small>
                            </span>
                            <span className="bar" aria-hidden="true">
                              <i style={{ width: `${Math.min(100, (cr / 18) * 100)}%` }} />
                            </span>
                            <span className="c num">{cr > 0 ? l.cr(cr) : '–'}</span>
                          </li>
                        )
                      })}
                    </ol>
                    <p className="muted small">{l.distNote}</p>
                  </div>
                ) : null}
              </section>
            ) : null}

            <div className="g2-inputs">
            <section className="g2-sec quick" aria-label={l.ask}>
              <h2 className="h2">
                {l.ask} <small className="muted">{l.askNote}</small>
              </h2>
              <Chips label={l.next} hint={l.nextHint} none={'study' as NextPlan} value={q.next} disabled={running} options={(['leave', 'military', 'intern'] as const).map((v) => ({ v: v as NextPlan, label: l.nextOpts[v] }))} onPick={(v) => set({ next: v, awayTerms: undefined })} />
              {away ? (
                <div className="q-sub">
                  <Chips label={l.from} value={q.awayStart ?? s.nextTerm} disabled={running} options={terms.slice(0, 3).map((v) => ({ v, label: v }))} onPick={(v) => set({ awayStart: v })} />
                  <Chips
                    label={l.howLong}
                    value={q.awayTerms ?? (q.next === 'military' ? 0 : awayLength(q))}
                    disabled={running}
                    options={q.next === 'military' ? [{ v: 0, label: l.milDefault }, ...[2, 4].map((v) => ({ v, label: l.nTerms(v) }))] : [1, 2, 3].map((v) => ({ v, label: l.nTerms(v) }))}
                    onPick={(v) => set({ awayTerms: v === 0 ? undefined : v })}
                  />
                  {q.next === 'intern' ? <Chips label={l.intern} value={q.internClasses ? 1 : 0} disabled={running} options={[0, 1].map((v) => ({ v, label: l.internOpts[v] as string }))} onPick={(v) => set({ internClasses: v === 1 })} /> : null}
                </div>
              ) : null}
              <Chips label={l.fairfax} hint={l.ffHint} none={'unsure' as FairfaxPlan} value={q.fairfax} disabled={running} options={(['no', 'lastTwo', 'term'] as const).map((v) => ({ v: v as FairfaxPlan, label: l.ffOpts[v] }))} onPick={(v) => set({ fairfax: v })} />
              {q.fairfax === 'term' ? (
                <div className="q-sub">
                  <Chips label={l.from} value={q.fairfaxTerm ?? ''} disabled={running} options={terms.slice(0, 3).map((v) => ({ v, label: v }))} onPick={(v) => set({ fairfaxTerm: v })} />
                </div>
              ) : null}
            </section>

            <section className="g2-sec tell" aria-label={l.tell}>
              <h2 className="h2">{l.tell}</h2>
              <p className="muted small">{l.tellNote}</p>
              <Chips label={l.aims} value={q.aims} disabled={running} options={(['fast', 'gpa', 'transfer', 'career'] as Aim[]).map((v) => ({ v, label: l.aimOpts[v] }))} onPick={(v) => set({ aims: q.aims.includes(v) ? q.aims.filter((x) => x !== v) : [...q.aims, v] })} />
              <textarea className="goal-text" rows={5} value={extra} maxLength={2000} disabled={running} placeholder={l.morePh} aria-label={l.more} onChange={(e) => setExtra(e.target.value)} />
            </section>
            </div>

            <section className="g2-sec" aria-label={l.findings}>
              <h2 className="h2">{l.findings}</h2>
              {s.localFindings.length === 0 ? <p className="muted">{l.none}</p> : <FindingList items={s.localFindings} t={s.t} max={4} />}
            </section>

            <HelpLinks />

            <PrivacyNotice profile={s.profile} goal={s.goalFor(extra)} lang={s.lang} />
            <ConsentPrompt lang={s.lang} disabled={running} onContinue={() => void s.runAdvise(extra)} />

            <div id="ai-consent">
              <SendConsent lang={s.lang} disabled={running} />
            </div>
            <div className="g2-act">
              {!running && !sendOk ? (
                <button type="button" className="link need" onClick={() => document.getElementById('ai-consent')?.scrollIntoView({ block: 'center', behavior: 'smooth' })}>
                  {l.needConsent}
                </button>
              ) : null}
              {running ? (
                <div className="progress" role="status" aria-live="polite">
                  <span className="phase">
                    <i className="spin" aria-hidden="true" />
                    {phase} <span className="muted num">{elapsed}s</span>
                  </span>
                  <button type="button" className="btn" onClick={s.cancel}>
                    {l.cancel}
                  </button>
                </div>
              ) : (
                <div className="row-actions">
                  <button type="button" className="btn lg" onClick={() => s.showPlans(extra)}>
                    {l.plansOnly}
                  </button>
                  <button type="button" className="btn primary lg" disabled={!sendOk} onClick={() => void s.runAdvise(extra)}>
                    {l.advise}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
