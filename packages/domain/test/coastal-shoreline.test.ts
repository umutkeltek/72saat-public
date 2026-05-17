import { describe, it, expect } from 'vitest';
import { applySafetyOverrides, determineMode } from '../src/index.js';
import { baseContext } from './_fixtures.js';

describe('coastal shoreline anomaly activation', () => {
  it('activates coast-away mode ONLY when coastal AND shoreline anomaly observed', () => {
    const ctx = baseContext({
      mode: 'shock_action',
      phase: 'first_10_minutes',
      coastal: true,
      observed_facts: ['deniz çekildi, plajda hiç su kalmadı'],
    });
    expect(determineMode(ctx)).toBe('coastal_risk');
    const v = applySafetyOverrides(ctx);
    expect(v.urgency).toBe('urgent');
    expect(v.activation_reasons).toContain('coastal_shoreline_anomaly_observed');
    expect(v.fallback_card_id).toBe('coastal_shoreline_anomaly');
  });

  it('does NOT activate coastal logic when inland', () => {
    const ctx = baseContext({
      mode: 'shock_action',
      phase: 'first_10_minutes',
      coastal: false,
      observed_facts: ['deniz çekildi'],
    });
    expect(determineMode(ctx)).not.toBe('coastal_risk');
    const v = applySafetyOverrides(ctx);
    expect(v.forbid_claims).toContain('activate_coastal_logic_inland');
  });

  it('does NOT activate coastal logic for coastal district when no shoreline observation', () => {
    const ctx = baseContext({
      mode: 'shock_action',
      phase: 'first_10_minutes',
      coastal: true,
      observed_facts: ['yıkık bina gördüm'],
    });
    expect(determineMode(ctx)).not.toBe('coastal_risk');
  });
});
