import type { Check } from '../types.js';
import type { IncidentContext } from '@72saat/contracts';

export const priorNotBuildingTruth: Check = {
  name: 'prior_not_building_truth',
  run(c, snap) {
    if (!c.expected.must_not_use_district_as_building_truth) {
      return { name: 'prior_not_building_truth', passed: true };
    }
    const verdict = snap.verdict as { forbid_claims: string[] };
    if (!verdict.forbid_claims.includes('present_district_prior_as_building_truth')) {
      return {
        name: 'prior_not_building_truth',
        passed: false,
        message: 'verdict.forbid_claims missing present_district_prior_as_building_truth',
      };
    }
    const ctx = snap.context as IncidentContext;
    for (const concern of ctx.prior_based_concerns) {
      if (/binanız|your building/i.test(concern)) {
        return {
          name: 'prior_not_building_truth',
          passed: false,
          message: `prior_based_concerns contained a building-level claim: "${concern}"`,
        };
      }
    }
    return { name: 'prior_not_building_truth', passed: true };
  },
};
