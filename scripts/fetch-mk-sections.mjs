#!/usr/bin/env node
/**
 * Builds src/knowledge/masonKoreaOfferings.json from the official Mason Korea course sections page (no guessing):
 * every course code that has a section in the given term at Songdo.
 * Usage: node scripts/fetch-mk-sections.mjs [202710 "Spring 2027"]
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const code = process.argv[2] ?? '202710'
const name = process.argv[3] ?? 'Spring 2027'
const url = `https://masonkorea.gmu.edu/course_sections?term=${code}`
const html = await (await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (catalog reader)' } })).text()
const codes = [...new Set([...html.matchAll(/\/courses\/([a-z]{2,4})(\d{3})\b/g)].map((m) => `${m[1].toUpperCase()} ${m[2]}`))].sort()
if (codes.length < 20) throw new Error(`only ${codes.length} codes: page layout changed?`)
const file = new URL('../src/knowledge/masonKoreaOfferings.json', import.meta.url)
const prev = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { terms: {} }
const out = {
  source: 'https://masonkorea.gmu.edu/course_sections?term=<code> (the page says it may lag the official Patriot Web schedule)',
  checked: new Date().toISOString().slice(0, 10),
  terms: { ...prev.terms, [name]: { url, codes } },
}
writeFileSync(file, JSON.stringify(out, null, 1).replace(/\n\s+"([A-Z]{2,4} \d{3})"/g, ' "$1"'))
console.log(`${name}: ${codes.length} courses`)
