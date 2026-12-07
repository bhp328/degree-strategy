/**
 * Cloudflare Turnstile (bot check) in invisible mode. Nothing is loaded or requested unless
 * VITE_TURNSTILE_SITEKEY is set at build time, so local development makes zero third-party requests.
 * A token is single-use: every AI request gets a fresh one.
 */
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

interface TurnstileApi {
  render(el: HTMLElement, opts: Record<string, unknown>): string
  execute(widget: string): void
  reset(widget: string): void
}
declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

const sitekey = (): string => {
  const v = (import.meta.env.VITE_TURNSTILE_SITEKEY as string | undefined)?.trim()
  return v ?? ''
}

export const turnstileEnabled = (): boolean => sitekey() !== ''

let loading: Promise<TurnstileApi | null> | null = null

function load(): Promise<TurnstileApi | null> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  loading ??= new Promise<TurnstileApi | null>((resolve) => {
    const el = document.createElement('script')
    el.src = SCRIPT
    el.async = true
    el.referrerPolicy = 'no-referrer'
    el.onload = () => resolve(window.turnstile ?? null)
    el.onerror = () => {
      loading = null
      resolve(null)
    }
    document.head.appendChild(el)
  })
  return loading
}

let host: HTMLElement | null = null
let widget: string | null = null
let pending: { resolve: (t: string | undefined) => void; wait: (ms: number) => void } | null = null

/** A person has to tick the box: give them time instead of sending the request without a token. */
export const INTERACTIVE_WAIT_MS = 180_000

function settle(token: string | undefined): void {
  const p = pending
  pending = null
  p?.resolve(token)
}

/** A fresh token, or undefined when Turnstile is off, blocked, or timed out (the server then decides). */
export async function getTurnstileToken(timeoutMs = 20_000): Promise<string | undefined> {
  if (!turnstileEnabled() || typeof document === 'undefined') return undefined
  const api = await load()
  if (!api) return undefined
  settle(undefined)
  if (!host) {
    host = document.createElement('div')
    host.setAttribute('aria-live', 'polite')
    // Only visible if Cloudflare needs an interactive check ("interaction-only").
    host.style.position = 'fixed'
    host.style.bottom = '16px'
    host.style.right = '16px'
    host.style.zIndex = '50'
    document.body.appendChild(host)
  }
  return new Promise<string | undefined>((resolve) => {
    let timer = setTimeout(() => settle(undefined), timeoutMs)
    pending = {
      resolve: (t) => (clearTimeout(timer), resolve(t)),
      wait: (ms) => {
        clearTimeout(timer)
        timer = setTimeout(() => settle(undefined), ms)
      },
    }
    try {
      if (widget === null) {
        widget = api.render(host as HTMLElement, {
          sitekey: sitekey(),
          execution: 'execute',
          appearance: 'interaction-only',
          callback: (t: string) => settle(t),
          'error-callback': () => settle(undefined),
          'timeout-callback': () => settle(undefined),
          'before-interactive-callback': () => pending?.wait(INTERACTIVE_WAIT_MS),
          'expired-callback': () => settle(undefined),
        })
      } else {
        api.reset(widget)
      }
      api.execute(widget)
    } catch {
      settle(undefined)
    }
  })
}
