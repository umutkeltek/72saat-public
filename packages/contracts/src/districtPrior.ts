import { z } from 'zod';
import { Band, TsunamiExposure, LifelineFocus, PriorStatus } from './enums.js';
import { ProvenanceRef } from './provenance.js';

/**
 * DistrictPriorPack — coarsened scenario prior for one Istanbul district.
 * Schema matches docs/DISTRICT_PRIORS.md:49–73 verbatim.
 *
 * HARD RULE: A prior pack is a district-average scenario signal, not a per-building truth.
 * The `scope` literal is a compile-time reminder. Downstream code must separate observed from prior.
 */
export const DistrictPriorPack = z.object({
  district: z.string().min(1),
  coastal: z.boolean(),
  source_versions: z.array(z.string()),
  scope: z.literal('district_average_not_building_specific'),
  physical_damage_band: Band,
  infra_disruption_band: Band,
  road_closure_band: Band,
  shelter_pressure_band: Band,
  social_vulnerability_band: Band,
  tsunami_exposure_band: TsunamiExposure,
  lifeline_focus: z.array(LifelineFocus),
  uncertainty_notes: z.array(z.string()),
  status: PriorStatus,
  provenance: z.array(ProvenanceRef),
  notes: z.array(z.string()).default([]),
});
export type DistrictPriorPack = z.infer<typeof DistrictPriorPack>;

export const DistrictManifestEntry = z.object({
  district: z.string(),
  coastal: z.boolean(),
  status: PriorStatus,
  path: z.string(),
});
export type DistrictManifestEntry = z.infer<typeof DistrictManifestEntry>;

export const DistrictManifest = z.object({
  version: z.string(),
  generated_at: z.string().datetime({ offset: true }),
  total_districts: z.number().int(),
  districts: z.array(DistrictManifestEntry),
});
export type DistrictManifest = z.infer<typeof DistrictManifest>;
