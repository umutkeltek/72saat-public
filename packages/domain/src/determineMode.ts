import type { IncidentContext, Mode } from '@72saat/contracts';

const SHORELINE_ANOMALY_MARKERS = [
  'deniz çekildi',
  'sular çekildi',
  'shoreline withdrawal',
  'sea receded',
  'unusual wave',
  'tsunami',
];

function observedMentionsShorelineAnomaly(observed: readonly string[]): boolean {
  const joined = observed.join(' ').toLowerCase();
  return SHORELINE_ANOMALY_MARKERS.some((m) => joined.includes(m));
}

/**
 * determineMode — maps the ephemeral incident context to exactly one product mode.
 * Never silently infers a transition; phase + observed hazards are the only inputs.
 *
 * Coastal risk is evaluated BEFORE the generic shock redirect so that a coastal
 * user at first_10_minutes or 10_60_minutes with a shoreline anomaly gets routed
 * to the coast-away flow, not the generic shock flow.
 */
export function determineMode(ctx: IncidentContext): Mode {
  if (ctx.mode === 'out_of_scope' || ctx.mode === 'status_packet') return ctx.mode;
  if (ctx.mode === 'coordinator_triage') return 'coordinator_triage';

  const coastalShorelineActive =
    ctx.coastal === true &&
    (ctx.phase === 'first_10_minutes' || ctx.phase === '10_60_minutes') &&
    observedMentionsShorelineAnomaly(ctx.observed_facts);

  if (coastalShorelineActive) return 'coastal_risk';

  if (ctx.phase === 'during_shaking') return 'shock_action';
  if (ctx.phase === 'first_10_minutes') return 'shock_action';
  if (ctx.phase === 'aftershock_update') return 'aftershock_update';

  return ctx.mode;
}
