import { useStore } from '../store'
import { supportOf } from '../support'

/** Honest scope: only verified majors go without a warning. */
export function MajorNotice({ compact = false }: { compact?: boolean }) {
  const s = useStore()
  const sup = supportOf(s.profile)
  if (sup === 'verified' || !s.profile) return null
  const ko = s.lang === 'ko'
  const text =
    sup === 'beta'
      ? ko
        ? '이 전공은 준비 중(베타)이에요. 요건·선수과목 정보가 부분적이라 결과가 부정확할 수 있어요.'
        : 'This major is in preparation (beta). Requirement and prerequisite data are partial, so results may be inaccurate.'
      : ko
        ? '전공을 알아보지 못했어요. Audit 정보만으로 계산해 정확도가 낮을 수 있어요.'
        : 'Major not recognized. Results use only your audit and may be inaccurate.'
  return (
    <p className={`major-notice${compact ? ' compact' : ''}`} role="note">
      {text}
    </p>
  )
}
