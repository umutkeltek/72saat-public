import Dexie, { type Table } from 'dexie';
import type { HouseholdProfile, HouseholdStatusPacket } from '@72saat/contracts';

export type FollowUpState = 'new' | 'contacted' | 'in_progress' | 'resolved' | 'blocked';

export interface StoredHouseholdProfile extends HouseholdProfile {
  id?: string;
}

export interface StoredStatusPacket extends HouseholdStatusPacket {
  id?: string;
  stored_at: string;
}

export interface ImportedPacket extends HouseholdStatusPacket {
  id?: string;
  imported_at: string;
  raw_source?: string;
}

export interface CoordinatorFollowUp {
  packet_id: string;
  state: FollowUpState;
  notes: string;
  updated_at: string;
}

export class SevenTwoDB extends Dexie {
  household_profile!: Table<StoredHouseholdProfile, string>;
  status_packets!: Table<StoredStatusPacket, string>;
  imported_packets!: Table<ImportedPacket, string>;
  coordinator_follow_up!: Table<CoordinatorFollowUp, string>;

  constructor() {
    super('72saat');
    this.version(1).stores({
      household_profile: 'household_id, household_code, updated_at',
      status_packets: 'packet_id, household_code, version, timestamp_local',
      imported_packets: 'packet_id, household_code, imported_at',
      coordinator_follow_up: 'packet_id, state, updated_at',
    });
  }
}

export const db = new SevenTwoDB();

export async function getHouseholdProfile(): Promise<StoredHouseholdProfile | undefined> {
  return db.household_profile.toCollection().last();
}

export async function saveHouseholdProfile(
  profile: StoredHouseholdProfile,
): Promise<void> {
  await db.household_profile.put(profile);
}

export async function listPackets(): Promise<StoredStatusPacket[]> {
  return db.status_packets.orderBy('timestamp_local').reverse().toArray();
}

export async function savePacket(packet: HouseholdStatusPacket): Promise<void> {
  const stored: StoredStatusPacket = { ...packet, stored_at: new Date().toISOString() };
  await db.status_packets.put(stored);
}

export async function listImportedPackets(): Promise<ImportedPacket[]> {
  return db.imported_packets.orderBy('imported_at').reverse().toArray();
}

export async function importPacket(
  packet: HouseholdStatusPacket,
  rawSource?: string,
): Promise<void> {
  await db.imported_packets.put({
    ...packet,
    imported_at: new Date().toISOString(),
    ...(rawSource !== undefined ? { raw_source: rawSource } : {}),
  });
}

export async function getFollowUp(packetId: string): Promise<CoordinatorFollowUp | undefined> {
  return db.coordinator_follow_up.get(packetId);
}

export async function setFollowUp(
  packetId: string,
  state: FollowUpState,
  notes = '',
): Promise<void> {
  await db.coordinator_follow_up.put({
    packet_id: packetId,
    state,
    notes,
    updated_at: new Date().toISOString(),
  });
}

export async function listFollowUps(): Promise<Map<string, CoordinatorFollowUp>> {
  const all = await db.coordinator_follow_up.toArray();
  const map = new Map<string, CoordinatorFollowUp>();
  for (const f of all) map.set(f.packet_id, f);
  return map;
}
