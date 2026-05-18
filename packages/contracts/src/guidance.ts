import { z } from 'zod';
import { Phase, Language } from './enums.js';
import { ProvenanceRef } from './provenance.js';

/**
 * GuidanceCard — source-attributed, phase-specific guidance.
 * Stored as JSON under data/guidance/cards/. Loaded at build time + cached offline.
 * Every step MUST trace back to provenance (AFAD, IFRC, IBB, WHO).
 */
export const GuidanceCard = z.object({
  id: z.string().regex(/^[a-z0-9_]+$/, 'lowercase snake_case id'),
  title: z.object({
    tr: z.string().max(140),
    en: z.string().max(140),
  }),
  language: Language.default('tr'),
  phase: Phase,
  applicable_modes: z.array(z.string()).default([]),
  steps: z.object({
    tr: z.array(z.string().min(1).max(240)).min(1).max(5),
    en: z.array(z.string().min(1).max(240)).min(1).max(5),
  }),
  warnings: z
    .object({
      tr: z.array(z.string()).default([]),
      en: z.array(z.string()).default([]),
    })
    .default({ tr: [], en: [] }),
  source_refs: z.array(ProvenanceRef).min(1),
  fallback_eligible: z.boolean().default(true),
  effective_date: z.string().optional(),
  last_verified_at: z.string().optional(),
  review_status: z.enum(['draft', 'reviewed', 'published', 'shipped']).default('draft'),
});
export type GuidanceCard = z.infer<typeof GuidanceCard>;
