import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import policy from '../../../docs/PRIVACY.md?raw'
import type { Lang } from '../apiTypes'

/** Renders **bold** spans; everything else is plain text (no HTML from the file is ever injected). */
function inline(s: string): ReactNode[] {
  return s.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((part, i) => (part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : part))
}

/** Minimal Markdown for docs/PRIVACY.md: headings, lists (one nesting level), tables, quotes, rules, paragraphs. */
export function renderPolicy(md: string): ReactNode[] {
  const out: ReactNode[] = []
  const lines = md.split('\n')
  let i = 0
  let key = 0
  while (i < lines.length) {
    const line = lines[i] ?? ''
    if (!line.trim()) {
      i++
      continue
    }
    const h = /^(#{1,3})\s+(.*)$/.exec(line)
    if (h) {
      const level = h[1]!.length
      const content = inline(h[2]!)
      out.push(level === 1 ? <h2 key={key++}>{content}</h2> : level === 2 ? <h3 key={key++}>{content}</h3> : <h4 key={key++}>{content}</h4>)
      i++
      continue
    }
    if (/^---+$/.test(line.trim())) {
      out.push(<hr key={key++} />)
      i++
      continue
    }
    if (line.startsWith('>')) {
      const buf: string[] = []
      while (i < lines.length && (lines[i] ?? '').startsWith('>')) buf.push((lines[i++] ?? '').replace(/^>\s?/, ''))
      out.push(<blockquote key={key++}>{inline(buf.join(' '))}</blockquote>)
      continue
    }
    if (line.startsWith('|')) {
      const rows: string[][] = []
      while (i < lines.length && (lines[i] ?? '').startsWith('|')) {
        const cells = (lines[i++] ?? '').split('|').slice(1, -1).map((c) => c.trim())
        if (!cells.every((c) => /^-+$/.test(c))) rows.push(cells)
      }
      const [head, ...body] = rows
      out.push(
        <div className="policy-table" key={key++}>
          <table>
            <thead><tr>{head?.map((c, j) => <th key={j}>{inline(c)}</th>)}</tr></thead>
            <tbody>{body.map((r, j) => <tr key={j}>{r.map((c, k) => <td key={k}>{inline(c)}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      )
      continue
    }
    if (/^\s*- /.test(line)) {
      const items: { text: string; sub: string[] }[] = []
      while (i < lines.length && /^\s*- /.test(lines[i] ?? '')) {
        const l = lines[i++] ?? ''
        if (/^\s{2,}- /.test(l) && items.length) items[items.length - 1]!.sub.push(l.replace(/^\s*- /, ''))
        else items.push({ text: l.replace(/^\s*- /, ''), sub: [] })
      }
      out.push(<ul key={key++}>{items.map((it, j) => <li key={j}>{inline(it.text)}{it.sub.length ? <ul>{it.sub.map((x, k) => <li key={k}>{inline(x)}</li>)}</ul> : null}</li>)}</ul>)
      continue
    }
    const buf: string[] = []
    while (i < lines.length && (lines[i] ?? '').trim() && !/^(#|>|\||\s*- |---)/.test(lines[i] ?? '')) buf.push(lines[i++] ?? '')
    out.push(<p key={key++}>{inline(buf.join(' '))}</p>)
  }
  return out
}

const LABEL = { ko: '개인정보 처리방침(초안)', en: 'Privacy policy (draft, Korean)' } as const
const CLOSE = { ko: '닫기', en: 'Close' } as const

/** Text button that opens docs/PRIVACY.md in a modal dialog (portaled to <body>, so it may sit inside a <p>). */
export function PolicyLink({ lang }: { lang: Lang }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (open && d && !d.open) d.showModal?.()
  }, [open])
  return (
    <>
      <button type="button" className="link" onClick={() => setOpen(true)}>{LABEL[lang]}</button>
      {open ? createPortal(
        <dialog ref={ref} className="policy" aria-label={LABEL[lang]} onClose={() => setOpen(false)} lang="ko">
          <div className="policy-head"><button type="button" className="btn sm" autoFocus onClick={() => ref.current?.close()}>{CLOSE[lang]}</button></div>
          <div className="policy-body">{renderPolicy(policy)}</div>
        </dialog>,
        document.body,
      ) : null}
    </>
  )
}
