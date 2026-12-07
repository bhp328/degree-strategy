import { useRef, useState } from 'react'
import { useStore } from '../store'
import { DeleteStored, FeedbackEntry } from './Feedback'
import { IconClose } from './Glyphs'

export function Brand({ onClick }: { onClick?: () => void }) {
  const { t } = useStore()
  return onClick ? (
    <button type="button" className="brand" onClick={onClick}>
      {t('brand')} <span className="beta-tag">BETA</span>
    </button>
  ) : (
    <span className="brand">
      {t('brand')} <span className="beta-tag">BETA</span>
    </span>
  )
}

/** Language toggle, AI source (behind a small "i") and the always-visible "delete my data" control (red only on its confirm step). */
export function Utility() {
  const s = useStore()
  const { t } = s
  const [confirming, setConfirming] = useState(false)
  return (
    <div className="util">
      {s.provider ? (
        <details className="ai-src">
          <summary aria-label={t('ws.aiSource')} title={t('ws.aiSource')}>
            i
          </summary>
          <span className="ai-status num" role="note">
            {t('ws.aiSource')} · {s.provider}
          </span>
        </details>
      ) : null}
      <FeedbackEntry />
      <PlanFile />
      <DeleteStored lang={s.lang} />
      <button type="button" className="tbtn" lang={s.lang === 'ko' ? 'en' : 'ko'} aria-label={t('nav.langLabel')} onClick={() => s.setLang(s.lang === 'ko' ? 'en' : 'ko')}>
        {t('nav.lang')}
      </button>
      {s.hasSaved && !confirming ? (
        <button type="button" className="tbtn" disabled={s.busy?.kind === 'ingest'} onClick={() => setConfirming(true)}>
          {t('nav.clear')}
        </button>
      ) : null}
      {s.hasSaved && confirming ? (
        <span className="confirm" role="alertdialog" aria-label={t('nav.clearAsk')}>
          <span className="confirm-q">{t('nav.clearConfirm')}</span>
          <button type="button" className="tbtn danger" onClick={() => s.clearAll()}>
            {t('nav.clearYes')}
          </button>
          <button type="button" className="tbtn" autoFocus onClick={() => setConfirming(false)}>
            {t('nav.clearNo')}
          </button>
        </span>
      ) : null}
    </div>
  )
}

/** Plan file save/load: the way to move a plan between devices without an account. */
function PlanFile() {
  const s = useStore()
  const ko = s.lang === 'ko'
  const input = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState('')
  const save = (): void => {
    const f = s.exportFile()
    const url = URL.createObjectURL(new Blob([f.text], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = f.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <details className="plan-file">
      <summary className="tbtn">{ko ? '파일' : 'File'}</summary>
      <div className="pf-menu" role="menu">
        {s.hasSaved ? (
          <button type="button" className="tbtn" role="menuitem" onClick={save}>
            {ko ? '계획 파일로 저장' : 'Save plan file'}
          </button>
        ) : null}
        <button type="button" className="tbtn" role="menuitem" onClick={() => input.current?.click()}>
          {ko ? '계획 파일 불러오기' : 'Open plan file'}
        </button>
        <small className="muted">{ko ? '이름·학번은 파일에 넣지 않아요' : 'Names and IDs are not saved'}</small>
        {msg ? <small role="alert">{msg}</small> : null}
        <input
          ref={input}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={async (e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file) return
            if (file.size > 2_000_000) return setMsg(ko ? '파일이 너무 커요' : 'File too large')
            setMsg(s.importFile(await file.text()) ? '' : ko ? '계획 파일이 아니에요' : 'Not a plan file')
          }}
        />
      </div>
    </details>
  )
}

export function TopBar({ onBrand }: { onBrand?: () => void }) {
  return (
    <header className="topbar">
      <Brand onClick={onBrand} />
      <Utility />
    </header>
  )
}

export function ErrorBanner({ text, onRetry, retryLabel, onClose, closeLabel }: { text: string; onRetry?: () => void; retryLabel?: string; onClose: () => void; closeLabel: string }) {
  return (
    <div className="banner" role="alert">
      <span className="banner-text">{text}</span>
      {onRetry ? (
        <button type="button" className="btn ghost sm" onClick={onRetry}>
          {retryLabel}
        </button>
      ) : null}
      <button type="button" className="icon-btn" onClick={onClose} aria-label={closeLabel}>
        <IconClose />
      </button>
    </div>
  )
}

/** "1/3" progress: record -> pick answers -> results. Shown on landing/profile (1), goal (2) and workspace (3). */
export function StepBar({ at }: { at: 1 | 2 | 3 }) {
  const { lang } = useStore()
  const names = lang === 'ko' ? ['내 기록', '조건 고르기', '결과'] : ['Your record', 'Pick answers', 'Results']
  return (
    <ol className="stepbar" aria-label={lang === 'ko' ? `3단계 중 ${at}단계` : `Step ${at} of 3`}>
      <li className="stepbar-n num" aria-hidden="true">{at}/3</li>
      {names.map((n, i) => (
        <li key={n} className={i + 1 === at ? 'on' : i + 1 < at ? 'done' : ''} aria-current={i + 1 === at ? 'step' : undefined}>
          <i aria-hidden="true" />
          <span>{n}</span>
        </li>
      ))}
    </ol>
  )
}
