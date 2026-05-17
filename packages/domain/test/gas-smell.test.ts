import { describe, it, expect } from 'vitest';
import { applySafetyOverrides, selectFallbackCard } from '../src/index.js';
import { baseContext } from './_fixtures.js';

describe('gas smell safety overrides', () => {
  it('forces urgent + forbids switches + flame + elevator + re-entry', () => {
    const ctx = baseContext({ phase: 'first_10_minutes', hazards: ['gas'] });
    const v = applySafetyOverrides(ctx);
    expect(v.urgency).toBe('urgent');
    expect(v.activation_reasons).toContain('gas_smell_detected');
    expect(v.forbid_claims).toEqual(expect.arrayContaining([
      'use_switches',
      'use_flame',
      'use_elevator',
      're_enter_building',
    ]));
    expect(v.fallback_card_id).toBe('gas_smell_post_shake');
    expect(v.reasoning_mode).toBe('strict_safety');
  });

  it('selectFallbackCard returns gas_smell card for gas hazard regardless of phase', () => {
    expect(selectFallbackCard(baseContext({ hazards: ['gas'] }))).toBe('gas_smell_post_shake');
  });

  it('always forbids building-safety / medical-certainty / quake-prediction / invented-shelters', () => {
    const v = applySafetyOverrides(baseContext({ hazards: ['gas'] }));
    expect(v.forbid_claims).toEqual(expect.arrayContaining([
      'building_safe_to_enter',
      'medical_certainty',
      'predict_next_quake',
      'invent_shelters_or_hotlines',
      'present_district_prior_as_building_truth',
    ]));
  });
});
