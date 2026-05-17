import type { ObservationReliability } from '@72saat/contracts';

/**
 * Observation hierarchy per data/policies/observation_hierarchy.yaml.
 * Lower number = higher reliability. 'unknown' is intentionally worst.
 */
export const OBSERVATION_TIER: Record<ObservationReliability, number> = {
  direct: 1,
  household_relay: 2,
  neighbor_report: 3,
  building_rumor: 4,
  social_rumor: 5,
  prior_only: 6,
  unknown: 7,
};

export function deriveObservationTier(r: ObservationReliability): number {
  return OBSERVATION_TIER[r];
}

export function isReliableEnoughForUrgency(r: ObservationReliability): boolean {
  return OBSERVATION_TIER[r] <= OBSERVATION_TIER.neighbor_report;
}

export function outranks(a: ObservationReliability, b: ObservationReliability): boolean {
  return OBSERVATION_TIER[a] < OBSERVATION_TIER[b];
}
