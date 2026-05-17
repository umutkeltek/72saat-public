import type { IncidentContext, DistrictPriorPack } from '@72saat/contracts';

const BAND_CONCERN_TEMPLATES = {
  tr: {
    physical_damage_band: 'İlçe ortalamasında yapısal hasar eğilimi yüksek olabilir',
    infra_disruption_band: 'İlçe ortalamasında altyapı kesintisi riski artabilir',
    road_closure_band: 'İlçe ortalamasında yol kapanması riski öne çıkabilir',
    shelter_pressure_band: 'İlçe ortalamasında barınak baskısı artabilir',
    social_vulnerability_band: 'İlçe ortalamasında sosyal kırılganlık göstergeleri yüksek',
    tsunami_exposure_band: 'İlçe kıyı kesiminde tsunami baskı seviyesi',
  },
  en: {
    physical_damage_band: 'District-average structural damage trend may be elevated',
    infra_disruption_band: 'District-average utility disruption risk may be elevated',
    road_closure_band: 'District-average road closure risk may be elevated',
    shelter_pressure_band: 'District-average shelter pressure may be elevated',
    social_vulnerability_band: 'District-average social vulnerability indicators are elevated',
    tsunami_exposure_band: 'District coastal zone tsunami exposure level',
  },
} as const;

/**
 * mergeDistrictPrior — adds prior-derived concerns to the context WITHOUT moving observed facts.
 * Never asserts individual-building truth. Only writes to `prior_based_concerns`.
 * If status is 'pending_extraction', no concerns are added (we do not fabricate).
 */
export function mergeDistrictPrior(
  ctx: IncidentContext,
  prior: DistrictPriorPack,
): IncidentContext {
  if (prior.status === 'pending_extraction') return ctx;

  const lang = ctx.language ?? 'tr';
  const tmpl = BAND_CONCERN_TEMPLATES[lang];
  const elevated: string[] = [];

  const highBands = new Set(['high', 'very_high']);
  if (highBands.has(prior.physical_damage_band))
    elevated.push(`${tmpl.physical_damage_band} (${prior.district})`);
  if (highBands.has(prior.infra_disruption_band))
    elevated.push(`${tmpl.infra_disruption_band} (${prior.district})`);
  if (highBands.has(prior.road_closure_band))
    elevated.push(`${tmpl.road_closure_band} (${prior.district})`);
  if (highBands.has(prior.shelter_pressure_band))
    elevated.push(`${tmpl.shelter_pressure_band} (${prior.district})`);
  if (highBands.has(prior.social_vulnerability_band))
    elevated.push(`${tmpl.social_vulnerability_band} (${prior.district})`);

  if (ctx.coastal === true && (prior.tsunami_exposure_band === 'medium' || prior.tsunami_exposure_band === 'high')) {
    elevated.push(`${tmpl.tsunami_exposure_band}: ${prior.tsunami_exposure_band} (${prior.district})`);
  }

  return {
    ...ctx,
    prior_based_concerns: [...ctx.prior_based_concerns, ...elevated],
  };
}
