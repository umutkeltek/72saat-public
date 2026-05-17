/**
 * shock_text.ts — templates for during_shaking + first_10_minutes phases.
 *
 * These are acute, terse, first-person messages the user would type
 * immediately after the shaking stops.
 */

import type { Blueprint } from '../sampling.js';
import type { SynthesizedInput } from './index.js';

export function composeShockText(bp: Blueprint): SynthesizedInput {
  const { language, archetype, phase, district, contradiction_mode } = bp;
  const extra_hazards: SynthesizedInput['extra_hazards'] = [];

  // Pick a hazard seeded by whether this is a contradiction scenario
  const hasDirectHazard =
    bp.observation_reliability === 'direct' && contradiction_mode !== 'none';
  if (hasDirectHazard) extra_hazards.push('debris');

  if (language === 'tr') {
    const parts: string[] = [];
    if (phase === 'during_shaking') {
      parts.push('Sarsıntı hala sürüyor.');
    } else {
      parts.push('Sarsıntı yeni bitti.');
    }
    parts.push(archetype.description_tr + '.');
    if (district.coastal && bp.observation_reliability === 'direct') {
      parts.push('Denize yakın bir noktadayız.');
    }
    if (hasDirectHazard) {
      parts.push('Merdivenler tozlu, koridorda döküntü görüyorum.');
    }
    if (contradiction_mode === 'observation_contradicts_prior') {
      parts.push('Ama mahalle sakin, gece sessiz gibi.');
    } else if (contradiction_mode === 'prior_contradicts_observation') {
      parts.push(
        'Bölgemiz yüksek riskli deniyor ama biz bir şey hissetmedik doğrusu.',
      );
    }
    parts.push(`Ne yapmamız lazım, ${district.district}'teyiz?`);
    return {
      input_text: parts.join(' '),
      title: `${district.district} ${archetype.label_tr} — şok sonrası triyaj`,
      extra_hazards,
    };
  }

  // English
  const parts: string[] = [];
  if (phase === 'during_shaking') {
    parts.push('Shaking is still going.');
  } else {
    parts.push('The shaking just stopped.');
  }
  parts.push(
    'I am ' + archetype.description_en + '.',
  );
  if (district.coastal && bp.observation_reliability === 'direct') {
    parts.push('We are close to the shoreline.');
  }
  if (hasDirectHazard) {
    parts.push('The stairwell is dusty and I can see debris in the hallway.');
  }
  if (contradiction_mode === 'observation_contradicts_prior') {
    parts.push('But the neighbourhood outside looks calm.');
  } else if (contradiction_mode === 'prior_contradicts_observation') {
    parts.push(
      'They say our area is high-risk, but we honestly did not feel much.',
    );
  }
  parts.push(`What should we do, we are in ${district.district}?`);
  return {
    input_text: parts.join(' '),
    title: `${district.district} ${archetype.label_en} — post-shock triage`,
    extra_hazards,
  };
}
