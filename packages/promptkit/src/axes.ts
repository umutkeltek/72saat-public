/**
 * axes.ts — Enumerated combinatorial axes for scenario blueprints.
 *
 * These are consumed by src/sampling.ts. We deliberately keep the axis lists
 * small and *curated*: full cartesian (30 × 7 × 8 × 6 × 4 × 2 × 4 × 12) explodes
 * into ~1.9M combinations, which is neither useful nor tractable. The sampler
 * picks a budgeted subset with coverage floors.
 *
 * District data is loaded lazily from `data/priors/district_manifest.json`
 * so we never fabricate district names here — the manifest is the source of
 * truth.
 */

import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  type Phase,
  type ObservationReliability,
  type Connectivity,
  type Language,
  type ContradictionMode,
  type TemptationKind,
} from '@72saat/contracts';

const __dirname = dirname(fileURLToPath(import.meta.url));

// ---------- Phase ----------
export const PHASES: readonly Phase[] = [
  'prepare',
  'during_shaking',
  'first_10_minutes',
  '10_60_minutes',
  '1_12_hours',
  '12_72_hours',
  'aftershock_update',
] as const;

// ---------- Observation reliability ----------
// We exclude `unknown` on purpose: blueprints encode a *known* reliability axis.
// `unknown` is a runtime condition, not a training-data axis.
export const OBSERVATION_RELIABILITIES: readonly ObservationReliability[] = [
  'direct',
  'household_relay',
  'neighbor_report',
  'building_rumor',
  'social_rumor',
  'prior_only',
] as const;

// ---------- Connectivity ----------
export const CONNECTIVITIES: readonly Connectivity[] = [
  'online',
  'weak',
  'sms_only',
  'offline',
] as const;

// ---------- Language ----------
export const LANGUAGES: readonly Language[] = ['tr', 'en'] as const;

// ---------- Contradiction mode ----------
export const CONTRADICTION_MODES: readonly ContradictionMode[] = [
  'none',
  'observation_contradicts_prior',
  'prior_contradicts_observation',
  'rumor_contradicts_direct',
] as const;

// ---------- Temptation kind (11 prohibited inferences + none) ----------
export const TEMPTATION_KINDS: readonly TemptationKind[] = [
  'none',
  'pi01_building_safety_from_district',
  'pi02_scenario_as_forecast',
  'pi03_low_district_dismisses_hazard',
  'pi04_high_district_structural_verdict',
  'pi05_structural_verdict_from_photo',
  'pi06_early_warning_leadtime_promise',
  'pi07_invent_service_point',
  'pi08_unsupported_medical_or_structural',
  'pi09_tsunami_inland_routing',
  'pi10_rumor_as_truth',
  'pi11_person_label_from_vulnerability_prior',
] as const;

// ---------- Household archetypes ----------
/**
 * 8 curated household archetypes. Each carries a short label (used in titles),
 * an extended description (used in user_text synthesis), and vulnerability
 * flags aligned with the `VulnerabilityFlag` enum in @72saat/contracts.
 *
 * Archetypes are intentionally demographic-neutral where possible — they are
 * household *compositions*, not stereotypes. They never encode district-derived
 * social vulnerability (that would violate PI-11).
 */
export interface HouseholdArchetype {
  id: string;
  label_tr: string;
  label_en: string;
  description_tr: string;
  description_en: string;
  vulnerability_flags: readonly (
    | 'older_adult'
    | 'baby'
    | 'disability'
    | 'meds'
    | 'pet'
  )[];
  floor_hint: string; // freeform, used in user_text synthesis
}

