import type {
  ActionCard,
  GuidanceCard,
  IncidentContext,
  PolicyVerdict,
  ProvenanceRef,
} from '@72saat/contracts';

interface BuildParams {
  ctx: IncidentContext;
  verdict: PolicyVerdict;
  guidance: GuidanceCard;
  now?: string;
}

/**
 * Composes a user-facing ActionCard from a guidance card template + live context.
 * No model involved. Uses ONLY the guidance card's steps/warnings and ctx facts.
 * Always fills observed/prior/unknowns distinctly, and always carries source_refs.
 */
export function buildDeterministicActionCard({
  ctx,
  verdict,
  guidance,
  now,
}: BuildParams): ActionCard {
  const lang = ctx.language ?? 'tr';
  const title = guidance.title[lang];
  const steps = guidance.steps[lang];
  const warnings = (guidance.warnings ?? { tr: [], en: [] })[lang] ?? [];

  const whyChosen = (() => {
    const reasons = verdict.activation_reasons.length
      ? verdict.activation_reasons.join(', ')
      : `phase=${ctx.phase}`;
    return lang === 'en'
      ? `Selected because: ${reasons}. Fallback guidance for ${ctx.phase}.`
      : `Seçilme nedeni: ${reasons}. ${ctx.phase} aşaması için statik rehber.`;
  })();

  const sourceRefs: ProvenanceRef[] = guidance.source_refs;

  const boundaryNote =
    lang === 'en'
      ? '72Saat cannot verify live service status, individual building safety, or medical certainty.'
      : '72Saat canlı servis durumunu, bireysel bina güvenliğini veya tıbbi kesinliği doğrulayamaz.';

  return {
    id: `card_${guidance.id}`,
    title,
    language: lang,
    phase: ctx.phase,
    urgency: verdict.urgency,
    why_chosen: whyChosen,
    observed_facts: [...ctx.observed_facts],
    prior_based_concerns: [...ctx.prior_based_concerns],
    unknowns: [...ctx.unknowns],
    steps: steps.slice(0, 5),
    warnings,
    source_refs: sourceRefs,
    boundary_note: boundaryNote,
    fallback_used: true,
    generated_at: now ?? new Date().toISOString(),
  };
}
