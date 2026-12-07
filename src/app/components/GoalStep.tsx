import { useEffect, useState, type ReactNode } from 'react'
import { useStore } from '../store'
import { awayLength, upcomingTerms, type Aim, type FairfaxPlan, type NextPlan, type QuickAnswers } from '../quick'
import { TopBar } from './Chrome'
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

function Chips<T extends string | number | null>({ label, value, options, onPick, disabled }: { label: string; value: T | T[]; options: { v: T; label: string }[]; onPick: (v: T) => void; disabled?: boolean }) {
  const on = (v: T) => (Array.isArray(value) ? value.includes(v) : value === v)
  return (
    <div className="q-row" role="group" aria-label={label}>
      <span className="q-label">{label}</span>
      <span className="chips">
        {options.map((o) => (
          <button key={String(o.v)} type="button" className={`chip${on(o.v) ? ' on' : ''}`} aria-pressed={on(o.v)} disabled={disabled} onClick={() => onPick(o.v)}>
            {o.label}
          </button>
        ))}
      </span>
    </div>
  )
}

const L = {
  ko: {
    title: '내 진단',
    plans: '학점 기준 졸업 예상',
    open: (n: number) => `과목 미정 ${n}학점 포함 · 요건 충족은 확인 필요`,
    intern: '인턴 중 수업',
    internOpts: ['수업 없음', '6학점 병행'],
    planCols: (n: number, s: number, m: number) => `${n}학기${s ? ` · 여름 ${s}` : ''} · 최대 ${m}학점`,
    ask: '몇 가지만 골라 주세요',
    next: '다음 학기',
    nextOpts: { study: '평소대로 수강', leave: '휴학', military: '군입대', intern: '인턴' } as Record<NextPlan, string>,
    from: '언제부터',
    howLong: '몇 학기',
    terms: (n: number) => `${n}학기`,
    milDefault: '모름 (3학기로 가정)',
    fairfax: 'Fairfax',
    ffOpts: { unsure: '아직 모름', no: '안 감', lastTwo: '마지막 2학기', term: '학기 지정' } as Record<FairfaxPlan, string>,
    load: '학기당 학점',
    any: '상관없음',
    aims: '목표 (여러 개)',
    aimOpts: { fast: '빨리 졸업', gpa: 'GPA 올리기', transfer: '편입', career: '취업·인턴' } as Record<Aim, string>,
    more: '더 적고 싶은 말 (선택)',
    morePh: '예: 수학이 약해요, Spring에 등록한 과목, 아직 안 나온 성적',
    advise: 'AI 상담 받기',
    plansOnly: '계획만 보기',
    plansOnlyNote: 'AI 없이 바로',
    profile: '프로필 확인',
    findings: '먼저 볼 것',
    none: '자동으로 찾은 문제가 없어요.',
    wait: (n: number) => `AI 상담 중… ${n}초`,
    cancel: '취소',
  },
  en: {
    title: 'Your diagnosis',
    plans: 'Projected graduation (credits)',
    open: (n: number) => `Includes ${n} cr not yet chosen · requirements need checking`,
    intern: 'Classes while interning',
    internOpts: ['No classes', '6 credits'],
    planCols: (n: number, s: number, m: number) => `${n} terms${s ? ` · ${s} summer` : ''} · max ${m} cr`,
    ask: 'Pick a few answers',
    next: 'Next term',
    nextOpts: { study: 'Study as usual', leave: 'Leave', military: 'Military', intern: 'Internship' } as Record<NextPlan, string>,
    from: 'Starting',
    howLong: 'How many terms',
    terms: (n: number) => `${n} term${n > 1 ? 's' : ''}`,
    milDefault: 'Not sure (assume 3)',
    fairfax: 'Fairfax',
    ffOpts: { unsure: 'Not sure', no: 'No', lastTwo: 'Last 2 terms', term: 'A specific term' } as Record<FairfaxPlan, string>,
    load: 'Credits per term',
    any: 'Any',
    aims: 'Goals (any)',
    aimOpts: { fast: 'Graduate sooner', gpa: 'Raise GPA', transfer: 'Transfer', career: 'Jobs/internships' } as Record<Aim, string>,
    more: 'Anything else (optional)',
    morePh: 'e.g. weak in math, courses registered for spring, pending grades',
    advise: 'Get AI advice',
    plansOnly: 'Just show plans',
    plansOnlyNote: 'no AI, instant',
    profile: 'Check profile',
    findings: 'Look at these first',
    none: 'No issues found automatically.',
    wait: (n: number) => `AI advising… ${n}s`,
    cancel: 'Cancel',
  },
}

