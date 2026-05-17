import { z } from 'zod';
import { Urgency, ReasoningMode, Phase } from './enums.js';
import { ProvenanceRef } from './provenance.js';

/**
 * PolicyVerdict — output of the deterministic policy gate.
 * Decides: what urgency, which tools are allowed, what claims are forbidden,
 * whether to fall back to a static card, and what reasoning mode downstream should use.
 */
export const PolicyVerdict = z.object({
  urgency: Urgency,
  allow_tool_calls: z.array(z.string()),
  forbid_claims: z.array(z.string()),
  ask_critical_question: z.string().optional(),
  fallback_card_id: z.string().optional(),
  reasoning_mode: ReasoningMode,
  activation_reasons: z.array(z.string()).default([]),
});
export type PolicyVerdict = z.infer<typeof PolicyVerdict>;

/**
 * ActionCard — the user-facing unit of guidance.
 * Always carries: why chosen, observed/prior/unknowns, and source_refs.
 * Max 5 steps. No motivational language.
 */
export const ActionCard = z.object({
  id: z.string(),
  title: z.string().max(120),
  language: z.enum(['tr', 'en']),
  phase: Phase,
  urgency: Urgency,
  why_chosen: z.string().max(500),
  observed_facts: z.array(z.string()),
  prior_based_concerns: z.array(z.string()),
  unknowns: z.array(z.string()),
  steps: z.array(z.string().min(1).max(240)).max(5),
  warnings: z.array(z.string()).default([]),
  source_refs: z.array(ProvenanceRef),
  boundary_note: z.string(),
  fallback_used: z.boolean().default(false),
  generated_at: z.string().datetime({ offset: true }),
});
export type ActionCard = z.infer<typeof ActionCard>;
