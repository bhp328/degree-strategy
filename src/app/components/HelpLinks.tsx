import { useStore } from '../store'
import { helpSignals, LINKS, type HelpSignal } from '../help'

const TEXT: Record<'ko' | 'en', Record<HelpSignal, string>> = {
  ko: {
    'low-gpa': '누적 GPA가 2.0 아래예요. 수강 계획 전에 advisor와 먼저 이야기해 보세요.',
    'gpa-drop': '지난 학기 성적이 많이 떨어졌어요. 혼자 고민하지 말고 도움을 받아 보세요.',
    fails: '지난 학기에 F·W가 여러 개예요. 재수강·학점 부담을 advisor와 정해 보세요.',
    leave: '휴학·군복무는 복학 시기와 장학·비자에 영향을 줄 수 있어요. advisor 확인이 필요해요.',
  },
  en: {
    'low-gpa': 'Your cumulative GPA is under 2.0. Talk with an advisor before planning courses.',
    'gpa-drop': 'Your grades dropped a lot last term. You do not have to figure this out alone.',
    fails: 'Several F/W grades last term. Decide retakes and load with an advisor.',
    leave: 'Leave or military service can affect return timing, scholarships and visas. Confirm with an advisor.',
  },
}

/** "Talk to a person" strip: only when the record or the answers show a reason. Official Mason Korea pages only. */
export function HelpLinks() {
  const s = useStore()
  const signals = helpSignals(s.profile, s.quick)
  if (signals.length === 0) return null
  const ko = s.lang === 'ko'
  const wellbeing = signals.some((x) => x !== 'leave')
  return (
    <aside className="help" aria-label={ko ? '도움 받을 곳' : 'Get help'}>
      <ul>
        {signals.map((x) => (
          <li key={x}>{TEXT[ko ? 'ko' : 'en'][x]}</li>
        ))}
      </ul>
      <p className="help-links">
        <a href={LINKS.advising} target="_blank" rel="noopener noreferrer">
          {ko ? 'Advisor 예약' : 'Book an advisor'}
        </a>
        {wellbeing ? (
          <a href={LINKS.counseling} target="_blank" rel="noopener noreferrer">
            {ko ? '상담센터 (무료·한국어 가능)' : 'Counseling (free, Korean/English)'}
          </a>
        ) : null}
        {wellbeing ? (
          <a href={LINKS.arc} target="_blank" rel="noopener noreferrer">
            {ko ? '학습 지원(ARC)' : 'Academic Resource Center'}
          </a>
        ) : null}
      </p>
    </aside>
  )
}
