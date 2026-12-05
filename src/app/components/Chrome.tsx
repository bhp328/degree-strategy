import { useStore } from '../store'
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

/** Language toggle, AI status and the always-visible "delete my data" control. */
export function Utility() {
  const s = useStore()
  const { t } = s
  const clear = (): void => {
    if (window.confirm(t('nav.clearConfirm'))) s.clearAll()
  }
  return (
    <div className="util">
      {s.provider ? (
        <span className="ai-status num" title={t('nav.ai')}>
          {t('status.ai', { p: s.provider })}
        </span>
      ) : null}
      <button type="button" className="link" lang={s.lang === 'ko' ? 'en' : 'ko'} aria-label={t('nav.langLabel')} onClick={() => s.setLang(s.lang === 'ko' ? 'en' : 'ko')}>
        {t('nav.lang')}
      </button>
      {s.hasSaved ? (
        <button type="button" className="link danger" disabled={s.busy?.kind === 'ingest'} onClick={clear}>
          {t('nav.clear')}
        </button>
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
