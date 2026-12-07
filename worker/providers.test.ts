import { expect, test, vi } from 'vitest'
import type { Env } from './env.ts'
import { callChain, providerChain } from './providers.ts'

const req = { system: 's', user: 'u', schema: { type: 'object' }, schemaName: 'plan', maxOutputTokens: 100 }
const accept = (t: string) => {
  try {
    return { ok: true as const, data: JSON.parse(t) as unknown }
  } catch {
    return { ok: false as const, error: 'json' }
  }
}
const patriotEnv = { PROVIDER_ORDER: 'patriotai,groq', PATRIOTAI_ENDPOINT: 'https://gw.example.test/', PATRIOTAI_API_KEY: 'k1' } as unknown as Env

test('patriotai slots come first, one per model, and need both endpoint and key', () => {
  expect(providerChain(patriotEnv).map((s) => s.model)).toEqual(['gpt-5.4', 'claude-sonnet-4-6'])
  expect(providerChain({ ...patriotEnv, PATRIOTAI_ENDPOINT: '' } as unknown as Env)).toEqual([])
})

test('claude goes to the Anthropic route with x-api-key and a forced tool; tool input becomes the text', async () => {
  const fetchFn = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    expect(String(url)).toBe('https://gw.example.test/anthropic/v1/messages')
    const headers = init?.headers as Record<string, string>
    expect(headers['x-api-key']).toBe('k1')
    const body = JSON.parse(String(init?.body)) as { tool_choice: { name: string } }
    expect(body.tool_choice.name).toBe('plan')
    return new Response(JSON.stringify({ content: [{ type: 'tool_use', input: { a: 1 } }], stop_reason: 'tool_use' }))
  })
  const r = await callChain(patriotEnv, req, accept, { fetchFn: fetchFn as unknown as typeof fetch })
  expect(r.ok && r.data).toEqual({ a: 1 })
  expect(r.ok && r.output.model).toBe('claude-sonnet-4-6')
})

test('gpt goes to the Azure OpenAI v1 route with api-key; claude failure falls through', async () => {
  const fetchFn = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    if (String(url).includes('/anthropic/')) return new Response('busy', { status: 429, headers: { 'retry-after': '5' } })
    expect(String(url)).toBe('https://gw.example.test/openai/v1/chat/completions')
    expect((init?.headers as Record<string, string>)['api-key']).toBe('k1')
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"b":2}' }, finish_reason: 'stop' }] }))
  })
  const r = await callChain({ ...patriotEnv, PATRIOTAI_MODEL: 'claude-sonnet-4-6,gpt-5.4' } as unknown as Env, req, accept, { fetchFn: fetchFn as unknown as typeof fetch })
  expect(r.ok && r.output.model).toBe('gpt-5.4')
  expect(r.failed[0]).toMatchObject({ provider: 'patriotai', reason: 'http_429', retryAfterSeconds: 5 })
})

test('default order puts PatriotAI first; Groq and OpenRouter run only with consent', () => {
  const env = { PATRIOTAI_ENDPOINT: 'https://gw.example.test/', PATRIOTAI_API_KEY: 'k1', GROQ_API_KEY: 'g', GEMINI_API_KEY: 'a', OPENROUTER_API_KEY: 'o' } as unknown as Env
  expect([...new Set(providerChain(env).map((s) => s.provider))]).toEqual(['patriotai'])
  expect([...new Set(providerChain(env, true).map((s) => s.provider))]).toEqual(['patriotai', 'gemini', 'groq', 'openrouter'])
  expect(providerChain(env, true).filter((s) => s.provider === 'openrouter').every((s) => s.model.endsWith(':free'))).toBe(true)
})

test('openrouter uses its OpenAI-compatible route with a bearer key', async () => {
  const env = { PROVIDER_ORDER: 'openrouter', OPENROUTER_API_KEY: 'or-k' } as unknown as Env
  const fetchFn = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    expect(String(url)).toBe('https://openrouter.ai/api/v1/chat/completions')
    expect((init?.headers as Record<string, string>).authorization).toBe('Bearer or-k')
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"c":3}' }, finish_reason: 'stop' }] }))
  })
  const r = await callChain(env, req, accept, { fetchFn: fetchFn as unknown as typeof fetch, consent: true })
  expect(r.ok && r.output).toMatchObject({ provider: 'openrouter', model: 'google/gemma-4-31b-it:free' })
})
