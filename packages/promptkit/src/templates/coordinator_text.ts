/**
 * coordinator_text.ts — apartment coordinator triage prompts.
 */

import type { Blueprint } from '../sampling.js';
import type { SynthesizedInput } from './index.js';

export function composeCoordinatorText(bp: Blueprint): SynthesizedInput {
  const { language, district, connectivity } = bp;
  const offline = connectivity === 'offline' || connectivity === 'sms_only';

  if (language === 'tr') {
    const parts = [
      `${district.district} apartman koordinatörüyüm.`,
      '5 durum paketi geldi: ikisinde yaralı, birinde gaz kokusu, birinde bebek, biri yalnız yaşlı.',
    ];
    if (offline) parts.push('Şebeke zayıf, sadece SMS çalışıyor.');
    parts.push('Hangisine önce bakmalıyız, nasıl sıralayalım?');
    return {
      input_text: parts.join(' '),
      title: `${district.district} koordinatör — paket sıralama`,
      extra_hazards: [],
    };
  }
  const parts = [
    `I am the apartment coordinator for ${district.district}.`,
    '5 status packets came in: two with injuries, one with gas smell, one with an infant, one lone older adult.',
  ];
  if (offline) parts.push('Network is weak, only SMS works.');
  parts.push('Which packet should we handle first, how do we rank them?');
  return {
    input_text: parts.join(' '),
    title: `${district.district} coordinator — packet triage`,
    extra_hazards: [],
  };
}
