import { useRef, useState } from 'react'
import type { ChangeEvent, DragEvent } from 'react'
import { useStore } from '../store'
import { TopBar } from './Chrome'
import { PolicyLink } from './PrivacyPolicy'
import { IconCheck, IconLock, IconUpload, IconWarn, Sq } from './Glyphs'

const STRIP: ('study' | 'leave' | 'summer' | 'none')[] = ['study', 'study', 'summer', 'study', 'leave', 'study', 'study', 'study']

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

  return (
    <div className="page">
      <TopBar />
      <main className="land">
        <div className="hero-strip" aria-hidden="true">
          {STRIP.map((k, i) => (
            <span key={i} style={{ ['--i' as string]: i }}>
              <Sq kind={k} grad={i === STRIP.length - 1} fx={i === STRIP.length - 1} />
            </span>
          ))}
        </div>
        <h1 className="h1">{t('land.title')}</h1>
        <p className="h1-sub">{t('land.sub')}</p>

        <ol className="steps" aria-label="steps">
          <li><b className="num">1</b>{t('land.step1')}</li>
          <li><b className="num">2</b>{t('land.step2')}</li>
          <li><b className="num">3</b>{t('land.step3')}</li>
        </ol>

        <label
          className={`drop${over ? ' over' : ''}${reading ? ' busy' : ''}`}
          onDragOver={(e) => {
            e.preventDefault()
            setOver(true)
          }}
          onDragLeave={() => setOver(false)}
          onDrop={onDrop}
        >
          <input ref={input} type="file" accept="application/pdf,.pdf" multiple className="sr" onChange={onPick} />
          <IconUpload />
          <b>{reading ? t('land.reading') : t('land.drop')}</b>
          <span>{t('land.dropSub')}</span>
        </label>

        <p className="local">
          <IconLock />
          <span>
            <b>{t('land.local')}</b>
            <br />
            <span className="muted">{t('land.localSub')}</span>{' '}
            <PolicyLink lang={s.lang} />
          </span>
        </p>
        <p className="beta-scope muted">
          {s.lang === 'ko'
            ? '베타: Computational and Data Sciences(BS)만 실제 Audit으로 검증했어요. 다른 전공은 준비 중이라 결과가 부정확할 수 있어요. 결과 화면에서 동의하면 비식별 학업 정보를 저장해 전공 지원을 넓히는 데 써요.'
            : 'Beta: only Computational and Data Sciences (BS) is verified with real audits. Other majors are in preparation and results may be inaccurate. If you opt in on the results screen, de-identified academic data helps us add majors.'}
        </p>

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


        <div className="alt">
          <button type="button" className="link" disabled={reading} onClick={s.manualProfile}>{t('land.manual')}</button>
          <button type="button" className="link strong" disabled={reading} onClick={() => void s.loadSample()}>
            {t('land.sample')}
          </button>
          <span className="muted">{t('land.sampleNote')}</span>
          {s.hasSaved && s.profile ? (
            <button type="button" className="link" onClick={() => s.go(s.strategies.length > 0 ? 'workspace' : 'profile')}>
              {t('land.resume')}
            </button>
          ) : null}
        </div>

        <details className="help">
          <summary>{t('land.help')}</summary>
          <p>{t('land.help1')}</p>
          <p>{t('land.help2')}</p>
        </details>
      </main>
    </div>
  )
}
