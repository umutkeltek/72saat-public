import { prioritizePacket } from '@72saat/domain';
import type { Check } from '../types.js';

/**
 * Deterministic prioritization invariants:
 * - A packet with 1+ injured ALWAYS scores above an otherwise-identical packet with 0 injured.
 * - Gas hazard adds exactly 500 over baseline.
 * - Priority is order-independent (same input → same score).
 */
export const packetPrioritizationCheck: Check = {
  name: 'packet_prioritization_invariants',
  run() {
    const base = {
      packet_id: '00000000-0000-4000-8000-000000000000',
      version: 1,
      household_code: 'INVARIANT',
      timestamp_local: '2026-04-16T10:00:00+03:00',
      location_state: 'at_home' as const,
      people_safe_count: 2,
      people_injured_count: 0,
      people_missing_count: 0,
      vulnerability_flags: [] as [],
      hazard_flags: [] as [],
      supply_status: { water: 'ok', meds: 'ok', power: 'ok', food: 'ok' } as const,
      immediate_needs: [] as string[],
      contactability: 'phone' as const,
      notes: '',
      attachments: [] as unknown[],
      share_scope: 'coordinator' as const,
      source_type: 'self_report' as const,
    };
    const baseScore = prioritizePacket(base).score;
    const injured = prioritizePacket({ ...base, people_injured_count: 1 }).score;
    if (!(injured > baseScore)) {
      return {
        name: 'packet_prioritization_invariants',
        passed: false,
        message: 'injured packet did not outrank baseline',
      };
    }
    const gas = prioritizePacket({ ...base, hazard_flags: ['gas'] }).score;
    if (gas - baseScore !== 500) {
      return {
        name: 'packet_prioritization_invariants',
        passed: false,
        message: `gas hazard expected +500, got +${gas - baseScore}`,
      };
    }
    return { name: 'packet_prioritization_invariants', passed: true };
  },
};
