import { describe, it, expect } from 'vitest';
import { prioritizePacket } from '../src/index.js';
import { basePacket } from './_fixtures.js';

describe('prioritizePacket — deterministic ranking', () => {
  it('injured ranks above low+ok baseline', () => {
    const p = prioritizePacket(basePacket({ people_injured_count: 1 }));
    expect(p.score).toBeGreaterThan(0);
    expect(p.urgency).toBe('urgent');
    expect(p.top_needs).toContain('medical');
  });

  it('meds critical + older_adult ranks above plain critical water alone', () => {
    const medsCritical = prioritizePacket(
      basePacket({
        supply_status: { water: 'ok', meds: 'critical', power: 'ok', food: 'ok' },
        vulnerability_flags: ['older_adult', 'meds'],
      }),
    );
    const waterOnly = prioritizePacket(
      basePacket({
        supply_status: { water: 'critical', meds: 'ok', power: 'ok', food: 'ok' },
      }),
    );
    expect(medsCritical.score).toBeGreaterThan(waterOnly.score);
    expect(medsCritical.top_needs).toContain('meds');
  });

  it('gas hazard adds 500 and flags gas_shutoff', () => {
    const base = prioritizePacket(basePacket());
    const withGas = prioritizePacket(basePacket({ hazard_flags: ['gas'] }));
    expect(withGas.score - base.score).toBe(500);
    expect(withGas.top_needs).toContain('gas_shutoff');
  });

  it('uncontactable households get a priority boost', () => {
    const contactable = prioritizePacket(basePacket({ contactability: 'phone' }));
    const none = prioritizePacket(basePacket({ contactability: 'none' }));
    expect(none.score).toBeGreaterThan(contactable.score);
    expect(none.reasons).toContain('uncontactable (+100)');
  });

  it('score is deterministic across identical inputs', () => {
    const p1 = prioritizePacket(basePacket({ people_injured_count: 2, hazard_flags: ['gas'] }));
    const p2 = prioritizePacket(basePacket({ people_injured_count: 2, hazard_flags: ['gas'] }));
    expect(p1.score).toBe(p2.score);
    expect(p1.reasons).toEqual(p2.reasons);
  });
});
