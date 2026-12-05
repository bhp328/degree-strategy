import { expect, test } from 'vitest'
import { mergeImportedProfiles } from './ingest'
import { buildProfile } from '../lib/profile'
import { AUDIT_TEXT, TRANSCRIPT_TEXT } from '../lib/fixtures'

test('the second document keeps the first document data, even after a reload', () => {
  const transcript = buildProfile({ transcriptText: TRANSCRIPT_TEXT })
  const audit = buildProfile({ auditText: AUDIT_TEXT })
  const previous = JSON.parse(JSON.stringify(transcript))
  const combined = mergeImportedProfiles(previous, audit)
  expect(combined?.sources).toEqual({ audit: true, transcript: true })
  expect(combined?.attempts).toEqual(transcript.attempts)
  expect(combined?.requirements).toEqual(audit.requirements)
})

test('documents with conflicting student numbers are not combined', () => {
  const transcript = buildProfile({ transcriptText: TRANSCRIPT_TEXT })
  const audit = buildProfile({ auditText: AUDIT_TEXT })
  transcript.pii.gNumbers = ['G12345678']
  audit.pii.gNumbers = ['G87654321']
  expect(mergeImportedProfiles(transcript, audit)).toBeNull()
})
