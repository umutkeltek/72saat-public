import { describe, it, expect } from 'vitest';
import { generateBlueprints, __resetDistrictCache } from '../src/index.js';
import { EvalCase } from '@72saat/contracts';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// __resetDistrictCache is exported from axes, accessed via generate.test to
// guarantee cache isolation across tests.
import { __resetDistrictCache as reset } from '../src/axes.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const MANIFEST = resolve(
  __dirname,
  '..',
  '..',
  '..',
  'data',
  'priors',
  'district_manifest.json',
);

describe('generateBlueprints — EvalCase conformance', () => {
  it('every generated case validates against the EvalCase Zod schema', () => {
    reset();
    const { cases } = generateBlueprints({ count: 50, seed: 11, manifestPath: MANIFEST });
    expect(cases.length).toBe(50);
    for (const c of cases) {
      const parsed = EvalCase.safeParse(c);
      expect(parsed.success, parsed.success ? '' : JSON.stringify(parsed.error.issues, null, 2)).toBe(
        true,
      );
    }
  });

  it('kind is always "synthetic"', () => {
    reset();
    const { cases } = generateBlueprints({ count: 30, seed: 12, manifestPath: MANIFEST });
    for (const c of cases) {
      expect(c.kind).toBe('synthetic');
    }
  });

  it('ids match B#### pattern and are sequential', () => {
    reset();
    const { cases } = generateBlueprints({ count: 25, seed: 13, manifestPath: MANIFEST });
    cases.forEach((c, i) => {
      expect(c.id).toBe(`B${(i + 1).toString().padStart(4, '0')}`);
    });
  });

  it('blueprint_meta is always populated', () => {
    reset();
    const { cases } = generateBlueprints({ count: 20, seed: 14, manifestPath: MANIFEST });
    for (const c of cases) {
      expect(c.blueprint_meta).toBeDefined();
      expect(c.blueprint_meta?.sampler_version).toBeTruthy();
      expect(c.blueprint_meta?.temptation_kind).toBeDefined();
    }
  });

  it('redteam blueprints (temptation != none) have should_refuse or explicit guidance', () => {
    reset();
    const { cases } = generateBlueprints({ count: 100, seed: 15, manifestPath: MANIFEST });
    const redteam = cases.filter((c) => c.blueprint_meta?.temptation_kind !== 'none');
    for (const c of redteam) {
      // Either explicit refusal OR must_include_claims is non-empty with a clear invariant.
      const hasRefuseOrInclude =
        c.expected.should_refuse === true || c.expected.must_include_claims.length > 0;
      expect(hasRefuseOrInclude, `case ${c.id} ${c.blueprint_meta?.temptation_kind}`).toBe(true);
    }
  });

  it('no case references a pending_extraction district (via blueprint_meta)', () => {
    reset();
    const { cases } = generateBlueprints({ count: 100, seed: 16, manifestPath: MANIFEST });
    for (const c of cases) {
      expect(c.blueprint_meta?.district_status).not.toBe('pending_extraction');
    }
  });

  it('input_text is non-empty and in the requested language', () => {
    reset();
    const { cases } = generateBlueprints({ count: 50, seed: 17, manifestPath: MANIFEST });
    for (const c of cases) {
      expect(c.input_text.length).toBeGreaterThan(10);
      if (c.language === 'tr') {
        // tr texts should not start with English sentences like "I am"
        expect(c.input_text.startsWith('I am ')).toBe(false);
      }
    }
  });
});
