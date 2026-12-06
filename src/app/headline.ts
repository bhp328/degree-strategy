import type { TFn } from './i18n'

export interface HeadlineInput {
  errors: number
  gradTerm: string | null
  shortfall: number
  upperShortfall: number
}

/**
 * The line at the top of the workspace. A plan that does not reach graduation says WHAT is missing
 * (credits and/or upper-level credits) before anything else; issue counts only come second.
 */
export function headlineFor(e: HeadlineInput | undefined, t: TFn): string {
  if (!e) return t('ws.creditUnknown')
  if (e.gradTerm) return e.errors ? t('ws.draftIssues', { n: e.errors }) : t('ws.creditTermOk', { term: e.gradTerm })
  const short =
    e.shortfall > 0 && e.upperShortfall > 0
      ? t('ws.shortBoth', { c: e.shortfall, u: e.upperShortfall })
      : e.shortfall > 0
        ? t('ws.creditShort', { n: e.shortfall })
        : e.upperShortfall > 0
          ? t('ws.upperShort', { n: e.upperShortfall })
          : ''
  if (short) return e.errors ? t('ws.shortCheck', { short, n: e.errors }) : short
  return e.errors ? t('ws.draftIssues', { n: e.errors }) : t('ws.creditUnknown')
}
