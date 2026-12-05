/**
 * Control, bidi and zero-width characters that must never reach a prompt or a log.
 * Built from code points (ASCII source) so no invisible characters live in this repository.
 * Keeps \t (9), \n (10) and \r (13).
 */
const RANGES: readonly (readonly [number, number])[] = [
  [0x00, 0x08],
  [0x0b, 0x0c],
  [0x0e, 0x1f],
  [0x7f, 0x9f],
  [0x200b, 0x200f],
  [0x2028, 0x202e],
  [0x2060, 0x206f],
  [0xfeff, 0xfeff],
]

const source = `[${RANGES.map(([a, b]) => `${String.fromCharCode(a)}-${String.fromCharCode(b)}`).join('')}]`

/** Fresh global regex each call (global regexes carry lastIndex state). */
export function controlCharsRe(): RegExp {
  return new RegExp(source, 'g')
}

export function stripControl(s: string): string {
  return s.replace(controlCharsRe(), ' ')
}
