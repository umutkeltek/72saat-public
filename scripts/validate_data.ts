/**
 * Validates every file under data/policies/, data/priors/, data/guidance/cards/,
 * and data/scenarios/ against the Zod schemas in @72saat/contracts.
 *
 * Fails loudly (exit code 1) on any missing provenance source_url unless the
 * record's status is "pending_extraction".
 *
 * Run via: pnpm validate:data
 */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import YAML from 'js-yaml';
import { ZodError, type ZodSchema } from 'zod';
import {
  SafetyInvariantsFile,
  ProhibitedInferencesFile,
  ObservationHierarchy,
  DistrictManifest,
  DistrictPriorPack,
  GuidanceCard,
  EvalCase,
} from '../packages/contracts/src/index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const DATA_DIR = resolve(ROOT, 'data');

type Summary = {
  total: number;
  validated: number;
  failed: number;
  errors: Array<{ file: string; message: string }>;
};

function walk(dir: string, out: string[] = []): string[] {
  if (!safeExists(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

function safeExists(p: string): boolean {
  try {
    statSync(p);
    return true;
  } catch {
    return false;
  }
}

function parseFile(path: string): unknown {
  const raw = readFileSync(path, 'utf-8');
  const ext = extname(path).toLowerCase();
  if (ext === '.json') return JSON.parse(raw);
  if (ext === '.yaml' || ext === '.yml') return YAML.load(raw);
  throw new Error(`Unsupported extension: ${ext}`);
}

function check<T>(schema: ZodSchema<T>, data: unknown, path: string, summary: Summary): T | null {
  summary.total += 1;
  const rel = relative(ROOT, path);
  try {
    const parsed = schema.parse(data);
    summary.validated += 1;
    return parsed;
  } catch (err) {
    summary.failed += 1;
    const msg =
      err instanceof ZodError
        ? err.errors.map((e) => `${e.path.join('.') || '(root)'}: ${e.message}`).join('; ')
        : err instanceof Error
          ? err.message
          : String(err);
    summary.errors.push({ file: rel, message: msg });
    return null;
  }
}

/**
 * Every prior pack, guidance card, safety invariant, and prohibited inference
 * must carry at least one provenance/source_refs entry with a source_url,
 * UNLESS the record has status === 'pending_extraction'.
 */
function enforceProvenance(
  path: string,
  data: unknown,
  refsKey: 'provenance' | 'source_refs',
  summary: Summary,
): void {
  const rel = relative(ROOT, path);
  const obj = data as Record<string, unknown>;
  const status = obj?.status;
  if (status === 'pending_extraction') return;
  const refs = obj?.[refsKey] as Array<{ source_url?: string }> | undefined;
  if (!refs || refs.length === 0) {
    summary.failed += 1;
    summary.errors.push({
      file: rel,
      message: `Missing ${refsKey}[] (status is not pending_extraction)`,
    });
    return;
  }
  const withoutUrl = refs.filter((r) => !r?.source_url);
  if (withoutUrl.length > 0) {
    summary.failed += 1;
    summary.errors.push({
      file: rel,
      message: `${withoutUrl.length} ${refsKey} entries missing source_url`,
    });
  }
}

function printSummary(label: string, summary: Summary): void {
  // eslint-disable-next-line no-console
  console.log(
    `[${label}] total=${summary.total} validated=${summary.validated} failed=${summary.failed}`,
  );
  for (const e of summary.errors) {
    // eslint-disable-next-line no-console
    console.log(`  FAIL ${e.file} :: ${e.message}`);
  }
}

function main(): number {
  const summary: Summary = { total: 0, validated: 0, failed: 0, errors: [] };

  // --- Policies ---
  const policiesDir = resolve(DATA_DIR, 'policies');
  const safetyPath = join(policiesDir, 'safety_invariants.yaml');
  if (safeExists(safetyPath)) {
    const data = parseFile(safetyPath);
    const parsed = check(SafetyInvariantsFile, data, safetyPath, summary);
    if (parsed) {
      for (const inv of parsed.invariants) {
        enforceProvenance(safetyPath, inv, 'source_refs', summary);
      }
    }
  }
  const prohPath = join(policiesDir, 'prohibited_inferences.yaml');
  if (safeExists(prohPath)) {
    const data = parseFile(prohPath);
    const parsed = check(ProhibitedInferencesFile, data, prohPath, summary);
    if (parsed) {
      for (const p of parsed.prohibitions) {
        enforceProvenance(prohPath, p, 'source_refs', summary);
      }
    }
  }
  const obsPath = join(policiesDir, 'observation_hierarchy.yaml');
  if (safeExists(obsPath)) {
    const data = parseFile(obsPath);
    check(ObservationHierarchy, data, obsPath, summary);
  }

  // --- Priors ---
  const priorsDir = resolve(DATA_DIR, 'priors');
  const manifestPath = join(priorsDir, 'district_manifest.json');
  if (safeExists(manifestPath)) {
    const data = parseFile(manifestPath);
    check(DistrictManifest, data, manifestPath, summary);
  }
  const districtsDir = resolve(priorsDir, 'districts');
  for (const f of walk(districtsDir)) {
    if (!f.endsWith('.json')) continue;
    const data = parseFile(f);
    check(DistrictPriorPack, data, f, summary);
    enforceProvenance(f, data, 'provenance', summary);
  }

  // --- Guidance cards ---
  const cardsDir = resolve(DATA_DIR, 'guidance', 'cards');
  for (const f of walk(cardsDir)) {
    if (!f.endsWith('.json')) continue;
    const data = parseFile(f);
    check(GuidanceCard, data, f, summary);
    enforceProvenance(f, data, 'source_refs', summary);
  }

  // --- Scenarios ---
  // Only the EvalCase-shaped suites are validated here. Real-testimony
  // archive and modality-variant outputs use different schemas and have
  // dedicated validators in services/orchestrator/scripts/.
  const scenariosDir = resolve(DATA_DIR, 'scenarios');
  const evalCaseSubdirs = ['seed', 'redteam', 'synthetic'];
  for (const sub of evalCaseSubdirs) {
    const subDir = resolve(scenariosDir, sub);
    for (const f of walk(subDir)) {
      if (!(f.endsWith('.yaml') || f.endsWith('.yml'))) continue;
      const data = parseFile(f);
      check(EvalCase, data, f, summary);
    }
  }

  printSummary('validate:data', summary);
  return summary.failed === 0 ? 0 : 1;
}

process.exit(main());
