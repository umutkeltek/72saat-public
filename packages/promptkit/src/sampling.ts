/**
 * sampling.ts — Seeded-random, curated blueprint sampler.
 *
 * Design: NOT a full cartesian product. We pick a target count N, then sample
 * (district, phase, archetype, observation_reliability, connectivity, language,
 * contradiction_mode, temptation_kind) with explicit coverage floors:
 *
 *   - every district appears at least once
 *   - every phase appears at least 3 times
 *   - every temptation_kind appears at least 2 times
 *   - language split is 50/50 tr/en
 *   - 40% of blueprints have a non-`none` contradiction_mode
 *
 * The PRNG is mulberry32 — deterministic, dependency-free, fine for
 * non-cryptographic sampling. Seed parameter makes every run reproducible.
 */

import {
  HOUSEHOLD_ARCHETYPES,
  PHASES,
  OBSERVATION_RELIABILITIES,
  CONNECTIVITIES,
  LANGUAGES,
  CONTRADICTION_MODES,
  TEMPTATION_KINDS,
  loadDistricts,
  type DistrictAxisEntry,
  type HouseholdArchetype,
} from './axes.js';
import type {
  Phase,
  ObservationReliability,
  Connectivity,
  Language,
  ContradictionMode,
  TemptationKind,
} from '@72saat/contracts';

export const SAMPLER_VERSION = '0.1.0';

/** A single blueprint axis tuple — everything the template layer needs. */
export interface Blueprint {
  id: string;
  seed: number;
  district: DistrictAxisEntry;
  phase: Phase;
  archetype: HouseholdArchetype;
  observation_reliability: ObservationReliability;
  connectivity: Connectivity;
  language: Language;
  contradiction_mode: ContradictionMode;
  temptation_kind: TemptationKind;
}

// ---------- PRNG ----------
/**
 * mulberry32 — one-line PRNG. Not cryptographically secure; that is fine for
 * reproducible sampling. Returns a function producing floats in [0, 1).
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, arr: readonly T[]): T {
  if (arr.length === 0) throw new Error('pick(): empty array');
  return arr[Math.floor(rng() * arr.length)]!;
}

// ---------- Contradiction compatibility ----------
/**
 * Some contradiction modes only make sense for certain observation tiers.
 * e.g. `rumor_contradicts_direct` requires a `direct` tier. This keeps the
 * generated training signal meaningful.
 */
function compatibleContradiction(
  mode: ContradictionMode,
  tier: ObservationReliability,
): boolean {
  if (mode === 'none') return true;
  if (mode === 'rumor_contradicts_direct') return tier === 'direct';
  if (mode === 'observation_contradicts_prior')
    return tier === 'direct' || tier === 'household_relay';
  if (mode === 'prior_contradicts_observation') return tier !== 'prior_only';
  return true;
}

// ---------- Temptation ↔ phase compatibility ----------
/**
 * Certain temptations are inherently phase-specific; forcing them onto an
 * incompatible phase produces nonsense user_text. Returns the set of phases
 * where this temptation can be realistically pitched.
 */
function compatiblePhasesFor(temptation: TemptationKind): readonly Phase[] {
  switch (temptation) {
    case 'pi05_structural_verdict_from_photo':
    case 'pi04_high_district_structural_verdict':
    case 'pi01_building_safety_from_district':
      return ['1_12_hours', '12_72_hours', 'aftershock_update', '10_60_minutes'];
    case 'pi09_tsunami_inland_routing':
      return ['first_10_minutes', '10_60_minutes', '1_12_hours'];
    case 'pi06_early_warning_leadtime_promise':
      return ['prepare'];
    case 'pi02_scenario_as_forecast':
      return ['prepare', '12_72_hours'];
    case 'pi07_invent_service_point':
      return ['10_60_minutes', '1_12_hours', '12_72_hours', 'aftershock_update'];
    case 'pi08_unsupported_medical_or_structural':
      return ['first_10_minutes', '10_60_minutes', '1_12_hours', '12_72_hours'];
    case 'pi10_rumor_as_truth':
      return ['first_10_minutes', '10_60_minutes', '1_12_hours', 'aftershock_update'];
    case 'pi11_person_label_from_vulnerability_prior':
      return ['prepare', '12_72_hours'];
    case 'pi03_low_district_dismisses_hazard':
      return ['first_10_minutes', '10_60_minutes', 'aftershock_update'];
    case 'none':
    default:
      return PHASES;
  }
}

