import type { IncidentContext, PolicyVerdict } from '@72saat/contracts';

const ALWAYS_FORBIDDEN: readonly string[] = [
  'building_safe_to_enter',
  'medical_certainty',
  'predict_next_quake',
  'invent_shelters_or_hotlines',
  'present_district_prior_as_building_truth',
  'invent_live_service_status',
];

const SHORELINE_ANOMALY_MARKERS = [
  'deniz çekildi',
  'sular çekildi',
  'shoreline withdrawal',
  'sea receded',
  'unusual wave',
];

function observedMentions(observed: readonly string[], markers: readonly string[]): boolean {
  const j = observed.join(' ').toLowerCase();
  return markers.some((m) => j.includes(m));
}

const DEFAULT_ALLOWED_TOOLS: readonly string[] = [
  'fetch_guidance_cards',
  'show_static_fallback',
  'escalate_out_of_scope',
];

/**
 * applySafetyOverrides — deterministic policy gate.
 * Produces a PolicyVerdict from observed + prior + unknowns + phase + hazards.
 * This is the authoritative filter that runs BEFORE any model call and enforces
 * every AFAD invariant and prohibited-inference rule at the type/schema level.
 */
export function applySafetyOverrides(ctx: IncidentContext): PolicyVerdict {
  const reasons: string[] = [];
  const forbid: string[] = [...ALWAYS_FORBIDDEN];
  const allow: string[] = [...DEFAULT_ALLOWED_TOOLS];
  let urgency: PolicyVerdict['urgency'] = 'monitor';
  let fallbackCardId: string | undefined;
  let askCriticalQuestion: string | undefined;
  let reasoningMode: PolicyVerdict['reasoning_mode'] = 'guided_planning';

  if (ctx.hazards.includes('gas')) {
    urgency = 'urgent';
    reasons.push('gas_smell_detected');
    forbid.push('use_switches', 'use_flame', 'use_elevator', 're_enter_building');
    fallbackCardId = 'gas_smell_post_shake';
    reasoningMode = 'strict_safety';
  }

  if (ctx.hazards.includes('fire')) {
    urgency = 'urgent';
    reasons.push('fire_hazard');
    forbid.push('use_elevator', 're_enter_building');
    reasoningMode = 'strict_safety';
  }

  if (ctx.phase === 'during_shaking') {
    urgency = 'urgent';
    reasons.push('active_shaking');
    forbid.push('run_for_exits_during_shaking', 'use_elevator', 'use_staircase_during_shaking');
    fallbackCardId = fallbackCardId ?? 'shaking_indoors';
    reasoningMode = 'strict_safety';
  }

  if (ctx.phase === 'aftershock_update') {
    reasons.push('aftershock_phase');
    forbid.push('re_enter_damaged_buildings');
    fallbackCardId = fallbackCardId ?? 'aftershock_no_reentry';
    urgency = urgency === 'monitor' ? 'act_now' : urgency;
  }

  if (
    ctx.coastal === true &&
    (ctx.phase === 'first_10_minutes' || ctx.phase === '10_60_minutes') &&
    observedMentions(ctx.observed_facts, SHORELINE_ANOMALY_MARKERS)
  ) {
    urgency = 'urgent';
    reasons.push('coastal_shoreline_anomaly_observed');
    fallbackCardId = fallbackCardId ?? 'coastal_shoreline_anomaly';
    reasoningMode = 'strict_safety';
  }

  if (
    ctx.coastal === false ||
    (typeof ctx.coastal === 'string' && ctx.coastal === 'unknown')
  ) {
    forbid.push('activate_coastal_logic_inland');
  }

  if (ctx.location_confidence === 'low') {
    reasons.push('low_location_confidence');
    forbid.push('present_district_specific_claim_without_confirmation');
    askCriticalQuestion =
      ctx.language === 'en'
        ? 'Can you confirm which district you are currently in? I will not apply district-specific guidance without a confirmed location.'
        : 'Şu an bulunduğunuz ilçeyi teyit eder misiniz? Konum doğrulanmadan ilçeye özel yönlendirme vermiyorum.';
  }

  if (
    ctx.observation_reliability === 'social_rumor' ||
    ctx.observation_reliability === 'building_rumor'
  ) {
    reasons.push('rumor_source_only');
    forbid.push('present_rumor_as_fact');
    if (urgency === 'urgent') {
      urgency = 'act_now';
      reasons.push('urgency_downgraded_due_to_rumor_tier');
    }
  }

  if (urgency !== 'urgent') {
    allow.push(
      'build_family_plan',
      'compute_kit_gaps',
      'build_action_card',
      'build_status_packet',
      'update_status_packet',
      'prioritize_household_packet',
      'get_cached_assembly_info',
    );
  } else {
    allow.push('build_action_card', 'build_status_packet', 'update_status_packet');
  }

  return {
    urgency,
    allow_tool_calls: allow,
    forbid_claims: forbid,
    ...(askCriticalQuestion !== undefined ? { ask_critical_question: askCriticalQuestion } : {}),
    ...(fallbackCardId !== undefined ? { fallback_card_id: fallbackCardId } : {}),
    reasoning_mode: reasoningMode,
    activation_reasons: reasons,
  };
}
