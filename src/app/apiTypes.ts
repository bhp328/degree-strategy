/** Wire types come from the worker's schema (src/ai/schema.ts); the UI only imports them as types. */
export type {
  AnalyzeRequest,
  ReviseRequest,
  CompactStrategy,
  StrategyResponse,
  ReviseResponse,
  ApiOk,
  ApiErr,
  ProviderMeta,
  Basis as WireBasis,
} from '../ai/schema'

export type Lang = 'ko' | 'en'