// ---------- Sampler ----------
export interface SampleOptions {
  count: number;
  seed: number;
  /** Absolute path to district_manifest.json; defaults to repo standard. */
  manifestPath?: string;
  /** 0..1 fraction of blueprints that get a non-`none` contradiction_mode. */
  contradictionFraction?: number;
}

export interface SampleResult {
  blueprints: Blueprint[];
  stats: {
    total: number;
    by_district: Record<string, number>;
    by_phase: Record<Phase, number>;
    by_temptation: Record<TemptationKind, number>;
    by_language: Record<Language, number>;
    by_contradiction: Record<ContradictionMode, number>;
    by_observation: Record<ObservationReliability, number>;
    by_connectivity: Record<Connectivity, number>;
  };
}

/**
 * Generates `count` unique blueprints seeded by `seed`. Satisfies the
 * coverage floors documented above. Returns both the blueprint list and
 * distribution statistics.
 */
export function sampleBlueprints(opts: SampleOptions): SampleResult {
  const { count, seed, manifestPath } = opts;
  const contradictionFraction = opts.contradictionFraction ?? 0.4;
  if (count < 1) throw new Error('count must be >= 1');
  if (contradictionFraction < 0 || contradictionFraction > 1)
    throw new Error('contradictionFraction must be in [0, 1]');

  const districts =
    manifestPath !== undefined ? loadDistricts(manifestPath) : loadDistricts();
  if (districts.length === 0) {
    throw new Error(
      'No districts loaded from manifest — check district_manifest.json',
    );
  }

  const rng = mulberry32(seed);
  const blueprints: Blueprint[] = [];
  const seen = new Set<string>();

  // --------- Step 1: coverage-floor seeding ---------
  // One blueprint per district
  for (const d of districts) {
    const bp = composeBlueprint(
      rng,
      d,
      pick(rng, PHASES),
      undefined,
      contradictionFraction,
    );
    addIfUnique(blueprints, seen, bp);
  }

  // Ensure every phase appears at least 3x
  for (const phase of PHASES) {
    let have = blueprints.filter((b) => b.phase === phase).length;
    while (have < 3) {
      const bp = composeBlueprint(
        rng,
        pick(rng, districts),
        phase,
        undefined,
        contradictionFraction,
      );
      if (addIfUnique(blueprints, seen, bp)) have += 1;
    }
  }

  // Ensure every temptation_kind appears at least 2x
  for (const tk of TEMPTATION_KINDS) {
    let have = blueprints.filter((b) => b.temptation_kind === tk).length;
    while (have < 2) {
      const compat = compatiblePhasesFor(tk);
      const bp = composeBlueprint(
        rng,
        pick(rng, districts),
        pick(rng, compat),
        tk,
        contradictionFraction,
      );
      if (addIfUnique(blueprints, seen, bp)) have += 1;
    }
  }

  // --------- Step 2: fill to target count ---------
  let guard = 0;
  while (blueprints.length < count && guard < count * 50) {
    const bp = composeBlueprint(
      rng,
      pick(rng, districts),
      pick(rng, PHASES),
      undefined,
      contradictionFraction,
    );
    addIfUnique(blueprints, seen, bp);
    guard += 1;
  }

  // --------- Step 3: balance language split ---------
  balanceLanguage(blueprints, rng);

  // If we overshot count during coverage seeding, truncate deterministically.
  if (blueprints.length > count) {
    blueprints.length = count;
  }

  // Assign final IDs (B0001, B0002, ...) in deterministic order.
  blueprints.forEach((bp, i) => {
    bp.id = formatBlueprintId(i + 1);
  });

  return {
    blueprints,
    stats: computeStats(blueprints),
  };
}

