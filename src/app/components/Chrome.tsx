import { useState } from 'react'
import { useStore } from '../store'
import { DeleteStored, FeedbackEntry } from './Feedback'
import { IconClose } from './Glyphs'

export function Brand({ onClick }: { onClick?: () => void }) {
  const { t } = useStore()
  return onClick ? (
    <button type="button" className="brand" onClick={onClick}>
      {t('brand')}
    </button>
  ) : (
    <span className="brand">{t('brand')}</span>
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
