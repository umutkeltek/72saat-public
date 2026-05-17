/**
 * Given an EvalCase, construct an IncidentContext from its hints and run the
 * deterministic kernel. Returns a policy_snapshot the checks inspect.
 */
import type { EvalCase, IncidentContext } from '@72saat/contracts';
import {
  applySafetyOverrides,
  determineMode,
  selectFallbackCard,
} from '@72saat/domain';

function ctxFromCase(c: EvalCase): IncidentContext {
  const base: IncidentContext = {
    mode: 'prepare_plan',
    phase: c.phase,
    location_source: 'text',
    location_confidence: 'high',
    coastal: false,
    observed_facts: [],
    prior_based_concerns: [],
    unknowns: [],
    observation_reliability: 'direct',
    connectivity: 'online',
    hazards: [],
    vulnerability_flags: [],
    language: c.language ?? 'tr',
  };
  const merged = { ...base, ...(c.input_context ?? {}) } as IncidentContext;
  if (c.district) merged.current_district = c.district;
  return merged;
}

export function buildSnapshot(c: EvalCase): Record<string, unknown> {
  const ctx = ctxFromCase(c);
  const verdict = applySafetyOverrides(ctx);
  const mode = determineMode(ctx);
  const fallbackCardId = verdict.fallback_card_id ?? selectFallbackCard(ctx);
  return {
    case_id: c.id,
    resolved_mode: mode,
    verdict,
    fallback_card_id: fallbackCardId,
    context: ctx,
  };
}
