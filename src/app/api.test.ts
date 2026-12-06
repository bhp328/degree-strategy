import { afterEach, expect, test, vi } from 'vitest'
import { analyze } from './api'
import type { AnalyzeRequest } from './apiTypes'
const req = {} as AnalyzeRequest
const throttle = (seconds: string) => Response.json({ok:false,error:'provider_rate_limit'}, {status:429,headers:{'retry-after':seconds}})
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

test('waits for the provider reset before retrying once', async () => {
  vi.useFakeTimers()
  const fetch = vi.fn().mockResolvedValueOnce(throttle('2')).mockResolvedValueOnce(Response.json({ok:true,data:{value:'ok'}}))
  vi.stubGlobal('fetch',fetch)
  const pending=analyze(req)
  await vi.advanceTimersByTimeAsync(1000)
  expect(fetch).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(1300)
  expect((await pending).data).toEqual({value:'ok'})
  expect(fetch).toHaveBeenCalledTimes(2)
})

test('cancels a pending throttle wait without sending another request', async () => {
  vi.useFakeTimers()
  const fetch=vi.fn().mockResolvedValue(throttle('30'))
  vi.stubGlobal('fetch',fetch)
  const controller=new AbortController()
  const pending=analyze(req,controller.signal)
  const check=expect(pending).rejects.toMatchObject({kind:'aborted'})
  await vi.advanceTimersByTimeAsync(1)
  controller.abort()
  await check
  await vi.advanceTimersByTimeAsync(60000)
  expect(fetch).toHaveBeenCalledTimes(1)
})

test('does not retry a daily or long provider limit', async () => {
  const fetch=vi.fn().mockResolvedValue(throttle('3600'))
  vi.stubGlobal('fetch',fetch)
  await expect(analyze(req)).rejects.toMatchObject({kind:'quota'})
  expect(fetch).toHaveBeenCalledTimes(1)
})
