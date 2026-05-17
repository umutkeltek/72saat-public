/**
 * @72saat/promptkit — scenario blueprint engine.
 *
 * Public surface:
 *   - sampleBlueprints(opts): curated seeded sampler
 *   - generateBlueprints(opts): sampler → EvalCase
 *   - blueprintToEvalCase(bp): single-blueprint conversion
 *
 * Axis enumerations are re-exported from ./axes for downstream consumers.
 */

export {
  generateBlueprints,
  blueprintToEvalCase,
  type GenerateOptions,
} from './generate.js';

export {
  sampleBlueprints,
  mulberry32,
  formatBlueprintId,
  SAMPLER_VERSION,
  type Blueprint,
  type SampleOptions,
  type SampleResult,
} from './sampling.js';

export {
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

export { synthesizeInput, type SynthesizedInput } from './templates/index.js';
