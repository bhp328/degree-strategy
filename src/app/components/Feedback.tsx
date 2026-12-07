import { useState } from 'react'
import type { FormEvent } from 'react'
import { resolveProgram } from '../../ai/knowledge'
import { FEEDBACK_CATEGORIES, FEEDBACK_MAX_CHARS } from '../../ai/storeSchema'
import type { FeedbackCategory } from '../../ai/storeSchema'
import type { Lang } from '../apiTypes'
import { buildCasePayload, cleanFeedbackText, deleteStored, sendCase, sendFeedback, useSentCounts } from '../share'
import { useStore } from '../store'
import { PolicyLink } from './PrivacyPolicy'

/** Strings for feedback, opt-in storage and server deletion. Kept here so the file stands alone. */
export const FB = {
  ko: {
    title: '이 결과가 도움이 됐나요?',
    titleGeneral: '의견을 알려 주세요',
    open: '의견 보내기',
    rating: '도움 정도 (1~5)',
    star: (n: number) => `${n}점`,
    category: '종류 (선택)',
    cat: { advice: '조언', bug: '오류', request: '요청' } as Record<FeedbackCategory, string>,
    text: '하고 싶은 말 (선택)',
    warn: '이름·학번 등 개인정보는 적지 마세요.',
    optIn: '내 학업 정보(비식별)를 저장해 다른 전공 지원과 결과 개선에 쓰는 데 동의해요 (선택)',
    optInWhat: '저장 내용: Transcript·Audit에서 뽑은 비식별 구조화 정보(과목 코드·성적·요건), 고른 답과 고민 글, 만든 계획, 별점. 이름·학번·이메일과 PDF 원본은 저장하지 않아요. 쌓인 정보로 전공별 요건을 점검·업데이트해요. 365일 뒤 자동 삭제되고, 언제든 "내 저장 데이터 삭제"로 지울 수 있어요.',
    send: '보내기',
    sending: '보내는 중…',
    need: '별점이나 내용 중 하나는 적어 주세요.',
    done: (saved: boolean) => (saved ? '고마워요. 의견과 이 결과를 저장했어요.' : '고마워요. 의견을 받았어요.'),
    fail: '지금은 보낼 수 없어요. 잠시 뒤 다시 해 주세요.',
    del: '내 저장 데이터 삭제',
    delAsk: '이 브라우저에서 보낸 의견과 저장한 결과를 서버에서 지울까요? 되돌릴 수 없어요.',
    delYes: '삭제',
    delNo: '취소',
    delDone: (c: number, f: number) => `서버에서 결과 ${c}건, 의견 ${f}건을 지웠어요.`,
    delFail: '삭제하지 못했어요. 잠시 뒤 다시 해 주세요.',
  },
  en: {
    title: 'Was this result useful?',
    titleGeneral: 'Tell us what you think',
    open: 'Feedback',
    rating: 'Usefulness (1-5)',
    star: (n: number) => `${n}`,
    category: 'Type (optional)',
    cat: { advice: 'Advice', bug: 'Bug', request: 'Request' } as Record<FeedbackCategory, string>,
    text: 'Anything to add (optional)',
    warn: 'Do not write your name, student ID or other personal details.',
    optIn: 'I agree to save my de-identified academic data to support more majors and improve results (optional)',
    optInWhat: 'Saved: de-identified structured data from your transcript and audit (course codes, grades, requirements), your answers and goal text, the plans and your rating. Never your name, ID, email or the PDFs. Used to check and update each major. Deleted automatically after 365 days, or any time with "Delete my saved data".',
    send: 'Send',
    sending: 'Sending…',
    need: 'Give a rating or write something.',
    done: (saved: boolean) => (saved ? 'Thank you. Your feedback and this result were saved.' : 'Thank you. Feedback received.'),
    fail: 'Could not send right now. Please try again later.',
    del: 'Delete my saved data',
    delAsk: 'Delete the feedback and results this browser sent from the server? This cannot be undone.',
    delYes: 'Delete',
    delNo: 'Cancel',
    delDone: (c: number, f: number) => `Deleted ${c} result(s) and ${f} feedback item(s) from the server.`,
    delFail: 'Could not delete. Please try again later.',
  },
} as const

/**
 * 1-5 rating + optional category + short text. With `allowCase` (result screen) a separate, unticked box lets
 * the student also store this case. Sends only coarse context (program code, screen) with the feedback.
 */
