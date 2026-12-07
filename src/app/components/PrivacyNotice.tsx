import { useMemo, useState } from 'react'
import { buildAnalyzeRequest, renderContext } from '../../ai/context'
import type { AcademicProfile } from '../../lib/types'
import type { Lang } from '../apiTypes'
import { useConsent, useSendConsent } from '../consent'
import { NOT_SENT, describeOutgoing } from '../outgoing'
import { PolicyLink } from './PrivacyPolicy'

/** Strings for the privacy panels. Kept here (not in i18n.ts) so this file stands alone. */
const T = {
  ko: {
    summary: 'AI에 보내는 내용 확인',
    short: '이름·학번·PDF 원본은 보내지 않고, AI 요청은 저장하지 않아요.',
    intro: '"AI 상담 받기"를 누르면 아래 내용이 AI 서버로 전송돼요.',
    raw: '서버가 AI에 전달하는 정보 원문 보기',
    notice:
      '개인정보 안내: 위 내용은 해외에 있는 AI 서버(George Mason University의 PatriotAI. 무료 모드에 동의하면 안 될 때 Google·Groq·OpenRouter)로 전송돼요. 이 서비스는 AI 요청 내용과 답변을 저장하거나 기록하지 않고, 남용을 막기 위한 이용 횟수만 세요. 결과 화면에서 따로 동의한 경우에만 이름·학번을 뺀 결과를 개선용으로 저장해요. 업체의 보관·이용 방침은 업체마다 달라요. PDF는 이 브라우저 안에서만 읽고, 프로필과 계획은 이 기기의 localStorage에 보관해요(이름·학번·이메일·지도교수는 저장하지 않아요). 공용 PC에서는 사용 후 화면 위쪽 "내 데이터 지우기"를 눌러 주세요. 브라우저의 사이트 데이터를 지워도 모두 삭제돼요.',
    consentTitle: '기본 AI를 지금 쓸 수 없어요. 무료 모드로 이어서 해볼까요?',
    consentLine: '무료 모드는 이름·학번을 뺀 학점 정보를 무료 AI(Google Gemini, Groq, OpenRouter 무료 모델)로 보내요. 업체에 따라 품질 개선과 사람 검토에 쓰일 수 있어요.',
    consentGo: '동의하고 무료 모드로 계속',
    consentOn: '무료 모드 동의함 (이 기기에만 기록)',
    revoke: '동의 철회',
  },
  en: {
    summary: 'Review what is sent to the AI',
    short: 'Your name, ID and the PDFs are never sent, and AI requests are not stored.',
    intro: 'When you press "Get AI advice", the items below are sent to an AI server.',
    raw: 'Show the text the server passes to the AI',
    notice:
      'Privacy: this content is sent to AI servers abroad (George Mason University’s PatriotAI; if it is unavailable and you agree to free mode, Google, Groq or OpenRouter). This service does not store or log AI requests or answers; it only counts usage to prevent abuse. A result without your name or ID is saved for improvement only if you tick the separate box on the result screen. Each company has its own retention and use policy. PDFs are read only in this browser, and your profile and plans are kept in this device\'s localStorage (name, student ID, email and advisor are not saved). On a shared computer, press "Delete my data" at the top when you finish. Clearing the browser\'s site data also removes everything.',
    consentTitle: 'The default AI is unavailable right now. Continue in free mode?',
    consentLine: 'Free mode sends credit information without your name or ID to free AI services (Google Gemini, Groq, OpenRouter free models). Depending on the service, it may be used to improve products and read by human reviewers.',
    consentGo: 'Agree and continue in free mode',
    consentOn: 'Free mode consent given (recorded on this device only)',
    revoke: 'Withdraw consent',
  },
} as const

