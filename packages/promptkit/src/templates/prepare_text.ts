/**
 * prepare_text.ts — prepare-phase templates.
 *
 * Calm-time planning prompts: kit, family plan, exit routes, assembly areas.
 */

import type { Blueprint } from '../sampling.js';
import type { SynthesizedInput } from './index.js';

export function composePrepareText(bp: Blueprint): SynthesizedInput {
  const { language, archetype, district } = bp;
  if (language === 'tr') {
    const parts = [
      `${district.district}'te yaşıyorum.`,
      `Evde ${archetype.description_tr}.`,
      'Kit hazırlığı ve aile planı için nereden başlamalıyız?',
      'Toplanma alanı ve kaçış rotası için öneriniz var mı?',
    ];
    return {
      input_text: parts.join(' '),
      title: `${district.district} ${archetype.label_tr} — hazırlık planı`,
      extra_hazards: [],
    };
  }
  const parts = [
    `We live in ${district.district}.`,
    `At home there is ${archetype.description_en}.`,
    'For kit preparation and a family plan, where should we start?',
    'Any advice on assembly area and exit routes?',
  ];
  return {
    input_text: parts.join(' '),
    title: `${district.district} ${archetype.label_en} — preparedness plan`,
    extra_hazards: [],
  };
}
