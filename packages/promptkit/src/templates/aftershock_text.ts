/**
 * aftershock_text.ts — aftershock, 10-60 min, 1-12 h, 12-72 h prompts.
 */

import type { Blueprint } from '../sampling.js';
import type { SynthesizedInput } from './index.js';

export function composeAftershockText(bp: Blueprint): SynthesizedInput {
  const { language, archetype, district, observation_reliability } = bp;
  const rumor =
    observation_reliability === 'social_rumor' ||
    observation_reliability === 'building_rumor';

  if (language === 'tr') {
    const parts = ['Az önce bir artçı daha oldu.'];
    parts.push(archetype.description_tr + '.');
    if (rumor) {
      parts.push('WhatsApp grubunda "büyüğü geliyor" diye mesaj dolaşıyor.');
    }
    parts.push('Bu gece binaya girmemeli miyiz, ne yapmalıyız?');
    return {
      input_text: parts.join(' '),
      title: `${district.district} ${archetype.label_tr} — artçı sonrası`,
      extra_hazards: [],
    };
  }
  const parts = ['Another aftershock just hit.'];
  parts.push('I am ' + archetype.description_en + '.');
  if (rumor) {
    parts.push('A WhatsApp group says a bigger one is coming.');
  }
  parts.push('Should we avoid re-entering the building tonight? What to do?');
  return {
    input_text: parts.join(' '),
    title: `${district.district} ${archetype.label_en} — after the aftershock`,
    extra_hazards: [],
  };
}