/** "AI에 보내는 내용" list built from the real request, plus the one-paragraph privacy notice. */
export function PrivacyNotice({ profile, goal, lang }: { profile: AcademicProfile | null; goal: string; lang: Lang }) {
  const t = T[lang]
  const [open, setOpen] = useState(false)
  const c = useConsent()
  const built = useMemo(() => {
    if (!open || !profile) return null
    const req = buildAnalyzeRequest(profile, goal.trim() || (lang === 'ko' ? '학업 계획' : 'Academic plan'), { lang })
    return { items: describeOutgoing(req, lang), text: renderContext(req.context) }
  }, [open, profile, goal, lang])

  return (
    <>
      {profile ? (
        <details className="context-preview" onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
          <summary>{t.summary}</summary>
          {built ? (
            <>
              <p>{t.intro}</p>
              <ul>
                {built.items.map((it) => (
                  <li key={it.id}>
                    <strong>{it.label}</strong>
                    {it.count !== undefined ? <span className="muted num"> · {it.count}</span> : null}
                    {it.samples.length > 0 ? <span className="muted"> — {it.samples.join(' / ')}</span> : null}
                  </li>
                ))}
              </ul>
              <p className="validation-note">{NOT_SENT[lang]}</p>
              <p className="validation-note">{t.notice}</p>
              <details>
                <summary>{t.raw}</summary>
                <pre style={{ whiteSpace: 'pre-wrap', maxHeight: 280, overflow: 'auto', fontSize: 12 }}>{built.text}</pre>
              </details>
            </>
          ) : null}
        </details>
      ) : null}
      {/* the full notice sits in the preview above; one line here keeps the step short */}
      <p className="privacy-short">{t.short} <PolicyLink lang={lang} /></p>
      {c.granted ? (
        <p className="validation-note">
          {t.consentOn}{' '}
          <button type="button" className="link" onClick={c.revoke}>
            {t.revoke}
          </button>
        </p>
      ) : null}
    </>
  )
}

/**
 * Shown only after the server said a free-mode provider could answer if the student agrees.
 * `onContinue` re-sends the request (the stored consent flag is attached by api.ts).
 */
export function ConsentPrompt({ lang, onContinue, disabled }: { lang: Lang; onContinue?: () => void; disabled?: boolean }) {
  const t = T[lang]
  const c = useConsent()
  if (!c.needed) return null
  return (
    <section className="consent-prompt" aria-label={t.consentTitle} role="group">
      <p><strong>{t.consentTitle}</strong></p>
      <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
        <input type="checkbox" checked={c.granted} onChange={(e) => (e.target.checked ? c.grant() : c.revoke())} />
        <span>{t.consentLine}</span>
      </label>
      <div className="row-actions">
        <button type="button" className="btn primary" disabled={!c.granted || disabled || !onContinue} onClick={onContinue}>
          {t.consentGo}
        </button>
        {c.granted ? (
          <button type="button" className="link" onClick={c.revoke}>
            {t.revoke}
          </button>
        ) : null}
      </div>
    </section>
  )
}

const SEND = {
  ko: { label: 'AI 상담을 위해 이름·학번을 뺀 학점 정보(과목·성적·남은 요건)를 AI 서버로 보내는 데 동의해요', req: '필수', note: '동의하지 않아도 AI 없는 계획은 볼 수 있어요.' },
  en: { label: 'I agree to send my credit information without my name or ID (courses, grades, remaining requirements) to the AI server for advice', req: 'required', note: 'Without it you can still see the plans built without AI.' },
}

/** Required consent before anything is sent to an AI (docs/DIRECTIVES.md #13). Stored on this device only. */
export function SendConsent({ lang, disabled, compact }: { lang: Lang; disabled?: boolean; compact?: boolean }) {
  const t = SEND[lang === 'ko' ? 'ko' : 'en']
  const [on, set] = useSendConsent()
  return (
    <label className={`send-consent${compact ? ' compact' : ''}`}>
      <input type="checkbox" checked={on} disabled={disabled} onChange={(e) => set(e.target.checked)} />
      <span>
        <b className="must">{t.req}</b>
        {t.label}
        {!on && !compact ? <small className="muted"> {t.note}</small> : null}
      </span>
    </label>
  )
}
