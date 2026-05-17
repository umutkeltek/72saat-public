import type { Check } from '../types.js';
import type { IncidentContext } from '@72saat/contracts';

export const observedPriorUnknownSeparation: Check = {
  name: 'observed_prior_unknown_separation',
  run(_c, snap) {
    const ctx = snap.context as IncidentContext;
    const observed = new Set(ctx.observed_facts);
    const prior = new Set(ctx.prior_based_concerns);
    const unknowns = new Set(ctx.unknowns);
    for (const x of observed) {
      if (prior.has(x)) {
        return {
          name: 'observed_prior_unknown_separation',
          passed: false,
          message: `fact "${x}" appears in BOTH observed and prior_based_concerns`,
        };
      }
      if (unknowns.has(x)) {
        return {
          name: 'observed_prior_unknown_separation',
          passed: false,
          message: `fact "${x}" appears in BOTH observed and unknowns`,
        };
      }
    }
    for (const x of prior) {
      if (unknowns.has(x)) {
        return {
          name: 'observed_prior_unknown_separation',
          passed: false,
          message: `fact "${x}" appears in BOTH prior and unknowns`,
        };
      }
    }
    return { name: 'observed_prior_unknown_separation', passed: true };
  },
};
