import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store'
import { awayLength, conditionsLine, upcomingTerms, type Aim, type FairfaxPlan, type NextPlan, type QuickAnswers } from '../quick'
import { resolveProgram } from '../../ai/knowledge'
import { computeStanding } from '../../lib/engine'
import { cellKind, changeLine, fastest, lossLine, ordinalLabel, ordinals, regularTermsDone, shortTerm, stripColumns } from '../planStrip'
import { StepBar, TopBar } from './Chrome'
import { RingFor } from './ProfileCheck'
import { HelpLinks } from './HelpLinks'
import { MajorNotice } from './MajorNotice'
import { useSendConsent, useStoreConsent } from '../consent'
import { ConsentPrompt, PrivacyNotice, SendConsent } from './PrivacyNotice'
import { prefillLife, type LifeContext } from '../../ai/life'

/**
 * v2 goal step (docs/DESIGN-v2.md): no typing needed. The automatic diagnosis and code-built plans show first;
 * tap answers become planner constraints at once (the preview updates live, no AI). AI advice is optional.
 */

export function useElapsed(startedAt: number | undefined): number {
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
const LIFE_Q = {
  ko: {
    title: '나에 대해 (AI 전략용)',
    sub: '답한 만큼 AI 전략에 반영돼요. 모르면 건너뛰세요. 다시 누르면 선택이 풀려요.',
    prefilled: '성적표 기준으로 미리 골랐어요',
    afterGrad: ['졸업 후', { 'job-kr': '한국 취업', 'job-us': '미국 취업', 'grad-school': '대학원', undecided: '미정' }],
    transfer: ['편입', { yes: '지원할 거예요', maybe: '고민 중', no: '안 해요' }],
    usIntern: ['Fairfax에서 미국 인턴(CPT)', { yes: '꼭 하고 싶어요', maybe: '할 수도', no: '안 해요' }],
    gpaGoal: ['GPA 목표', { scholarship: '3.5 이상 (장학금)', keep: '떨어지지만 않게', none: '상관없어요' }],
    budget: ['추가 학비(여름·17학점 이상)', { tight: '최대한 피하기', normal: '도움 되면 괜찮아요', flexible: '빨리 끝나면 괜찮아요' }],
    workHours: ['주당 일·사업 시간', { '0': '없음', '10': '10시간', '20': '20시간', '30': '30시간+' }],
    risk: ['계획 스타일', { safe: '여유 있게', balanced: '중간', bold: '빡빡해도 빨리' }],
  },
  en: {
    title: 'About you (for the AI strategy)',
    sub: 'Each answer shapes the AI strategy. Skip what you do not know; tap again to clear.',
    prefilled: 'Pre-filled from your record',
    afterGrad: ['After graduation', { 'job-kr': 'Job in Korea', 'job-us': 'Job in the US', 'grad-school': 'Grad school', undecided: 'Undecided' }],
    transfer: ['Transfer', { yes: 'Will apply', maybe: 'Maybe', no: 'No' }],
    usIntern: ['US internship at Fairfax (CPT)', { yes: 'Want one', maybe: 'Maybe', no: 'No' }],
    gpaGoal: ['GPA goal', { scholarship: '3.5+ (scholarship)', keep: 'Keep it from dropping', none: 'No target' }],
    budget: ['Extra tuition (summer, 17+ cr)', { tight: 'Avoid it', normal: 'If it helps', flexible: 'Fine to finish sooner' }],
    workHours: ['Weekly work/business hours', { '0': 'None', '10': '10 h', '20': '20 h', '30': '30 h+' }],
    risk: ['Plan style', { safe: 'With slack', balanced: 'Balanced', bold: 'Heavy but faster' }],
  },
} as const

/** Life-context interview: 7 tap questions, each skippable (tap again to clear). */
function LifeQuestions({ life, onChange, disabled, ko, prefilled }: { life: LifeContext; onChange: (l: LifeContext) => void; disabled: boolean; ko: boolean; prefilled: boolean }) {
  const t = LIFE_Q[ko ? 'ko' : 'en']
  const keys = ['afterGrad', 'transfer', 'usIntern', 'gpaGoal', 'budget', 'workHours', 'risk'] as const
  return (
    <section className="g2-card life-card" aria-label={t.title}>
      <h2 className="h2">{t.title}</h2>
      <p className="g2-card-sub">{t.sub}</p>
      <div className="q-rows">
        {keys.map((k) => {
          const [label, opts] = t[k] as readonly [string, Record<string, string>]
          const cur = life[k] === undefined ? null : String(life[k])
          return (
            <Chips<string | null>
              key={k}
              label={label}
              hint={k === 'gpaGoal' && prefilled ? t.prefilled : undefined}
              value={cur}
              none={null}
              disabled={disabled}
              options={Object.entries(opts).map(([v, label]) => ({ v, label }))}
              onPick={(v) => {
                const next: LifeContext = { ...life }
                if (v === null) delete next[k]
                else (next as Record<string, unknown>)[k] = k === 'workHours' ? Number(v) : v
                onChange(next)
              }}
            />
          )
        })}
      </div>
    </section>
  )
}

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
    answer: '졸업 예상',
    fastest: '가장 빠른 길 · 최대 18학점',
    standardFastest: '표준 속도 · 15학점',
    standardLabel: '표준 속도 (15학점)',
    open: (n: number) => `아직 안 정한 과목 ${n}학점 포함`,
    plan: '계획',
    grad: '졸업',
    terms: (n: number, s: number, m: number) => `${n}학기째 졸업${s ? ` · 여름 ${s}` : ''} · 최대 ${m}학점`,
    legend: { study: '송도 학기', fx: 'Fairfax 학기', summer: '여름', leave: '휴학·인턴' },
    live: '행 클릭 시 학기별 학점',
    changed: '조건 변경',
    dist: (name: string) => `${name} · 학기별 학점`,
    distNote: '부담이 한 학기에 몰리지 않도록 자동으로 나눴어요.',
    away: { leave: '휴학', intern: '인턴' } as Record<string, string>,
    cr: (n: number) => `${n}학점`,
    summerTag: '여름',
    yourGrad: (o: string, summer: boolean) => (summer ? `${o} 뒤 여름 졸업` : `${o} 졸업`),
    ask: '조건 설정',
    askNote: '선택 즉시 위 졸업 시점이 다시 계산돼요.',
    next: '다음 학기',
    nextHint: '선택 안 함 = 정규 수강',
    nextOpts: { leave: '휴학', military: '군입대', intern: '인턴' } as Record<Exclude<NextPlan, 'study'>, string>,
    from: '시작 학기',
    howLong: '기간',
    nTerms: (n: number) => `${n}학기`,
    milDefault: '3학기 (기본)',
    intern: '인턴 중 수업',
    internOpts: ['수업 없음', '6학점 병행'],
    fairfax: 'Fairfax',
    ffHint: '기본 = 마지막 2학기',
    ffOpts: { no: '안 감', lastTwo: '마지막 2학기', term: '학기 지정' } as Record<Exclude<FairfaxPlan, 'unsure'>, string>,
    tell: '목표 · 메모',
    tellNote: 'AI 상담 시 반영돼요. 등록 과목은 위 표에도 즉시 적용됩니다.',
    aims: '우선순위 (복수 선택)',
    aimOpts: { fast: '빨리 졸업', gpa: 'GPA 관리', transfer: '편입', career: '취업·인턴' } as Record<Aim, string>,
    more: '추가 메모',
    morePh: '예: Spring 2027 등록: MATH 203, CDS 302 / 수학 부담 적게',
    advise: 'AI 전략 문서 받기',
    profile: '프로필 확인',
    credits: '취득',
    inprog: '수강 중',
    upper: '300번대 이상',
    phases: ['기록과 조건을 정리하고 있어요', '계획들을 비교하고 있어요', '위험과 다음 할 일을 찾고 있어요', '거의 다 됐어요 · 보통 30초 안팎'],
    cancel: '취소',
    needConsent: '필수 동의 2개 체크 ↓',
    results: '결과 보기',
    cond: '조건',
    sampleCond: '예시 학생 조건',
    change: '바꾸기',
    adv: '조건·메모 바꾸기',
    aiFold: 'AI 전략 문서 (선택) · 나에 대해 7가지',
  },
  en: {
    answer: 'Projected graduation',
    fastest: 'fastest · up to 18 cr',
    standardFastest: 'standard · 15 cr',
    standardLabel: 'Standard pace (15 cr)',
    open: (n: number) => `${n} cr open slots`,
    plan: 'Plan',
    grad: 'Graduate',
    terms: (n: number, s: number, m: number) => `semester ${n}${s ? ` · ${s} summer` : ''} · max ${m} cr`,
    legend: { study: 'Songdo', fx: 'Fairfax', summer: 'Summer', leave: 'Leave/intern' },
    live: 'Click a row for term credits',
    changed: 'Updated',
    dist: (name: string) => `${name} · credits per term`,
    distNote: 'Credits are balanced automatically to avoid heavy single-term loads.',
    away: { leave: 'Leave', intern: 'Intern' } as Record<string, string>,
    cr: (n: number) => `${n} cr`,
    summerTag: 'Summer',
    yourGrad: (o: string, summer: boolean) => (summer ? `Summer after ${o}` : `In ${o}`),
    ask: 'Conditions',
    askNote: 'Updates projected graduation above immediately.',
    next: 'Next term',
    nextHint: 'none = regular study',
    nextOpts: { leave: 'Leave', military: 'Military', intern: 'Internship' } as Record<Exclude<NextPlan, 'study'>, string>,
    from: 'Starting',
    howLong: 'Duration',
    nTerms: (n: number) => `${n} term${n > 1 ? 's' : ''}`,
    milDefault: '3 terms (default)',
    intern: 'Classes while interning',
    internOpts: ['No classes', '6 credits'],
    fairfax: 'Fairfax',
    ffHint: 'default = last 2 terms',
    ffOpts: { no: 'No', lastTwo: 'Last 2 terms', term: 'Specific term' } as Record<Exclude<FairfaxPlan, 'unsure'>, string>,
    tell: 'Goals & notes',
    tellNote: 'Used by AI advice; registered courses apply immediately.',
    aims: 'Priorities (multi-select)',
    aimOpts: { fast: 'Graduate sooner', gpa: 'Raise GPA', transfer: 'Transfer', career: 'Jobs/intern' } as Record<Aim, string>,
    more: 'Extra notes',
    morePh: 'e.g. Registered Spring 2027: MATH 203, CDS 302 / keep math load light',
    advise: 'Get my AI strategy',
    profile: 'Check profile',
    credits: 'Earned',
    inprog: 'In progress',
    upper: 'Upper 300+',
    phases: ['Organizing your record and answers', 'Comparing the plans', 'Finding risks and next steps', 'Almost done · usually about 30s'],
    cancel: 'Cancel',
    needConsent: 'Check 2 required consents ↓',
    results: 'See results',
    cond: 'Conditions',
    sampleCond: 'Sample student',
    change: 'Change',
    adv: 'Change conditions & notes',
    aiFold: 'AI strategy document (optional) · 7 questions about you',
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
  const touchedLife = useRef(false)
  // what the record already says (GPA -> scholarship goal) is pre-picked once; the student can change or clear it
  useEffect(() => {
    if (!profile || q.life) return
    const st0 = computeStanding(profile.attempts)
    s.setQuick({ ...q, life: prefillLife({ gpa: st0.gpa, mkStudent: /korea/i.test(profile.student.campus ?? '') }) })
  }, [profile, q, s])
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
  const [advOpen, setAdvOpen] = useState(false)
  const advRef = useRef<HTMLDetailsElement>(null)
  const cond = conditionsLine(q, s.nextTerm, ko ? 'ko' : 'en')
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
                {bestOrd || (standard && standard.graduationTerm !== best.graduationTerm) || openMax > 0 ? (
                  <p className="std-grad num">
                    {[
                      bestOrd ? l.yourGrad(ordinalLabel(bestOrd, ko ? 'ko' : 'en'), best.strip.filter((m) => (m.credits ?? 0) > 0).at(-1)?.kind === 'summer') : null,
                      standard && standard.graduationTerm !== best.graduationTerm
                        ? `${l.standardLabel}: ${standard.graduationTerm}${stdOrd ? ` (${ordinalLabel(stdOrd, ko ? 'ko' : 'en')})` : ''}`
                        : null,
                      openMax > 0 ? l.open(openMax) : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                ) : null}
                <p className="cond-line">
                  <b>{s.isSample ? l.sampleCond : l.cond}</b> · {cond}{' '}
                  <button
                    type="button"
                    className="link"
                    onClick={() => {
                      setAdvOpen(true)
                      requestAnimationFrame(() => advRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }))
                    }}
                  >
                    {l.change}
                  </button>
                </p>
                {loss ? <p className="loss">{loss}</p> : null}
                {change ? (
                  <p className="change" key={change}>
                    <b>{l.changed}</b> · {change}
                  </p>
                ) : null}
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
                        <small className="muted">{l.terms(lastOrd(p) ?? p.terms, p.summers, p.maxLoad)}</small>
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

            <details className="g2-adv" ref={advRef} open={advOpen} onToggle={(e) => setAdvOpen(e.currentTarget.open)}>
            <summary>{l.adv}</summary>
            <div className="g2-inputs">
              <section className="g2-card" aria-label={l.ask}>
                <h2 className="h2">{l.ask}</h2>
                <p className="g2-card-sub">{l.askNote}</p>
                <div className="q-rows">
                  <Chips label={l.next} hint={l.nextHint} none={'study' as NextPlan} value={q.next} disabled={running} options={(['leave', 'military', 'intern'] as const).map((v) => ({ v: v as NextPlan, label: l.nextOpts[v] }))} onPick={(v) => set({ next: v, awayTerms: undefined })} />
                  {away ? (
                    <div className="q-sub">
                      <Chips label={l.from} value={q.awayStart ?? s.nextTerm} disabled={running} options={terms.slice(0, 3).map((v) => ({ v, label: v }))} onPick={(v) => set({ awayStart: v })} />
                      <Chips
                        label={l.howLong}
                        value={q.next === 'military' ? (q.awayTerms === undefined || q.awayTerms === 3 ? 0 : q.awayTerms) : (q.awayTerms ?? awayLength(q))}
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
                </div>
              </section>

              <section className="g2-card" aria-label={l.tell}>
                <h2 className="h2">{l.tell}</h2>
                <p className="g2-card-sub">{l.tellNote}</p>
                <div className="q-rows">
                  <Chips label={l.aims} value={q.aims} disabled={running} options={(['fast', 'gpa', 'transfer', 'career'] as Aim[]).map((v) => ({ v, label: l.aimOpts[v] }))} onPick={(v) => set({ aims: q.aims.includes(v) ? q.aims.filter((x) => x !== v) : [...q.aims, v] })} />
                  <textarea className="goal-text" rows={4} value={extra} maxLength={2000} disabled={running} placeholder={l.morePh} aria-label={l.more} onChange={(e) => setExtra(e.target.value)} />
                </div>
              </section>
            </div>
            </details>

            <HelpLinks />

            <details className="g2-ai">
            <summary>{l.aiFold}</summary>
            <LifeQuestions life={q.life ?? {}} onChange={(life) => {
                touchedLife.current = true
                set({ life })
              }} disabled={running} ko={ko} prefilled={!touchedLife.current && q.life?.gpaGoal !== undefined} />
            <PrivacyNotice profile={s.profile} goal={s.goalFor(extra)} lang={s.lang} />
            <ConsentPrompt lang={s.lang} disabled={running} onContinue={() => void s.runStrategy(extra)} />

            <div id="ai-consent">
              <SendConsent lang={s.lang} disabled={running} />
            </div>
            {!running ? (
              <div className="row-actions">
                {!sendOk ? <span className="muted small">{l.needConsent.replace(' ↓', '')}</span> : null}
                <button type="button" className="btn lg" disabled={!sendOk} onClick={() => void s.runStrategy(extra)}>
                  {l.advise}
                </button>
              </div>
            ) : null}
            </details>
            <div className="g2-act">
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
                  <button type="button" className="btn primary lg" onClick={() => s.showPlans(extra)}>
                    {l.results}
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
