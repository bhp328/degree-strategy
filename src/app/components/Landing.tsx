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
    ? {
        title: '언제 졸업할 수 있을까요?',
        sub: '예시로 결과를 먼저 보고, 내 PDF로 바로 계산해 보세요.',
        sample: '예시로 30초 체험',
        sampleSub: '가상 학생 기록으로 결과 바로 보기',
        upload: '내 PDF 올리기',
        uploadSub: '성적표 · Degree Audit (끌어놓기 가능)',
        safe: '이름·학번은 외부로 전송하지 않아요',
        manual: 'PDF 없이 직접 입력',
        manualSub: '이수한 과목을 직접 입력해 시작해요',
        resume: '저장된 계획 이어서 보기',
        resumeSub: '이 기기에 저장된 계획 불러오기',
        beta: '베타 · Computational and Data Sciences (BS) 실제 Audit로 검증 · 2026년 12월 업데이트',
      }
    : {
        title: 'When can you graduate?',
        sub: 'Preview with a sample student first, then calculate with your PDFs.',
        sample: 'Try 30-second sample',
        sampleSub: 'Explore an instant result with sample data',
        upload: 'Upload my PDFs',
        uploadSub: 'Transcript & Degree Audit (drag and drop)',
        safe: 'Name and student ID never leave this browser',
        manual: 'Enter courses manually',
        manualSub: 'Add completed courses one by one',
        resume: 'Continue saved plan',
        resumeSub: 'Resume plan stored on this device',
        beta: 'Beta · Verified against a real CDS (BS) audit · Updated Dec 2026',
      }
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


        <div className="land-meta muted">
          <p>
            {t('land.local')} · <PolicyLink lang={s.lang} />
          </p>
          <p>{L.beta}</p>
        </div>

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
