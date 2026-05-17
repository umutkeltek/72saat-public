import { z } from 'zod';
import { Urgency } from './enums.js';

/**
 * ModelOutput — internal grammar for ALL model-facing responses.
 * Schema matches docs/RUNTIME_PROMPTS.md:89–118 verbatim.
 *
 * HARD RULES:
 * - observed, prior_based_concerns, and unknowns MUST be distinct arrays. No mixing.
 * - action_card is capped at 5 steps (shock-mode length rule).
 * - boundary_note states what 72Saat cannot verify — always present, even if empty string.
 */
export const ModelOutput = z.object({
  observed: z.array(z.string()),
  prior_based_concerns: z.array(z.string()),
  unknowns: z.array(z.string()),
  urgency: Urgency,
  action_card: z.array(z.string().min(1)).max(5),
  boundary_note: z.string(),
});
export type ModelOutput = z.infer<typeof ModelOutput>;