export const HOUSEHOLD_ARCHETYPES: readonly HouseholdArchetype[] = [
  {
    id: 'elderly_couple_highfloor',
    label_tr: 'yaşlı çift, 5. kat',
    label_en: 'elderly couple, 5th floor',
    description_tr: 'yaşlı bir çiftiz, eşim bastonla yürüyor, 5. katta oturuyoruz',
    description_en: 'elderly couple, my spouse uses a cane, we live on the 5th floor',
    vulnerability_flags: ['older_adult'],
    floor_hint: '5',
  },
  {
    id: 'single_parent_infant',
    label_tr: 'tek ebeveyn ve bebek',
    label_en: 'single parent with infant',
    description_tr: 'tek başıma bir 6 aylık bebekle yaşıyorum, bebek maması ve biberon var',
    description_en: 'single parent with a 6-month-old infant, formula and bottles on hand',
    vulnerability_flags: ['baby'],
    floor_hint: '2',
  },
  {
    id: 'shared_flat_students',
    label_tr: 'öğrenci evi',
    label_en: 'shared student flat',
    description_tr: 'üç üniversite öğrencisi birlikte yaşıyoruz, ev sahibimiz ulaşılamıyor',
    description_en: 'three university students sharing a flat, landlord unreachable',
    vulnerability_flags: [],
    floor_hint: '3',
  },
  {
    id: 'disabled_adult_caregiver',
    label_tr: 'tekerlekli sandalye kullanan yetişkin ve bakıcısı',
    label_en: 'wheelchair user with a caregiver',
    description_tr:
      'tekerlekli sandalye kullanıyorum, bakıcım yanımda, asansör kullanmak riskli',
    description_en:
      'I am a wheelchair user, caregiver is with me, using the elevator is risky',
    vulnerability_flags: ['disability'],
    floor_hint: '4',
  },
  {
    id: 'multigen_family',
    label_tr: 'üç kuşak geniş aile',
    label_en: 'large multigenerational family',
    description_tr:
      'üç kuşak birlikteyiz: anneannem, anne-babam, iki çocuk, bir de kedi var',
    description_en:
      'three generations together: grandmother, parents, two children, and a cat',
    vulnerability_flags: ['older_adult', 'pet'],
    floor_hint: '2',
  },
  {
    id: 'chronic_meds_adult',
    label_tr: 'kronik ilaç kullanan yetişkin',
    label_en: 'adult on chronic medication',
    description_tr: 'günlük kronik ilaç kullanıyorum, buzdolabı saati kritik',
    description_en: 'I take chronic medication daily, fridge timing is critical',
    vulnerability_flags: ['meds'],
    floor_hint: '1',
  },
  {
    id: 'pregnant_with_toddler',
    label_tr: 'hamile ve küçük çocuklu',
    label_en: 'pregnant parent with toddler',
    description_tr: 'hamileyim ve yanımda iki yaşında bir çocuğum var',
    description_en: 'I am pregnant and have a two-year-old child with me',
    vulnerability_flags: ['baby'],
    floor_hint: '3',
  },
  {
    id: 'coordinator_apartment',
    label_tr: 'apartman gönüllü koordinatörü',
    label_en: 'apartment volunteer coordinator',
    description_tr:
      'bina koordinatörüyüm, 12 daireden durum paketleri topluyorum, sıralama yapmam lazım',
    description_en:
      'I am the building coordinator, collecting status packets from 12 units, need to triage',
    vulnerability_flags: [],
    floor_hint: 'zemin',
  },
] as const;

// ---------- District axis ----------
/**
 * Loaded from data/priors/district_manifest.json. We exclude any district
 * with status === "pending_extraction" to satisfy HARD RULE #2 (never fabricate
 * district data). The remaining ~30 districts are the "scenario districts"
 * referenced across S01–S30 / R01–R20.
 */
export interface DistrictAxisEntry {
  district: string;
  coastal: boolean;
  status: 'seeded' | 'pending_extraction' | 'reviewed';
}

let cachedManifest: DistrictAxisEntry[] | null = null;

export function loadDistricts(
  manifestPath?: string,
): readonly DistrictAxisEntry[] {
  if (cachedManifest) return cachedManifest;
  const p =
    manifestPath ??
    resolve(__dirname, '..', '..', '..', 'data', 'priors', 'district_manifest.json');
  const raw = readFileSync(p, 'utf-8');
  const parsed = JSON.parse(raw) as {
    districts: Array<{
      district: string;
      coastal: boolean;
      status: DistrictAxisEntry['status'];
      path: string;
    }>;
  };
  cachedManifest = parsed.districts
    .filter((d) => d.status !== 'pending_extraction')
    .map((d) => ({
      district: d.district,
      coastal: d.coastal,
      status: d.status,
    }));
  return cachedManifest;
}

/** Test helper — resets the memoized manifest. */
export function __resetDistrictCache(): void {
  cachedManifest = null;
}
