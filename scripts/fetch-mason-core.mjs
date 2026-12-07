#!/usr/bin/env node
/**
 * Builds src/knowledge/masonCore.json from the official GMU catalog (no guessing):
 *  - every course whose catalog entry says "Mason Core: …, <category>" (Arts, Global Contexts, …)
 *  - its title, credits, and whether the entry lists required/recommended prerequisites or class/major limits
 * Usage: node scripts/fetch-mason-core.mjs [2025-2026]
 */
import { writeFileSync } from 'node:fs'

const year = process.argv[2] ?? '2025-2026'
const base = `https://catalog.gmu.edu/archives/${year}`
const CATS = {
  Arts: 'UFA',
  'Global Contexts': 'UGCX',
  'Global History': 'UGLH',
  Literature: 'ULIT',
  'Social/Behavioral Sciences': 'USBS',
  'Natural Science Overview': 'UNSO',
  'Natural Science with Lab': 'UNSL',
  'Info Tech & Computing': 'UITC',
  'Quantitative Reasoning': 'UQR',
  'Writing Intensive in Major': 'UWIM',
  'Mason Apex': 'UAPX',
}
const get = async (url) => (await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (catalog reader)' } })).text()
const text = (html) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&rsquo;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim()

const core = await get(`${base}/mason-core/`)
const subjects = [...new Set([...core.matchAll(/showCourse\(this, '([A-Z]{2,4}) \d{3}'\)/g)].map((m) => m[1]))]
const courses = []
for (const s of subjects) {
  const html = await get(`${base}/courses/${s.toLowerCase()}/`)
  for (const block of html.split('<div class="courseblock">').slice(1)) {
    const t = text(block.split('</div>\n</div>')[0] ?? block)
    const head = /^([A-Z]{2,4}) (\d{3}): (.*?)\. (\d+(?:-\d+)?) credits?\./.exec(t)
    if (!head) continue
    const line = /Mason Core: (.*?)(?=Registration|Specialized|Schedule|Requisite|Recommended|Required|Equivalent|Grading|$)/.exec(t)?.[1] ?? ''
    const cats = line.split(',').map((x) => CATS[x.trim()]).filter(Boolean)
    if (!cats.length) continue
    const flags = []
    if (/Required (Prerequisite|Corequisite)/i.test(t)) flags.push('pre')
    else if (/Recommended Prerequisite/i.test(t)) flags.push('rec')
    if (/class of (Junior|Senior)|Freshman may not|Sophomore may not/i.test(t)) flags.push('class')
    if (/limited to students (?:in|with)[^.]{0,80}(major|program|college|school|degree|concentration)/i.test(t)) flags.push('major')
    courses.push({ code: `${head[1]} ${head[2]}`, title: head[3], credits: head[4], cats, flags })
  }
}
courses.sort((a, b) => a.code.localeCompare(b.code))
const out = {
  source: `${base}/mason-core/ and ${base}/courses/<subject>/`,
  checked: new Date().toISOString().slice(0, 10),
  note: 'Mason Core category per course from its catalog entry. flags: pre = required prerequisite/corequisite, rec = recommended prerequisite, class = class-standing limit, major = limited to a major/program.',
  courses: courses.map((c) => [c.code, c.title, c.credits, c.cats.join(' '), c.flags.join('+')]),
}
writeFileSync(new URL('../src/knowledge/masonCore.json', import.meta.url), JSON.stringify(out, null, 0).replace(/\],\[/g, '],\n['))
console.log(`${courses.length} courses from ${subjects.length} subjects`)
