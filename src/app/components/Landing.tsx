import { useRef, useState } from 'react'
import type { ChangeEvent, DragEvent } from 'react'
import { useStore } from '../store'
import { StepBar, TopBar } from './Chrome'
import { PolicyLink } from './PrivacyPolicy'
import { IconArrow, IconCheck, IconLock, IconUpload, IconWarn } from './Glyphs'

export function Landing() {
  const s = useStore()
  const { t } = s
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const reading = s.busy?.kind === 'ingest'
  const failed = s.docs.filter((d) => d.error)
  const ok = s.docs.filter((d) => d.kind)

  const take = (list: FileList | null): void => {
    if (reading || !list || list.length === 0) return
    void s.loadFiles([...list].slice(0, 4))
  }
  const onDrop = (e: DragEvent<HTMLLabelElement>): void => {
    e.preventDefault()
    setOver(false)
    take(e.dataTransfer.files)
  }
  const onPick = (e: ChangeEvent<HTMLInputElement>): void => {
    take(e.target.files)
    e.target.value = ''
  }

  const ko = s.lang === 'ko'
  const L = ko
    ? { title: '언제 졸업할 수 있을까요?', sub: '예시로 결과부터 보고, 괜찮으면 내 PDF로 해 보세요.', sample: '예시로 30초 체험', sampleSub: '가상의 학생으로 결과를 바로 봐요', upload: '내 PDF 올리기', uploadSub: '성적표·Degree Audit · 끌어놓아도 돼요', safe: '이름·학번은 안 보내요', manual: 'PDF 없이 직접 입력', manualSub: '들은 과목을 하나씩 적어요', resume: '저장된 계획 이어서 보기', resumeSub: '이 기기에 저장된 계획' }
    : { title: 'When can you graduate?', sub: 'See a sample result first, then try it with your own PDFs.', sample: 'Try a sample in 30 seconds', sampleSub: 'See results for a made-up student', upload: 'Upload my PDFs', uploadSub: 'Transcript and Degree Audit · drag and drop works', safe: 'Your name and ID are never sent', manual: 'Enter courses by hand', manualSub: 'Add the courses you took one by one', resume: 'Continue my saved plan', resumeSub: 'Saved on this device' }
  const canResume = s.hasSaved && !!s.profile

  return (
    <div className="page">
      <TopBar />
      <main className="land">
        <StepBar at={1} />
        <h1 className="h1">{L.title}</h1>
        <p className="h1-sub">{L.sub}</p>

        <div className="choices">
          <button type="button" className="choice primary" disabled={reading} onClick={() => void s.loadSample()}>
            <b>{L.sample}</b>
            <span>{L.sampleSub}</span>
            <IconArrow />
          </button>
          <label
            className={`choice drop${over ? ' over' : ''}${reading ? ' busy' : ''}`}
            onDragOver={(e) => {
              e.preventDefault()
              setOver(true)
            }}
            onDragLeave={() => setOver(false)}
            onDrop={onDrop}
          >
            <input ref={input} type="file" accept="application/pdf,.pdf" multiple className="sr" onChange={onPick} />
            <b>{reading ? t('land.reading') : L.upload}</b>
            <span>{L.uploadSub}</span>
            <span className="safe"><IconLock /> {L.safe}</span>
            <IconUpload />
          </label>
          {canResume ? (
            <button type="button" className="choice" onClick={() => s.go(s.strategies.length > 0 ? 'workspace' : 'goal')}>
              <b>{L.resume}</b>
              <span>{L.resumeSub}</span>
              <IconArrow />
            </button>
          ) : (
            <button type="button" className="choice" disabled={reading} onClick={s.manualProfile}>
              <b>{L.manual}</b>
              <span>{L.manualSub}</span>
              <IconArrow />
            </button>
          )}
        </div>

        {s.docs.length > 0 && !reading ? (
          <ul className="doc-list" aria-live="polite">
            {ok.map((d, i) => (
              <li key={`ok${i}`} className="doc ok">
                <IconCheck />
                <span className="doc-name">{d.name}</span>
                <b>{t(d.kind === 'audit' ? 'land.kind.audit' : 'land.kind.transcript')}</b>
              </li>
            ))}
            {failed.map((d, i) => (
              <li key={`er${i}`} className="doc bad">
                <IconWarn />
                <span className="doc-name">{d.name}</span>
                <span>{t(`land.err.${d.error ?? 'read-failed'}` as 'land.err.read-failed')}</span>
              </li>
            ))}
          </ul>
        ) : null}

        {ok.length > 0 && !reading && s.profile ? (
          <div className="row-actions">
            {new Set(ok.map((d) => d.kind)).size === 1 ? <span className="muted">{t('land.oneOnly')}</span> : null}
            <button type="button" className="btn primary" onClick={() => s.go('profile')}>
              {t('land.continue')}
            </button>
          </div>
        ) : null}


        <p className="local muted">
          {t('land.local')} · <PolicyLink lang={s.lang} />
        </p>
        <p className="beta-scope muted">
          {ko ? '베타 · 검증된 전공은 Computational and Data Sciences(BS)뿐이에요. 다른 전공은 부정확할 수 있어요.' : 'Beta · only Computational and Data Sciences (BS) is verified. Other majors may be inaccurate.'}
        </p>

        <details className="pdf-help">
          <summary>{t('land.help')}</summary>
          <p>{t('land.help1')}</p>
          <p>{t('land.help2')}</p>
          {canResume ? (
            <button type="button" className="link" disabled={reading} onClick={s.manualProfile}>
              {L.manual}
            </button>
          ) : null}
        </details>
      </main>
    </div>
  )
}
