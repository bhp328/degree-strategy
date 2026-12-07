import type { Basis } from '../model'
import type { TFn } from '../i18n'

const base = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round' } as const

export const IconCheck = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" {...base} strokeWidth={3.6} aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
)
export const IconArrow = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" {...base} strokeWidth={2.4} aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
)
export const IconChev = () => (
  <svg className="chev" width="14" height="14" viewBox="0 0 24 24" {...base} strokeWidth={2.2} aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
)
export const IconWarn = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" {...base} strokeWidth={2.4} aria-hidden="true"><circle cx="12" cy="12" r="9.5" /><path d="M12 7.5v5.5M12 16.5v.1" /></svg>
)
export const IconExcl = () => (
  <svg width="10" height="10" viewBox="0 0 24 24" {...base} strokeWidth={3.6} aria-hidden="true"><path d="M12 5v9M12 19.5v.1" /></svg>
)
export const IconPlus = ({ size = 10 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" {...base} strokeWidth={3.6} aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
)
export const IconSend = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" {...base} strokeWidth={2.6} aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" /></svg>
)
export const IconClose = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" {...base} strokeWidth={2.4} aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
)
export const IconLock = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" {...base} strokeWidth={2.2} aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
)
export const IconUpload = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" {...base} strokeWidth={2} aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M5 20h14" /></svg>
)
export const IconChat = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" {...base} strokeWidth={2.2} aria-hidden="true"><path d="M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-8l-5 4v-4H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" /></svg>
)
export const IconCopy = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" {...base} strokeWidth={2.2} aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a1 1 0 0 1 1-1h9" /></svg>
)

/** Semester square. The strip, the timeline and the legend all use the same glyph. */
export function Sq({ kind, fx, grad, title }: { kind: 'study' | 'leave' | 'summer' | 'none'; fx?: boolean; grad?: boolean; title?: string }) {
  const cls = `sq ${fx ? 'fx' : kind}${grad ? ' grad' : ''}`
  return (
    <i className={cls} title={title}>
      {grad ? <IconCheck size={14} /> : null}
    </i>
  )
}

/** Source mark: the fuller the circle, the more certain. One legend explains all five. */
export function SourceGlyph({ basis }: { basis: Basis }) {
  switch (basis) {
    case 'official':
      return <svg viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="5.4" fill="currentColor" /></svg>
    case 'audit':
      return <svg viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="4.6" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M6 1.4a4.6 4.6 0 0 0 0 9.2z" fill="currentColor" /></svg>
    case 'assumption':
      return <svg viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="4.6" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
    case 'estimate':
      return <svg viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="4.6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2.2 1.9" /></svg>
    case 'confirm':
      return <svg viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="5.4" fill="currentColor" /><path d="M6 3.2v3.3M6 8.5v.1" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" /></svg>
  }
}

export function Source({ basis, t }: { basis: Basis; t: TFn }) {
  const label = t(`basis.${basis}`)
  return (
    <span className="src" title={label} role="img" aria-label={label}>
      <SourceGlyph basis={basis} />
    </span>
  )
}

export const BASES: Basis[] = ['official', 'audit', 'assumption', 'estimate', 'confirm']
