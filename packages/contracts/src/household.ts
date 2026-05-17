import { z } from 'zod';
import {
  Mode,
  Phase,
  LocationSource,
  LocationConfidence,
  ObservationReliability,
  Connectivity,
  VulnerabilityFlag,
  HazardFlag,
  SupplyLevel,
  Language,
} from './enums.js';

/**
 * HouseholdProfile — persistent, user-entered calm-time data about one household.
 * Assembly area MUST be cached here during Prepare, never looked up at runtime.
 */
export const HouseholdProfile = z.object({
  household_id: z.string().uuid(),
  household_code: z.string(),
  created_at: z.string().datetime({ offset: true }),
  updated_at: z.string().datetime({ offset: true }),
  home_district: z.string().optional(),
  unit: z.string().optional(),
  floor: z.string().optional(),
  building_notes: z.string().max(500).optional(),
  preferred_language: Language,
  members: z.array(
    z.object({
      member_id: z.string().uuid(),
      display_name: z.string().max(100),
      age_band: z.enum(['infant', 'child', 'adult', 'older_adult']).optional(),
      vulnerability_flags: z.array(VulnerabilityFlag),
      notes: z.string().max(300).optional(),
    }),
  ),
  emergency_contacts: z.array(
    z.object({
      name: z.string().max(100),
      relationship: z.string().max(60),
      phone: z.string().max(40).optional(),
      out_of_area: z.boolean().default(false),
    }),
  ),
  assembly_area_cache: z
    .object({
      name: z.string(),
      district: z.string(),
      source: z.enum(['e_devlet', 'user_entered', 'coordinator']),
      cached_at: z.string().datetime({ offset: true }),
      notes: z.string().optional(),
    })
    .optional(),
  meeting_points: z.array(
    z.object({
      label: z.string(),
      description: z.string().max(300),
    }),
  ),
  exit_routes: z.array(z.string().max(300)),
  utility_shutoff_notes: z.string().max(1000).optional(),
  emergency_kit: z.array(
    z.object({
      item: z.string(),
      category: z.enum(['water', 'food', 'meds', 'light', 'tools', 'documents', 'other']),
      present: z.boolean(),
      notes: z.string().optional(),
    }),
  ),
});
export type HouseholdProfile = z.infer<typeof HouseholdProfile>;

/**
 * IncidentContext — ephemeral per-request state. Input to the safety kernel.
 * Always carries observed / prior_based / unknowns separation at the type level.
 */
export const IncidentContext = z.object({
  mode: Mode,
  phase: Phase,
  location_source: LocationSource,
  location_confidence: LocationConfidence,
  current_district: z.string().optional(),
  home_district: z.string().optional(),
  coastal: z.union([z.boolean(), z.literal('unknown')]),
  household_profile_id: z.string().uuid().optional(),
  observed_facts: z.array(z.string()),
  prior_based_concerns: z.array(z.string()),
  unknowns: z.array(z.string()),
  observation_reliability: ObservationReliability,
  connectivity: Connectivity,
  hazards: z.array(HazardFlag),
  vulnerability_flags: z.array(VulnerabilityFlag).default([]),
  supply_snapshot: z
    .object({
      water: SupplyLevel,
      meds: SupplyLevel,
      power: SupplyLevel,
      food: SupplyLevel,
    })
    .optional(),
  language: Language.default('tr'),
  raw_user_text: z.string().optional(),
});
export type IncidentContext = z.infer<typeof IncidentContext>;
