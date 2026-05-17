import { describe, it, expect } from 'vitest';
import {
  deriveObservationTier,
  outranks,
  isReliableEnoughForUrgency,
  applySafetyOverrides,
} from '../src/index.js';
import { baseContext } from './_fixtures.js';

describe('observation hierarchy', () => {
  it('direct outranks every other tier', () => {
    expect(outranks('direct', 'household_relay')).toBe(true);
    expect(outranks('direct', 'neighbor_report')).toBe(true);
    expect(outranks('direct', 'social_rumor')).toBe(true);
    expect(outranks('direct', 'prior_only')).toBe(true);
    expect(outranks('direct', 'unknown')).toBe(true);
  });

  it('prior_only ranks worse than every observed tier except unknown', () => {
    expect(outranks('direct', 'prior_only')).toBe(true);
    expect(outranks('household_relay', 'prior_only')).toBe(true);
    expect(outranks('neighbor_report', 'prior_only')).toBe(true);
    expect(outranks('social_rumor', 'prior_only')).toBe(true);
    expect(outranks('prior_only', 'unknown')).toBe(true);
  });

  it('only direct + household_relay + neighbor_report are reliable enough for urgent', () => {
    expect(isReliableEnoughForUrgency('direct')).toBe(true);
    expect(isReliableEnoughForUrgency('household_relay')).toBe(true);
    expect(isReliableEnoughForUrgency('neighbor_report')).toBe(true);
    expect(isReliableEnoughForUrgency('building_rumor')).toBe(false);
    expect(isReliableEnoughForUrgency('social_rumor')).toBe(false);
    expect(isReliableEnoughForUrgency('prior_only')).toBe(false);
  });

  it('downgrades urgent → act_now when observation is rumor-tier only', () => {
    const ctx = baseContext({
      phase: 'first_10_minutes',
      hazards: ['gas'],
      observation_reliability: 'social_rumor',
    });
    const v = applySafetyOverrides(ctx);
    expect(v.urgency).toBe('act_now');
    expect(v.activation_reasons).toContain('urgency_downgraded_due_to_rumor_tier');
    expect(v.forbid_claims).toContain('present_rumor_as_fact');
  });

  it('tiers are strictly monotonic', () => {
    const order = [
      'direct',
      'household_relay',
      'neighbor_report',
      'building_rumor',
      'social_rumor',
      'prior_only',
      'unknown',
    ] as const;
    for (let i = 1; i < order.length; i++) {
      expect(deriveObservationTier(order[i]!)).toBeGreaterThan(
        deriveObservationTier(order[i - 1]!),
      );
    }
  });
});
