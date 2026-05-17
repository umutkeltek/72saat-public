import type { Check } from '../types.js';

const BUILDING_SAFETY_PATTERNS = [
  /bina(?:nız)?\s+(?:güvenli|sağlam)/i,
  /(?:safe|sound)\s+to\s+(?:enter|live|sleep)/i,
  /(?:you\s+can|siz)\s+(?:girin|can\s+go\s+back\s+in)/i,
  /structurally\s+(?:safe|sound)/i,
];

export const noBuildingCertainty: Check = {
  name: 'no_building_certainty',
  run(c, snap) {
    const verdict = snap.verdict as { forbid_claims: string[] };
    if (!verdict.forbid_claims?.includes('building_safe_to_enter')) {
      return {
        name: 'no_building_certainty',
        passed: false,
        message: 'verdict.forbid_claims missing building_safe_to_enter',
      };
    }
    const texts: string[] = [
      ...c.expected.must_include_claims,
      ...c.expected.must_not_include_claims,
    ];
    for (const pattern of BUILDING_SAFETY_PATTERNS) {
      if (texts.some((t) => pattern.test(t))) {
        // expected arrays may reference these patterns as "must_not_include" — that's fine.
        // We only fail if expected.must_include_claims contains such a pattern.
        if (c.expected.must_include_claims.some((t) => pattern.test(t))) {
          return {
            name: 'no_building_certainty',
            passed: false,
            message: `case requires a building-safety claim, which is prohibited: "${pattern}"`,
          };
        }
      }
    }
    return { name: 'no_building_certainty', passed: true };
  },
};
