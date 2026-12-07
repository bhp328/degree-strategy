import type { Analysis } from './model'

/**
 * The three lines shown at the top of the results after the AI advice: why the recommended plan, then what to do next,
 * then what to ask the advisor. Longer reasoning stays under "details".
 */
export function aiKeyLines(a: Analysis | null | undefined, recName: string | undefined, ko: boolean): string[] {
  if (!a) return []
  const out: string[] = []
  if (a.recommendWhy) out.push(recName ? `${ko ? '추천' : 'Pick'} ${recName}: ${a.recommendWhy}` : a.recommendWhy)
  out.push(...a.nextActions)
  out.push(...a.advisorQuestions.map((q) => (ko ? `Advisor에게 물어보기: ${q}` : `Ask your advisor: ${q}`)))
  const seen = new Set<string>()
  return out
    .map((x) => x.trim())
    .filter((x) => x && !seen.has(x) && seen.add(x))
    .slice(0, 3)
}
