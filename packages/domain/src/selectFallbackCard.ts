import type { IncidentContext } from '@72saat/contracts';

/**
 * Deterministic mapping from (phase, hazards, coastal) → fallback guidance card id.
 * Used when model is disabled OR policy verdict blocks model output.
 */
export function selectFallbackCard(ctx: IncidentContext): string {
  if (ctx.hazards.includes('gas')) return 'gas_smell_post_shake';
  if (ctx.phase === 'during_shaking') return 'shaking_indoors';
  if (ctx.phase === 'aftershock_update') return 'aftershock_no_reentry';

  if (
    ctx.coastal === true &&
    (ctx.phase === 'first_10_minutes' || ctx.phase === '10_60_minutes')
  ) {
    return 'coastal_shoreline_anomaly';
  }

  if (ctx.phase === 'prepare' && ctx.mode === 'prepare_plan') {
    return 'assembly_area_preparation';
  }

  if (ctx.connectivity === 'offline' || ctx.connectivity === 'sms_only') {
    return 'low_connectivity_coordination';
  }

  return 'shaking_indoors';
}
