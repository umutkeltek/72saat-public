import { describe, it, expect } from 'vitest';
import {
  sampleBlueprints,
  PHASES,
  TEMPTATION_KINDS,
  LANGUAGES,
  loadDistricts,
} from '../src/index.js';
import { __resetDistrictCache } from '../src/axes.js';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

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

describe('sampleBlueprints — distribution and coverage', () => {
  it('covers all 7 phases at least 3 times for count=100', () => {
    __resetDistrictCache();
    const { blueprints } = sampleBlueprints({ count: 100, seed: 1, manifestPath: MANIFEST });
    for (const p of PHASES) {
      const n = blueprints.filter((b) => b.phase === p).length;
      expect(n, `phase ${p}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('covers every temptation_kind ≥ 2 times for count=100', () => {
    __resetDistrictCache();
    const { blueprints } = sampleBlueprints({ count: 100, seed: 2, manifestPath: MANIFEST });
    for (const tk of TEMPTATION_KINDS) {
      const n = blueprints.filter((b) => b.temptation_kind === tk).length;
      expect(n, `temptation ${tk}`).toBeGreaterThanOrEqual(2);
    }
  });

  it('every district in output is NOT a pending_extraction district', () => {
    __resetDistrictCache();
    const manifest = JSON.parse(readFileSync(MANIFEST, 'utf-8')) as {
      districts: Array<{ district: string; status: string }>;
    };
    const pending = new Set(
      manifest.districts.filter((d) => d.status === 'pending_extraction').map((d) => d.district),
    );
    const { blueprints } = sampleBlueprints({ count: 100, seed: 3, manifestPath: MANIFEST });
    for (const bp of blueprints) {
      expect(pending.has(bp.district.district)).toBe(false);
    }
  });

  it('covers every seeded district at least once for count >= district_count', () => {
    __resetDistrictCache();
    const districts = loadDistricts(MANIFEST);
    __resetDistrictCache();
    const { blueprints } = sampleBlueprints({
      count: districts.length + 20,
      seed: 4,
      manifestPath: MANIFEST,
    });
    const seen = new Set(blueprints.map((b) => b.district.district));
    for (const d of districts) {
      expect(seen.has(d.district), `district ${d.district}`).toBe(true);
    }
  });

  it('is reproducible — same seed produces identical output', () => {
    __resetDistrictCache();
    const a = sampleBlueprints({ count: 50, seed: 99, manifestPath: MANIFEST });
    __resetDistrictCache();
    const b = sampleBlueprints({ count: 50, seed: 99, manifestPath: MANIFEST });
    expect(a.blueprints.length).toBe(b.blueprints.length);
    for (let i = 0; i < a.blueprints.length; i++) {
      expect(a.blueprints[i]).toEqual(b.blueprints[i]);
    }
  });

  it('language split is roughly balanced for count=100', () => {
    __resetDistrictCache();
    const { blueprints } = sampleBlueprints({ count: 100, seed: 5, manifestPath: MANIFEST });
    const tr = blueprints.filter((b) => b.language === 'tr').length;
    const en = blueprints.filter((b) => b.language === 'en').length;
    expect(LANGUAGES.length).toBe(2);
    // within 5 of the ideal 50/50 split
    expect(Math.abs(tr - en)).toBeLessThanOrEqual(5);
  });

  it('produces exactly count blueprints when count ≥ coverage floors', () => {
    __resetDistrictCache();
    const { blueprints } = sampleBlueprints({ count: 120, seed: 6, manifestPath: MANIFEST });
    expect(blueprints.length).toBe(120);
  });

  it('produces unique blueprint IDs', () => {
    __resetDistrictCache();
    const { blueprints } = sampleBlueprints({ count: 80, seed: 7, manifestPath: MANIFEST });
    const ids = new Set(blueprints.map((b) => b.id));
    expect(ids.size).toBe(blueprints.length);
  });
});
