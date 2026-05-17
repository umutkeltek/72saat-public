import type { IncidentContext, HouseholdProfile, HouseholdStatusPacket } from '@72saat/contracts';

export function baseContext(overrides: Partial<IncidentContext> = {}): IncidentContext {
  return {
    mode: 'prepare_plan',
    phase: 'prepare',
    location_source: 'profile',
    location_confidence: 'high',
    coastal: false,
    observed_facts: [],
    prior_based_concerns: [],
    unknowns: [],
    observation_reliability: 'direct',
    connectivity: 'online',
    hazards: [],
    vulnerability_flags: [],
    language: 'tr',
    ...overrides,
  };
}

export function baseProfile(): HouseholdProfile {
  return {
    household_id: '11111111-2222-3333-4444-555555555555',
    household_code: 'TESTHH-001',
    created_at: '2026-04-16T10:00:00+03:00',
    updated_at: '2026-04-16T10:00:00+03:00',
    home_district: 'Kadıköy',
    preferred_language: 'tr',
    members: [
      {
        member_id: '11111111-2222-3333-4444-000000000001',
        display_name: 'Anne',
        age_band: 'adult',
        vulnerability_flags: [],
      },
      {
        member_id: '11111111-2222-3333-4444-000000000002',
        display_name: 'Baba',
        age_band: 'adult',
        vulnerability_flags: [],
      },
    ],
    emergency_contacts: [],
    meeting_points: [],
    exit_routes: [],
    emergency_kit: [],
  };
}

export function basePacket(
  overrides: Partial<HouseholdStatusPacket> = {},
): HouseholdStatusPacket {
  return {
    packet_id: '22222222-3333-4444-5555-666666666666',
    version: 1,
    household_code: 'TESTHH-001',
    timestamp_local: '2026-04-16T10:00:00+03:00',
    location_state: 'at_home',
    people_safe_count: 2,
    people_injured_count: 0,
    people_missing_count: 0,
    vulnerability_flags: [],
    hazard_flags: [],
    supply_status: { water: 'ok', meds: 'ok', power: 'ok', food: 'ok' },
    immediate_needs: [],
    contactability: 'phone',
    notes: '',
    attachments: [],
    share_scope: 'coordinator',
    source_type: 'self_report',
    ...overrides,
  };
}
