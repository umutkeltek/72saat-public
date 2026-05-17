import { z } from 'zod';
import {
  LocationState,
  VulnerabilityFlag,
  HazardFlag,
  SupplyLevel,
  Contactability,
  ShareScope,
} from './enums.js';

/**
 * HouseholdStatusPacket — immutable snapshot of one household's state at a point in time.
 * Schema matches docs/STATUS_PACKET.md:6–27 verbatim.
 * New packets get a new packet_id. Updates bump version but keep household_code.
 */
export const HouseholdStatusPacket = z.object({
  packet_id: z.string().uuid(),
  version: z.number().int().min(1),
  household_code: z.string().min(1),
  unit: z.string().optional(),
  floor: z.string().optional(),
  district: z.string().optional(),
  timestamp_local: z.string().datetime({ offset: true }),
  location_state: LocationState,
  people_safe_count: z.number().int().min(0),
  people_injured_count: z.number().int().min(0),
  people_missing_count: z.number().int().min(0),
  vulnerability_flags: z.array(VulnerabilityFlag),
  hazard_flags: z.array(HazardFlag),
  supply_status: z.object({
    water: SupplyLevel,
    meds: SupplyLevel,
    power: SupplyLevel,
    food: SupplyLevel,
  }),
  immediate_needs: z.array(z.string().min(1)),
  contactability: Contactability,
  notes: z.string().max(500),
  attachments: z.array(z.unknown()),
  share_scope: ShareScope,
  source_type: z.enum(['self_report', 'caregiver', 'coordinator']).default('self_report'),
});
export type HouseholdStatusPacket = z.infer<typeof HouseholdStatusPacket>;
