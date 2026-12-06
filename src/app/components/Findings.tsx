import { useState } from 'react'
import type { Finding } from '../model'
import type { TFn } from '../i18n'
import { IconChev, IconExcl, IconPlus, Source } from './Glyphs'

export function FindingList({ items, t, max = 8 }: { items: Finding[]; t: TFn; max?: number }) {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <ul className="finds">
      {items.slice(0, max).map((f) => {
        const isOpen = open === f.id
        return (
          <li className="find" key={f.id}>
            <button type="button" className="fbtn" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : f.id)}>
              <span className={`fm ${f.kind === 'risk' ? 'w' : 'o'}`} aria-hidden="true">
                {f.kind === 'risk' ? <IconExcl /> : <IconPlus />}
              </span>
              <span className="ft">
                <span className="sr">{f.kind === 'risk' ? '!' : '+'} </span>
                {f.title}
                {f.generic ? <span className="gen">{t('find.generic')}</span> : null}
              </span>
              <IconChev />
            </button>
            {isOpen ? (
              <p className="detail">
                {f.detail} <Source basis={f.basis} t={t} />
              </p>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}
