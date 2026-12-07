import { expect, test } from 'vitest'
import { aiKeyLines } from './aiSummary'

const base = { understanding: '', findings: [], nextActions: [], advisorQuestions: [] }

test('AI key lines: recommendation first, then next actions, then advisor questions, three at most', () => {
  const a = { ...base, recommendWhy: '학비 추가 없이 제때 졸업해요.', nextActions: ['MATH 203 먼저 신청', 'CDS 230 대기 확인'], advisorQuestions: ['Fairfax 시기 확인'] }
  expect(aiKeyLines(a, '표준 속도', true)).toEqual(['추천 표준 속도: 학비 추가 없이 제때 졸업해요.', 'MATH 203 먼저 신청', 'CDS 230 대기 확인'])
  expect(aiKeyLines({ ...base, advisorQuestions: ['Q1', 'Q1'] }, undefined, true)).toEqual(['Advisor에게 물어보기: Q1'])
  expect(aiKeyLines(null, 'x', true)).toEqual([])
})
