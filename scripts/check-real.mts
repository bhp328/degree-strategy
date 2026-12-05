/**
 * LOCAL-ONLY check against your own real files. Prints aggregate numbers only
 * (no names, IDs or course lists). Never commit the inputs.
 *
 *   DS_TRANSCRIPT="~/Downloads/Unofficial Transcript.pdf" \
 *   DS_AUDIT="~/Downloads/<audit>.pdf" npm run check:real
 *
 * Inputs may be .pdf or already-extracted .txt files.
 */
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { buildAiContext, scrubText } from '../src/lib/deidentify.ts'
import { computeStanding, verifyAgainstTranscript } from '../src/lib/engine.ts'
import { readPdfDocument, validatePdfBytes, type PdfDocumentLike } from '../src/lib/pdfCore.ts'
import { buildProfile } from '../src/lib/profile.ts'
import type { RequirementBlock } from '../src/lib/types.ts'

function resolvePath(p: string): string {
  return p.startsWith('~/') ? `${homedir()}${p.slice(1)}` : p
}

async function load(path: string): Promise<string> {
  const full = resolvePath(path)
  if (!/\.pdf$/i.test(full)) return readFileSync(full, 'utf8')
  const bytes = new Uint8Array(readFileSync(full))
  validatePdfBytes(bytes)
  const doc = await getDocument({ data: bytes, useWasm: false, disableFontFace: true }).promise
  const res = await readPdfDocument(doc as unknown as PdfDocumentLike)
  if (res.noText) throw new Error('no text in PDF (scanned?)')
  return res.text
}

function walk(bs: RequirementBlock[], f: (b: RequirementBlock, depth: number) => void, depth = 0): void {
  for (const b of bs) {
    f(b, depth)
    walk(b.children, f, depth + 1)
  }
}

const tPath = process.env.DS_TRANSCRIPT
const aPath = process.env.DS_AUDIT
if (!tPath && !aPath) {
  console.error('Set DS_TRANSCRIPT and/or DS_AUDIT to file paths.')
  process.exit(2)
}

const transcriptText = tPath ? await load(tPath) : undefined
const auditText = aPath ? await load(aPath) : undefined
const profile = buildProfile({ transcriptText, auditText })

const by = (s: string): number => profile.attempts.filter((a) => a.status === s).length
console.log('sources', JSON.stringify(profile.sources))
console.log('attempts', profile.attempts.length, `completed=${by('completed')} in_progress=${by('in_progress')} transfer=${by('transfer')} test=${by('test')}`)
console.log('withdrawn/non-GPA grades', profile.attempts.filter((a) => a.grade && !/^[A-D][+-]?$|^F$/.test(a.grade)).length)

if (transcriptText) {
  const st = computeStanding(profile.attempts)
  const v = verifyAgainstTranscript(profile)
  console.log('GPA computed', v.computedGpa, 'transcript', v.reportedGpa, 'match', v.gpaMatches)
  console.log('GPA hours computed', v.computedGpaHours, 'transcript', v.reportedGpaHours)
  console.log('quality points computed', v.computedQualityPoints, 'transcript', v.reportedQualityPoints)
  console.log('earned (institution) computed', v.computedEarnedInstitution, 'transcript', v.reportedEarnedInstitution)
  console.log('row quality-point mismatches', v.rowQualityMismatches, 'consistent', v.consistent)
  console.log('standing: earned', st.earnedCredits, 'upper', st.upperLevelCredits, 'in-progress', st.inProgressCredits)
}
if (auditText) {
  let blocks = 0
  let applied = 0
  const status: Record<string, number> = {}
  let maxDepth = 0
  let rules = 0
  walk(profile.requirements, (b, d) => {
    blocks++
    applied += b.courses.length
    status[b.status] = (status[b.status] ?? 0) + 1
    maxDepth = Math.max(maxDepth, d)
    rules += b.rules.length
  })
  console.log('audit roots', profile.requirements.length, 'blocks', blocks, 'maxDepth', maxDepth, 'applied-course rows', applied, 'rules', rules)
  console.log('audit block status', JSON.stringify(status))
  console.log('audit progress', JSON.stringify(profile.auditProgress))
  console.log('programs', profile.student.program.length, 'majors', profile.student.majors.length, 'minors', profile.student.minors.length, 'catalogYear', profile.student.catalogYear ?? '-')
}
console.log('warnings', profile.warnings.length, profile.warnings.map((w) => w.message.slice(0, 70)))

// privacy: the AI context must not contain any identifying string we found
const ctx = JSON.stringify(buildAiContext(profile))
const pii = [...profile.pii.names, ...profile.pii.gNumbers, ...profile.pii.advisors, ...profile.pii.emails]
const leaks = pii.filter((p) => p && ctx.toLowerCase().includes(p.toLowerCase())).length
const leaksRaw = pii.filter((p) => p && scrubText(p, profile.pii) === p).length
console.log('pii items found', pii.length, 'leaks in AI context', leaks, 'unscrubbed', leaksRaw, 'context bytes', ctx.length)
