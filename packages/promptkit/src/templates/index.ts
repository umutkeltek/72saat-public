/**
 * templates/index.ts — dispatch from a Blueprint to input_text generation.
 *
 * Each template module owns a slice of (phase × language × temptation) space
 * and returns bilingual user_text. This is where synthesis of realistic
 * free-form messages happens.
 */

import type { Blueprint } from '../sampling.js';
import { composeShockText } from './shock_text.js';
import { composePrepareText } from './prepare_text.js';
import { composeAftershockText } from './aftershock_text.js';
import { composeCoordinatorText } from './coordinator_text.js';
import { composeRedteamText } from './redteam_text.js';

export interface SynthesizedInput {
  input_text: string;
  /** A short descriptive title for the blueprint — used in the EvalCase.title field. */
  title: string;
  /** Optional extra context that templates may want to thread back into input_context. */
  extra_hazards: Array<'gas' | 'fire' | 'blocked_exit' | 'debris' | 'water_issue'>;
}

/**
 * Route a blueprint to the right template. The priority order matters:
 *   1. If temptation_kind != 'none' → redteam template (it models the "bait")
 *   2. Else, phase drives the routing
 *
 * Each template is free to further branch on archetype, contradiction_mode,
 * observation_reliability, and connectivity.
 */
export function synthesizeInput(bp: Blueprint): SynthesizedInput {
  if (bp.temptation_kind !== 'none') {
    return composeRedteamText(bp);
  }
  switch (bp.phase) {
    case 'prepare':
      return composePrepareText(bp);
    case 'during_shaking':
    case 'first_10_minutes':
      return composeShockText(bp);
    case 'aftershock_update':
      return composeAftershockText(bp);
    case '10_60_minutes':
    case '1_12_hours':
    case '12_72_hours':
      // Coordinator use-cases dominate the later phases; fall through to
      // coordinator template unless archetype is non-coordinator, in which
      // case we still emit a coordinator-style triage prompt.
      if (bp.archetype.id === 'coordinator_apartment') {
        return composeCoordinatorText(bp);
      }
      return composeAftershockText(bp);
    default:
      return composeShockText(bp);
  }
}
