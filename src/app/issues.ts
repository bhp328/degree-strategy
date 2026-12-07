import type { ValidationIssue } from '../lib/engine'
import type { Lang } from './apiTypes'

/** Engine messages are English. For the Korean UI these short sentences say the same thing. */
export function issueText(i: ValidationIssue, lang: Lang): string {
  const c = i.code ?? ''
  if (i.kind === 'prereq_assumes_in_progress') {
    const need = /in-progress (.+) being passed/.exec(i.message)?.[1] ?? (lang === 'en' ? 'your current course' : '먼저 들어야 하는 과목')
    return lang === 'en' ? `${c}: OK to take once you pass ${need}.` : `${c}: ${need}을(를) 먼저 통과하면 수강 가능해요.`
  }
  if (lang === 'en') return i.message
  switch (i.kind) {
    case 'duplicate_passed':
      return `${c}는 이미 들었어요. 빼거나, 다시 듣는 거라면 그대로 두세요.`
    case 'duplicate_in_progress':
      return `${c}는 이미 수강 중이에요.`
    case 'duplicate_in_plan':
      return `${c}가 계획에 두 번 들어 있어요.`
    case 'repeat_credit_limit':
      return `${c} 반복 수강은 다른 학기에 배치하고 인정 학점 한도를 확인하세요.`
    case 'retake':
      return i.severity === 'info' ? `${c}는 낙제 과목 재수강이에요.` : `${c}는 재수강이에요. 성적은 바뀌지만 학점은 늘지 않아요.`
    case 'overload': {
      const m = /has ([\d.]+) credits \(limit (\d+)/.exec(i.message)
      return m ? `${i.term ?? ''}에 ${m[1]}학점이 들어 있어요 (승인 없이는 ${m[2]}학점까지).` : '한 학기 학점이 한도를 넘어요.'
    }
    case 'prereq': {
      const m = /requires (.+) before/.exec(i.message)
      return `${c} 전에 ${m?.[1] ?? '먼저 들어야 하는 과목'}을(를) 들어야 해요.`
    }
    case 'term_unrecognized':
      return `학기 이름을 알 수 없어요 (예: Fall 2027).`
    case 'term_order':
      return i.severity === 'error' ? `${i.term ?? ''}가 두 번 나와요.` : '학기가 날짜순이 아니라서 날짜순으로 계산했어요.'
    case 'term_not_future':
      return `${i.term ?? ''}는 지금 수강 중인 학기 이후가 아니에요.`
    case 'bad_credits':
      return `${c}의 학점 값이 올바르지 않아요.`
  }
}
