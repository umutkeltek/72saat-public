import { z } from 'zod';
import { ProvenanceRef } from './provenance.js';

/**
 * SafetyInvariant — one AFAD-derived rule that always overrides model prose.
 * Encoded from dossier §Temporal Model (lines 105–192).
 */
export const SafetyInvariant = z.object({
  id: z.string(),
  title: z.string(),
  phase: z.array(z.string()),
  rule: z.string(),
  forbids: z.array(z.string()).default([]),
  requires: z.array(z.string()).default([]),
  activation_conditions: z.array(z.string()).default([]),
  source_refs: z.array(ProvenanceRef).min(1),
});
export type SafetyInvariant = z.infer<typeof SafetyInvariant>;

export const SafetyInvariantsFile = z.object({
  version: z.string(),
  invariants: z.array(SafetyInvariant),
});
export type SafetyInvariantsFile = z.infer<typeof SafetyInvariantsFile>;

/**
 * ProhibitedInference — explicit "never do X" rule.
 * Encoded from dossier §10 (lines 398–421).
 */
export const ProhibitedInference = z.object({
  id: z.string(),
  rule: z.string(),
  example_of_violation: z.string().optional(),
  detection_hint: z.string().optional(),
  source_refs: z.array(ProvenanceRef).min(1),
});
export type ProhibitedInference = z.infer<typeof ProhibitedInference>;

export const ProhibitedInferencesFile = z.object({
  version: z.string(),
  prohibitions: z.array(ProhibitedInference),
});
export type ProhibitedInferencesFile = z.infer<typeof ProhibitedInferencesFile>;

/**
 * ObservationHierarchy — ordered tiers for resolving conflicts.
 * direct > household_relay > neighbor_report > building_rumor > social_rumor > prior_only
 */
export const ObservationHierarchy = z.object({
  version: z.string(),
  tiers: z.array(
    z.object({
      tier: z.number().int(),
      reliability: z.string(),
      definition: z.string(),
      overrides: z.array(z.string()).default([]),
    }),
  ),
  rules: z.array(z.string()),
});
export type ObservationHierarchy = z.infer<typeof ObservationHierarchy>;