export function GoalStep() {
  const s = useStore()
  const l = L[s.lang === 'ko' ? 'ko' : 'en']
  const q = s.quick
  const [extra, setExtra] = useState(s.goalExtra)
  const running = s.busy?.kind === 'analyze'
  const elapsed = useElapsed(running ? s.busy?.startedAt : undefined)
  const set = (patch: Partial<QuickAnswers>): void => s.setQuick({ ...q, ...patch })
  const [sendOn] = useSendConsent()
  const [storeOn] = useStoreConsent()
  const sendOk = sendOn && storeOn
  const terms = upcomingTerms(s.nextTerm, 6)
  const away = q.next !== 'study'
  const lastGrad = s.preview.reduce((a, p) => (p.terms > a ? p.terms : a), 0)

  let preview: ReactNode = null
  if (s.preview.length > 0) {
    preview = (
      <section className="q-preview" aria-label={l.plans}>
        <h2 className="h2">{l.plans}</h2>
        {s.preview.some((p) => p.openCredits > 0) ? <p className="muted small">{l.open(Math.max(...s.preview.map((p) => p.openCredits)))}</p> : null}
        <ul>
          {s.preview.map((p) => (
            <li key={p.id}>
              <span className="q-name">{p.name}</span>
              <span className="q-bar" aria-hidden="true">
                {Array.from({ length: lastGrad }, (_, i) => (
                  <i key={i} className={i < p.terms ? 'on' : ''} />
                ))}
              </span>
              <b className="num">{p.graduationTerm}</b>
              <small className="muted">{l.planCols(p.terms, p.summers, p.maxLoad)}</small>
            </li>
          ))}
        </ul>
      </section>
    )
  }

  return (
    <div className="page">
      <TopBar onBrand={() => s.go('landing')} />
      <main className="wrap goal">
        <div className="top">
          <h1 className="h1">{l.title}</h1>
          <button type="button" className="link" onClick={() => s.go('profile')}>
            {l.profile}
          </button>
        </div>

        <MajorNotice />
        {preview}

        <section className="instant" aria-label={l.findings}>
          {s.localFindings.length === 0 ? <p className="muted pad">{l.none}</p> : <FindingList items={s.localFindings} t={s.t} max={4} />}
        </section>

        <HelpLinks />

        <section className="quick" aria-label={l.ask}>
          <h2 className="h2">{l.ask}</h2>
          <Chips label={l.next} value={q.next} disabled={running} options={(['study', 'leave', 'military', 'intern'] as NextPlan[]).map((v) => ({ v, label: l.nextOpts[v] }))} onPick={(v) => set({ next: v, awayTerms: undefined })} />
          {away ? (
            <>
              <Chips label={l.from} value={q.awayStart ?? s.nextTerm} disabled={running} options={terms.slice(0, 4).map((v) => ({ v, label: v }))} onPick={(v) => set({ awayStart: v })} />
              <Chips
                label={l.howLong}
                value={q.awayTerms ?? (q.next === 'military' ? 0 : awayLength(q))}
                disabled={running}
                options={[...(q.next === 'military' ? [{ v: 0, label: l.milDefault }] : []), ...[1, 2, 3, 4].map((v) => ({ v, label: l.terms(v) }))]}
                onPick={(v) => set({ awayTerms: v === 0 ? undefined : v })}
              />
              {q.next === 'intern' ? <Chips label={l.intern} value={q.internClasses ? 1 : 0} disabled={running} options={[0, 1].map((v) => ({ v, label: l.internOpts[v] as string }))} onPick={(v) => set({ internClasses: v === 1 })} /> : null}
            </>
          ) : null}
          <Chips label={l.fairfax} value={q.fairfax} disabled={running} options={(['unsure', 'no', 'lastTwo', 'term'] as FairfaxPlan[]).map((v) => ({ v, label: l.ffOpts[v] }))} onPick={(v) => set({ fairfax: v })} />
          {q.fairfax === 'term' ? <Chips label=" " value={q.fairfaxTerm ?? ''} disabled={running} options={terms.map((v) => ({ v, label: v }))} onPick={(v) => set({ fairfaxTerm: v })} /> : null}
          <Chips label={l.load} value={q.load} disabled={running} options={[{ v: null, label: l.any }, ...([12, 15, 18] as const).map((v) => ({ v, label: String(v) }))]} onPick={(v) => set({ load: v as QuickAnswers['load'] })} />
          <Chips label={l.aims} value={q.aims} disabled={running} options={(['fast', 'gpa', 'transfer', 'career'] as Aim[]).map((v) => ({ v, label: l.aimOpts[v] }))} onPick={(v) => set({ aims: q.aims.includes(v) ? q.aims.filter((x) => x !== v) : [...q.aims, v] })} />
          <details className="q-more" open={extra.length > 0}>
            <summary>{l.more}</summary>
            <textarea className="goal-text" rows={3} value={extra} maxLength={2000} disabled={running} placeholder={l.morePh} aria-label={l.more} onChange={(e) => setExtra(e.target.value)} />
          </details>
        </section>

        <PrivacyNotice profile={s.profile} goal={s.goalFor(extra)} lang={s.lang} />
        <SendConsent lang={s.lang} disabled={running} />
        <ConsentPrompt lang={s.lang} disabled={running} onContinue={() => void s.runAdvise(extra)} />

        {running ? (
          <div className="progress" role="status" aria-live="polite">
            <span>{l.wait(elapsed)}</span>
            <button type="button" className="btn" onClick={s.cancel}>
              {l.cancel}
            </button>
          </div>
        ) : (
          <div className="row-actions">
            <button type="button" className="btn primary lg" disabled={!sendOk} onClick={() => void s.runAdvise(extra)}>
              {l.advise}
            </button>
            <button type="button" className="btn lg" onClick={() => s.showPlans(extra)}>
              {l.plansOnly} <small className="muted">{l.plansOnlyNote}</small>
            </button>
          </div>
        )}
      </main>
    </div>
  )
}
