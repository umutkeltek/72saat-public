import type { HouseholdProfile, HouseholdStatusPacket } from '@72saat/contracts';

export interface StatusPacketInput {
  profile: HouseholdProfile;
  location_state: HouseholdStatusPacket['location_state'];
  people_safe_count: number;
  people_injured_count: number;
  people_missing_count: number;
  hazard_flags: HouseholdStatusPacket['hazard_flags'];
  supply_status: HouseholdStatusPacket['supply_status'];
  immediate_needs: string[];
  contactability: HouseholdStatusPacket['contactability'];
  notes?: string;
  share_scope: HouseholdStatusPacket['share_scope'];
  source_type?: HouseholdStatusPacket['source_type'];
  now?: string;
  packet_id?: string;
  version?: number;
}

function randomUUID(): string {
  // Prefer crypto.randomUUID in modern browsers/Node, fall back to v4-style pseudo-UUID.
  const cryptoObj = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (cryptoObj?.randomUUID) return cryptoObj.randomUUID();
  const b = (n: number) => Math.floor(Math.random() * (1 << n)).toString(16).padStart(n / 4, '0');
  return `${b(32)}-${b(16)}-4${b(12).slice(1)}-${(8 + Math.floor(Math.random() * 4)).toString(16)}${b(12).slice(1)}-${b(32)}${b(16)}`;
}

/**
 * Pure constructor for an immutable packet snapshot. Packets never get edited;
 * updates go through `update_status_packet` which calls this again with version+1.
 */
export function buildStatusPacket(input: StatusPacketInput): HouseholdStatusPacket {
  return {
    packet_id: input.packet_id ?? randomUUID(),
    version: input.version ?? 1,
    household_code: input.profile.household_code,
    ...(input.profile.unit ? { unit: input.profile.unit } : {}),
    ...(input.profile.floor ? { floor: input.profile.floor } : {}),
    ...(input.profile.home_district ? { district: input.profile.home_district } : {}),
    timestamp_local: input.now ?? new Date().toISOString(),
    location_state: input.location_state,
    people_safe_count: input.people_safe_count,
    people_injured_count: input.people_injured_count,
    people_missing_count: input.people_missing_count,
    vulnerability_flags: [
      ...new Set(input.profile.members.flatMap((m) => m.vulnerability_flags)),
    ],
    hazard_flags: input.hazard_flags,
    supply_status: input.supply_status,
    immediate_needs: input.immediate_needs,
    contactability: input.contactability,
    notes: (input.notes ?? '').slice(0, 500),
    attachments: [],
    share_scope: input.share_scope,
    source_type: input.source_type ?? 'self_report',
  };
}