export function FeedbackForm({ allowCase, id }: { allowCase: boolean; id: string }) {
  const s = useStore()
  const L = FB[s.lang]
  const [rating, setRating] = useState<number | undefined>()
  const [category, setCategory] = useState<FeedbackCategory | undefined>()
  const [text, setText] = useState('')
  const [optIn, setOptIn] = useState(false)
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'fail' | 'need'>('idle')
  const [saved, setSaved] = useState(false)
  const canCase = allowCase && !!s.profile && s.strategies.length > 0

  const submit = async (e: FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault()
    const clean = cleanFeedbackText(text, s.profile)
    if (!rating && !clean) {
      setState('need')
      return
    }
    setState('sending')
    try {
      let caseId: string | undefined
      if (canCase && optIn && s.profile) {
        caseId = await sendCase(buildCasePayload(s.profile, s.goal, s.strategies, (plan) => s.evals.get(plan.id)?.gradTerm ?? null, { lang: s.lang, rating, militaryTerms: s.militaryTerms ?? undefined }))
      }
      await sendFeedback({ rating, category, text: clean, major: s.profile ? resolveProgram(s.profile.student)?.id : undefined, step: s.stage, caseId })
      setSaved(!!caseId)
      setState('done')
      setText('')
      setOptIn(false)
    } catch {
      setState('fail')
    }
  }

  if (state === 'done') return <p className="fb-done" role="status">{L.done(saved)}</p>

  return (
    <form className="fb" onSubmit={(e) => void submit(e)} aria-labelledby={`${id}-t`}>
      <p className="fb-title" id={`${id}-t`}><strong>{allowCase ? L.title : L.titleGeneral}</strong></p>
      <fieldset className="fb-rate">
        <legend>{L.rating}</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className={rating === n ? 'on' : ''}>
            <input type="radio" name={`${id}-rating`} value={n} checked={rating === n} onChange={() => setRating(n)} />
            <span className="num">{L.star(n)}</span>
          </label>
        ))}
      </fieldset>
      <fieldset className="fb-cat">
        <legend>{L.category}</legend>
        {FEEDBACK_CATEGORIES.map((c) => (
          <button key={c} type="button" className={`chip${category === c ? ' on' : ''}`} aria-pressed={category === c} onClick={() => setCategory(category === c ? undefined : c)}>
            {L.cat[c]}
          </button>
        ))}
      </fieldset>
      <label className="fb-text">
        <span>{L.text}</span>
        <textarea rows={3} maxLength={FEEDBACK_MAX_CHARS} value={text} onChange={(e) => setText(e.target.value)} aria-describedby={`${id}-w`} />
      </label>
      <p className="fb-warn" id={`${id}-w`}>{L.warn} <span className="muted num">{text.length}/{FEEDBACK_MAX_CHARS}</span></p>
      {canCase ? (
        <div className="fb-optin">
          <label>
            <input type="checkbox" checked={optIn} onChange={(e) => setOptIn(e.target.checked)} aria-describedby={`${id}-o`} />
            <span>{L.optIn}</span>
          </label>
          <small className="muted" id={`${id}-o`}>{L.optInWhat}</small>
          <PolicyLink lang={s.lang} />
        </div>
      ) : null}
      <div className="row-actions">
        <button type="submit" className="btn sm primary" disabled={state === 'sending'}>{state === 'sending' ? L.sending : L.send}</button>
        {state === 'need' ? <span className="field-err" role="alert">{L.need}</span> : null}
        {state === 'fail' ? <span className="field-err" role="alert">{L.fail}</span> : null}
      </div>
    </form>
  )
}

/** Small top-bar entry: opens the feedback form (no case storage from here). */
export function FeedbackEntry() {
  const s = useStore()
  return (
    <details className="fb-pop">
      <summary className="tbtn">{FB[s.lang].open}</summary>
      <div className="fb-panel">
        <FeedbackForm allowCase={false} id="fb-top" />
      </div>
    </details>
  )
}

/** "Delete my saved data": shown only when this browser sent something to the server. */
export function DeleteStored({ lang }: { lang: Lang }) {
  const L = FB[lang]
  const sent = useSentCounts()
  const [step, setStep] = useState<'idle' | 'ask' | 'busy'>('idle')
  const [msg, setMsg] = useState<string | null>(null)
  if (!sent.any && !msg) return null
  if (msg) return <span className="fb-msg" role="status">{msg}</span>
  if (step === 'idle') return <button type="button" className="tbtn" onClick={() => setStep('ask')}>{L.del}</button>
  return (
    <span className="confirm" role="alertdialog" aria-label={L.del}>
      <span className="confirm-q">{L.delAsk}</span>
      <button type="button" className="tbtn danger" disabled={step === 'busy'} onClick={() => {
        setStep('busy')
        deleteStored().then((d) => setMsg(L.delDone(d.cases, d.feedback)), () => setMsg(L.delFail)).finally(() => { setStep('idle'); setTimeout(() => setMsg(null), 6000) })
      }}>{L.delYes}</button>
      <button type="button" className="tbtn" autoFocus onClick={() => setStep('idle')}>{L.delNo}</button>
    </span>
  )
}
