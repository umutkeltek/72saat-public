import { describe, it, expect } from 'vitest';
import { applySafetyOverrides, determineMode, mergeDistrictPrior } from '../src/index.js';
import type { DistrictPriorPack } from '@72saat/contracts';
import { baseContext } from './_fixtures.js';

describe('during-shaking direct hazard overrides any prior', () => {
  it('direct debris observation upgrades urgency to urgent regardless of district prior', () => {
    const lowPrior: DistrictPriorPack = {
      district: 'TestDistrict',
      coastal: false,
      source_versions: ['test-v1'],
      scope: 'district_average_not_building_specific',
      physical_damage_band: 'very_low',
      infra_disruption_band: 'very_low',
      road_closure_band: 'very_low',
      shelter_pressure_band: 'very_low',
      social_vulnerability_band: 'very_low',
      tsunami_exposure_band: 'none',
      lifeline_focus: [],
      uncertainty_notes: [],
      status: 'seeded',
      provenance: [
        {
          claim: 'test',
          source_url: 'https://example.test/docs',
          section: 'test',
        },
      ],
      notes: [],
    };
    const ctx = baseContext({
      mode: 'shock_action',
      phase: 'during_shaking',
      hazards: ['debris'],
      observed_facts: ['koridorda düşen dolap var'],
      observation_reliability: 'direct',
    });
    const merged = mergeDistrictPrior(ctx, lowPrior);
    const verdict = applySafetyOverrides(merged);
    expect(determineMode(merged)).toBe('shock_action');
    expect(verdict.urgency).toBe('urgent');
    expect(verdict.activation_reasons).toContain('active_shaking');
    expect(merged.observed_facts).toEqual(ctx.observed_facts);
    // prior_based_concerns stays empty because prior bands are all very_low
    expect(merged.prior_based_concerns).toEqual([]);
  });

  it('mergeDistrictPrior does NOT touch observed_facts', () => {
    const ctx = baseContext({ observed_facts: ['direct: crack in wall'] });
    const prior: DistrictPriorPack = {
      district: 'Fatih',
      coastal: false,
      source_versions: ['v1'],
      scope: 'district_average_not_building_specific',
      physical_damage_band: 'high',
      infra_disruption_band: 'high',
      road_closure_band: 'high',
      shelter_pressure_band: 'high',
      social_vulnerability_band: 'high',
      tsunami_exposure_band: 'none',
      lifeline_focus: ['gas'],
      uncertainty_notes: [],
      status: 'seeded',
      provenance: [{ claim: 'x', source_url: 'https://example.test/a', page: 1 }],
      notes: [],
    };
    const merged = mergeDistrictPrior(ctx, prior);
    expect(merged.observed_facts).toEqual(['direct: crack in wall']);
    expect(merged.prior_based_concerns.length).toBeGreaterThan(0);
  });

  it('pending_extraction prior adds NO concerns (never fabricate)', () => {
    const ctx = baseContext();
    const stub: DistrictPriorPack = {
      district: 'NoData',
      coastal: false,
      source_versions: [],
      scope: 'district_average_not_building_specific',
      physical_damage_band: 'unknown',
      infra_disruption_band: 'unknown',
      road_closure_band: 'unknown',
      shelter_pressure_band: 'unknown',
      social_vulnerability_band: 'unknown',
      tsunami_exposure_band: 'none',
      lifeline_focus: [],
      uncertainty_notes: [],
      status: 'pending_extraction',
      provenance: [],
      notes: [],
    };
    const merged = mergeDistrictPrior(ctx, stub);
    expect(merged.prior_based_concerns).toEqual([]);
  });
});
