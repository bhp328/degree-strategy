import { describe, expect, it } from 'vitest'
import { addFairfaxRules } from '../../ai/annotate'
import { filterPrintQuestions, filterPrintRisks } from './PrintSheet'
import { delayLabel } from './Compare'
import { makeT } from '../i18n'

describe('PrintSheet filters', () => {
  it('removes summer-only risks when the plan has no summer terms and deduplicates offering/upper-level overlaps', () => {
    const raw = [
      '모든 과목이 매 학기 열린다고 가정했어요. 개설 여부는 확인이 필요해요.',
      '과목 개설 학기는 확정 정보가 아님',
      'FREE 슬롯을 급하게 채우다 보면 45학점 upper-level 요건을 놓칠 위험이 있습니다.',
      'FREE 과목은 상위레벨 비율까지 맞춰야 함',
      '여름 수강이 Fairfax 2개 정규학기를 대체하지 않음',
      'ENGH 302는 ENGH 201 완료 확인이 필요',
    ]
    const noSummer = filterPrintRisks(raw, false)
    expect(noSummer).toEqual([
      '모든 과목이 매 학기 열린다고 가정했어요. 개설 여부는 확인이 필요해요.',
      'FREE 슬롯을 급하게 채우다 보면 45학점 upper-level 요건을 놓칠 위험이 있습니다.',
      'ENGH 302는 ENGH 201 완료 확인이 필요',
    ])
    const withSummer = filterPrintRisks(raw, true)
    expect(withSummer).toContain('여름 수강이 Fairfax 2개 정규학기를 대체하지 않음')
  })

  it('deduplicates 6-7 / 7-8 Fairfax advisor questions', () => {
    const qs = [
      '저는 BS CDS에서 6-7 plan과 7-8 plan 중 어느 Fairfax layout으로 보는 것이 맞나요?',
      'Spring 2027 개설 여부가 궁금해요.',
      '저는 6-7 계획과 7-8 계획 중 어느 쪽이고, Fairfax Transition Application 마감은 언제인가요?',
    ]
    expect(filterPrintQuestions(qs)).toEqual([
      '저는 BS CDS에서 6-7 plan과 7-8 plan 중 어느 Fairfax layout으로 보는 것이 맞나요?',
      'Spring 2027 개설 여부가 궁금해요.',
    ])
  })
})

describe('addFairfaxRules dedupe', () => {
  it('does not append a second 6-7/7-8 question when one is already present', () => {
    const res = addFairfaxRules(
      { leaveTerms: [], fairfaxTerms: [], lastN: { n: 2, campus: 'Fairfax' } },
      'ko',
      {
        findings: [],
        advisorQuestions: ['저는 6-7 plan과 7-8 plan 중 어느 쪽인가요?'],
        strategies: [],
      },
    )
    expect(res.advisorQuestions).toHaveLength(1)
  })
})

describe('Compare delayLabel English pluralization', () => {
  it('uses singular term for 1 and plural terms for >1', () => {
    const t = makeT('en')
    expect(delayLabel(-1, t).text).toBe('1 term earlier')
    expect(delayLabel(1, t).text).toBe('+1 term later')
    expect(delayLabel(-3, t).text).toBe('3 terms earlier')
    expect(delayLabel(2, t).text).toBe('+2 terms later')
  })
})
