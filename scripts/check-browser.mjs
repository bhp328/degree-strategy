import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import AxeBuilder from '@axe-core/playwright'

const base = process.env.DEGREE_BROWSER_URL ?? 'http://127.0.0.1:5173'
const out = 'eval/out'
await mkdir(out, { recursive: true })
const strategy = (id, name, load) => ({
  id, name, thesis: 'Synthetic comparison fixture', pros: [], cons: [], risks: [],
  graduationTermClaim: '',
  semesters: [
    { term: 'Spring 2027', campus: 'Songdo', kind: 'study', courses: [{ code: 'FREE 100', credits: load, why: 'Confirm elective', satisfies: [] }] },
    { term: 'Fall 2027', campus: 'Fairfax', kind: 'study', courses: [] },
  ],
})
const strategies = [strategy('A', '빠른 이수', 3), strategy('B', '학점 분산', 6), strategy('C', 'Fairfax 우선', 9)]
const response = { strategies, understanding: '', findings: [], recommendation: { strategyId: 'B', why: '학기 부담을 비교하세요.' }, nextActions: [], advisorQuestions: [] }
const browser = await chromium.launch({ channel: 'chrome' })
try {
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ locale: 'ko-KR', viewport: { width, height: 900 } })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('request', (request) => {
      if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== new URL(base).origin) errors.push('Unexpected off-origin request')
    })
    await page.route('**/api/analyze', (route) => route.fulfill({
      status: width === 390 ? 503 : 200,
      json: width === 390 ? { ok: false, error: 'ai_unavailable' } : { ok: true, data: response },
    }))
    await page.route('**/api/revise', async (route) => {
      const body = route.request().postDataJSON()
      if (body.mode === 'repair') return route.fulfill({ status: 503, json: { ok: false, error: 'ai_unavailable' } })
      assert.deepEqual(body.current.map((plan) => plan.id), ['B'])
      assert.ok(!body.request.includes('synthetic@example.com'))
      return route.fulfill({ json: { ok: true, data: { ...response, strategies: [strategy('B', '수정된 전략', 3), strategy('A', '변경 금지', 3)], changes: [] } } })
    })
    await page.goto(base)
    await page.getByRole('button', { name: '예시 학생으로 해보기' }).click()
    await page.getByRole('button', { name: '이대로 맞아요' }).click()
    await page.getByRole('button', { name: '전략 만들기' }).click()
    await page.getByRole('alert').filter({ hasText: /적어|입력/ }).waitFor()
    await page.locator('textarea').fill('Fairfax 학기와 학점 부담 비교')
    await page.getByRole('button', { name: '전략 만들기' }).click()
    await page.getByRole('region', { name: '전략 비교' }).waitFor()
    if (width === 390) {
      await page.getByRole('alert').filter({ hasText: 'AI를 지금 쓸 수 없어요' }).waitFor()
    } else {
      assert.equal(await page.getByRole('radio').count(), 3)
      await page.getByRole('radio').nth(1).click()
      await page.getByRole('textbox', { name: '계획을 바꾸고 싶으면 말해 보세요' }).fill('학점 부담을 줄여 주세요. synthetic@example.com')
      await page.getByRole('button', { name: '보내기', exact: true }).click()
      await page.getByRole('radio').filter({ hasText: '수정된 전략' }).waitFor()
      assert.equal(await page.getByRole('radio').filter({ hasText: '변경 금지' }).count(), 0)
      await page.getByRole('button', { name: '되돌리기' }).click()
    }
    const term = page.locator('.tl details').first()
    await term.locator('summary').click()
    await term.getByRole('textbox', { name: '과목 코드' }).fill('TEST 300')
    await term.getByRole('button', { name: '추가', exact: true }).click()
    await term.getByText('TEST 300', { exact: true }).waitFor()
    const move = term.getByRole('combobox', { name: 'TEST 300 · 다른 학기로 이동' })
    await move.selectOption({ index: 1 })
    assert.equal(await term.getByText('TEST 300', { exact: true }).count(), 0)
    await page.getByRole('button', { name: '되돌리기' }).click()
    await term.getByRole('button', { name: 'TEST 300 · 삭제' }).click()
    await page.getByRole('button', { name: '되돌리기' }).click()
    await page.waitForFunction(() => localStorage.getItem('degree-strategy:v1')?.includes('TEST 300'))
    await page.reload()
    await page.locator('.tl details').first().locator('summary').click()
    await page.locator('.tl').getByText('TEST 300', { exact: true }).waitFor()
    const dimensions = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth])
    assert.ok(dimensions[0] <= dimensions[1], `Page overflow at ${width}px: ${dimensions}`)
    const audit = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
    assert.deepEqual(audit.violations.map(({ id, nodes }) => [id, nodes.map((node) => node.target)]), [])
    await page.evaluate(() => scrollTo(0, 0))
    await page.screenshot({ path: `${out}/browser-${width}.png` })
    assert.deepEqual(errors, [])
    console.log(`Chrome ${width}px: strategy, edit, undo, reload and accessibility passed`)
    await context.close()
  }
  const catalog = [
    ['Business BS', 'business-bs'],
    ['Computer Game Design BFA', 'game-bfa'],
    ['Computational and Data Sciences BS', 'cds-bs'],
    ['Conflict Analysis and Resolution BA', 'conf-ba'],
    ['Conflict Analysis and Resolution BS', 'conf-bs'],
    ['Economics BA', 'econ-ba'],
    ['Economics BS', 'econ-bs'],
    ['Global Affairs BA', 'gloa-ba'],
  ]
  for (const [major, program] of catalog) {
    const page = await browser.newPage({ locale: 'ko-KR' })
    await page.route('**/api/analyze', (route) => route.fulfill({ status: 503, json: { ok: false, error: 'no_provider' } }))
    await page.goto(base)
    await page.getByRole('button', { name: 'PDF 없이 직접 입력하기' }).click()
    await page.getByRole('textbox', { name: '전공', exact: true }).fill(major)
    await page.getByRole('button', { name: '이대로 맞아요' }).click()
    await page.locator('textarea').fill('다음 학기 수강 계획')
    const pending = page.waitForRequest((request) => request.url().endsWith('/api/analyze'))
    await page.getByRole('button', { name: '전략 만들기' }).click()
    assert.equal((await pending).postDataJSON().context.student.programId, program)
    await page.getByRole('region', { name: '전략 비교' }).waitFor()
    await page.close()
  }
  console.log('Chrome: all eight undergraduate programs reach the matching request context and baseline')
} finally {
  await browser.close()
}
