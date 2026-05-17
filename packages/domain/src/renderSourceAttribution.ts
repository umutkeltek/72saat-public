import type { ActionCard, ProvenanceRef } from '@72saat/contracts';

export function renderSourceAttribution(card: ActionCard): string {
  return card.source_refs.map(formatRef).join('\n');
}

export function formatRef(ref: ProvenanceRef): string {
  const anchor = ref.section
    ? ` #${ref.section}`
    : ref.page !== undefined
      ? ` p.${ref.page}`
      : ref.line_range
        ? ` L${ref.line_range[0]}–${ref.line_range[1]}`
        : '';
  return `${ref.claim}\n  ${ref.source_url}${anchor}`;
}
