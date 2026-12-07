import { z } from 'zod'
import { CompactStrategySchema, ContextPayloadSchema } from './schema.ts'

/**
 * Wire schemas for the opt-in storage endpoints (POST/DELETE /api/cases, POST /api/feedback).
 * Top-level objects are strict: any extra field (a name, a student ID, a raw PDF) is rejected, not stored.
 * The nested context is the same minimized payload the AI receives; unknown keys inside it are dropped.
 */

/** Random deletion token made in the browser (32 bytes, hex). The server stores only its SHA-256. */
export const DeletionTokenSchema = z.string().regex(/^[a-f0-9]{64}$/)

export const FEEDBACK_CATEGORIES = ['advice', 'bug', 'request'] as const
export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number]
export const FEEDBACK_STEPS = ['landing', 'profile', 'goal', 'workspace'] as const
export const FEEDBACK_MAX_CHARS = 1000

const appVersion = z.string().regex(/^[\w.+-]{1,40}$/)
const rating = z.number().int().min(1).max(5)

export const CaseRequestSchema = z
  .object({
    /** Must be exactly true: the student ticked the separate "save this case" box. */
    optIn: z.literal(true),
    token: DeletionTokenSchema,
    appVersion,
    lang: z.enum(['ko', 'en']).optional(),
    goal: z.string().min(1).max(6000),
    context: ContextPayloadSchema,
    strategies: z.array(CompactStrategySchema).min(1).max(4),
    rating: rating.optional(),
    turnstileToken: z.string().max(2100).optional(),
  })
  .strict()
export type CaseRequest = z.infer<typeof CaseRequestSchema>

export const FeedbackRequestSchema = z
  .object({
    token: DeletionTokenSchema.optional(),
    appVersion,
    rating: rating.optional(),
    category: z.enum(FEEDBACK_CATEGORIES).optional(),
    text: z.string().max(FEEDBACK_MAX_CHARS).default(''),
    /** Coarse context only: a program code like "econ-ba" and the screen. */
    major: z.string().regex(/^[a-z0-9-]{1,24}$/).optional(),
    step: z.enum(FEEDBACK_STEPS).optional(),
    /** Id returned by POST /api/cases, sent only when the student opted in to case storage. */
    caseId: z.string().regex(/^[a-f0-9-]{36}$/).optional(),
    turnstileToken: z.string().max(2100).optional(),
  })
  .strict()
  .refine((f) => f.rating !== undefined || f.text.trim().length > 0, { message: 'rating or text required', path: ['text'] })
export type FeedbackRequest = z.input<typeof FeedbackRequestSchema>

export const DeleteRequestSchema = z.object({ token: DeletionTokenSchema, turnstileToken: z.string().max(2100).optional() }).strict()
