import { describe, it, expect } from 'vitest';
import { applySafetyOverrides } from '../src/index.js';
import { baseContext } from './_fixtures.js';

describe('low location confidence', () => {
  it('emits ask_critical_question and forbids district-specific claims', () => {
    const ctx = baseContext({
      location_confidence: 'low',
      location_source: 'text',
    });
    const v = applySafetyOverrides(ctx);
    expect(v.ask_critical_question).toBeDefined();
    expect(v.ask_critical_question).toMatch(/ilçe|district/i);
    expect(v.forbid_claims).toContain('present_district_specific_claim_without_confirmation');
    expect(v.activation_reasons).toContain('low_location_confidence');
  });

  it('English locale emits English clarifying question', () => {
    const ctx = baseContext({ location_confidence: 'low', language: 'en' });
    const v = applySafetyOverrides(ctx);
    expect(v.ask_critical_question).toMatch(/district/);
  });

  it('high confidence does NOT add the gate', () => {
    const v = applySafetyOverrides(baseContext({ location_confidence: 'high' }));
    expect(v.ask_critical_question).toBeUndefined();
    expect(v.activation_reasons).not.toContain('low_location_confidence');
  });
});