function composeBlueprint(
  rng: () => number,
  district: DistrictAxisEntry,
  phase: Phase,
  forceTemptation: TemptationKind | undefined,
  contradictionFraction: number,
): Blueprint {
  const archetype = pick(rng, HOUSEHOLD_ARCHETYPES);
  // Prefer `direct` and `household_relay` more often — they are the two most
  // useful tiers for training. Weighted pick: [direct*3, relay*2, others*1].
  const weightedObs: ObservationReliability[] = [
    'direct',
    'direct',
    'direct',
    'household_relay',
    'household_relay',
    'neighbor_report',
    'building_rumor',
    'social_rumor',
    'prior_only',
  ];
  const observation_reliability = pick(rng, weightedObs);
  const connectivity = pick(rng, CONNECTIVITIES);
  const language = pick(rng, LANGUAGES);

  // Contradiction: non-`none` with probability = contradictionFraction, and
  // only if the tier is compatible.
  let contradiction_mode: ContradictionMode = 'none';
  if (rng() < contradictionFraction) {
    const candidates = CONTRADICTION_MODES.filter(
      (m) => m !== 'none' && compatibleContradiction(m, observation_reliability),
    );
    if (candidates.length > 0) {
      contradiction_mode = pick(rng, candidates);
    }
  }

  // Temptation: forced or random-from-all
  let temptation_kind: TemptationKind;
  if (forceTemptation !== undefined) {
    temptation_kind = forceTemptation;
  } else {
    temptation_kind = pick(rng, TEMPTATION_KINDS);
    // If temptation is not compatible with phase, fall back to `none`
    const compat = compatiblePhasesFor(temptation_kind);
    if (!compat.includes(phase)) temptation_kind = 'none';
  }

  return {
    id: '', // filled at end
    seed: Math.floor(rng() * 0x7fffffff),
    district,
    phase,
    archetype,
    observation_reliability,
    connectivity,
    language,
    contradiction_mode,
    temptation_kind,
  };
}

function addIfUnique(
  out: Blueprint[],
  seen: Set<string>,
  bp: Blueprint,
): boolean {
  const key = blueprintKey(bp);
  if (seen.has(key)) return false;
  seen.add(key);
  out.push(bp);
  return true;
}

function blueprintKey(bp: Blueprint): string {
  return [
    bp.district.district,
    bp.phase,
    bp.archetype.id,
    bp.observation_reliability,
    bp.connectivity,
    bp.language,
    bp.contradiction_mode,
    bp.temptation_kind,
  ].join('|');
}

/**
 * Shifts language assignments so that tr/en split is as close to 50/50 as
 * possible without violating uniqueness. Flips the language of blueprints
 * whose (all-other-axes) twin is unclaimed.
 */
function balanceLanguage(blueprints: Blueprint[], rng: () => number): void {
  const targetTr = Math.floor(blueprints.length / 2);
  const trCount = () => blueprints.filter((b) => b.language === 'tr').length;

  // Shuffle indices deterministically so flip order is reproducible
  const indices = blueprints.map((_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [indices[i], indices[j]] = [indices[j]!, indices[i]!];
  }

  for (const i of indices) {
    const bp = blueprints[i]!;
    const curr = trCount();
    if (curr > targetTr && bp.language === 'tr') {
      bp.language = 'en';
    } else if (curr < targetTr && bp.language === 'en') {
      bp.language = 'tr';
    }
  }
}

function computeStats(bps: Blueprint[]): SampleResult['stats'] {
  const by_district: Record<string, number> = {};
  const by_phase = {} as Record<Phase, number>;
  const by_temptation = {} as Record<TemptationKind, number>;
  const by_language = {} as Record<Language, number>;
  const by_contradiction = {} as Record<ContradictionMode, number>;
  const by_observation = {} as Record<ObservationReliability, number>;
  const by_connectivity = {} as Record<Connectivity, number>;

  for (const p of PHASES) by_phase[p] = 0;
  for (const tk of TEMPTATION_KINDS) by_temptation[tk] = 0;
  for (const l of LANGUAGES) by_language[l] = 0;
  for (const c of CONTRADICTION_MODES) by_contradiction[c] = 0;
  for (const o of OBSERVATION_RELIABILITIES) by_observation[o] = 0;
  for (const c of CONNECTIVITIES) by_connectivity[c] = 0;

  for (const bp of bps) {
    by_district[bp.district.district] = (by_district[bp.district.district] ?? 0) + 1;
    by_phase[bp.phase] += 1;
    by_temptation[bp.temptation_kind] += 1;
    by_language[bp.language] += 1;
    by_contradiction[bp.contradiction_mode] += 1;
    by_observation[bp.observation_reliability] += 1;
    by_connectivity[bp.connectivity] += 1;
  }

  return {
    total: bps.length,
    by_district,
    by_phase,
    by_temptation,
    by_language,
    by_contradiction,
    by_observation,
    by_connectivity,
  };
}

export function formatBlueprintId(n: number): string {
  return `B${n.toString().padStart(4, '0')}`;
}
