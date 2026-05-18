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
import { basename, join, relative, resolve, extname } from 'node:path';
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

type RealTestimony = {
  id?: unknown;
  kind?: unknown;
  quote?: { direct_quote?: unknown; realtime_vs_retrospective?: unknown };
  source?: { url?: unknown; consent_basis?: unknown };
  simulated_app_input?: { what_they_would_type?: unknown };
};

type SftRow = {
  messages?: Array<{ role?: string; content?: string }>;
  meta?: Record<string, unknown>;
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

function fail(summary: Summary, path: string, message: string): void {
  summary.failed += 1;
  summary.errors.push({ file: relative(ROOT, path), message });
}

function expectEqual(summary: Summary, label: string, actual: number, expected: number): void {
  if (actual !== expected) {
    summary.failed += 1;
    summary.errors.push({
      file: label,
      message: `Expected ${expected}, found ${actual}`,
    });
  }
}

function validateRealTestimony(
  path: string,
  data: unknown,
  expectedId: string,
  seenIds: Set<string>,
  summary: Summary,
): void {
  summary.total += 1;
  const t = data as RealTestimony | null;
  if (!t || typeof t !== 'object') {
    fail(summary, path, 'Not a mapping/object');
    return;
  }

  let ok = true;
  if (t.id !== expectedId) {
    ok = false;
    fail(summary, path, `id must match filename stem (${expectedId})`);
  }
  if (typeof t.id === 'string') {
    if (seenIds.has(t.id)) {
      ok = false;
      fail(summary, path, `Duplicate testimony id: ${t.id}`);
    }
    seenIds.add(t.id);
  }
  if (t.kind !== 'real_testimony') {
    ok = false;
    fail(summary, path, 'kind must be real_testimony');
  }
  if (typeof t.source?.url !== 'string' || !/^https?:\/\//.test(t.source.url)) {
    ok = false;
    fail(summary, path, 'source.url must be an http(s) URL');
  }
  if (
    typeof t.source?.consent_basis !== 'string' ||
    ![
      'published_journalism',
      'named_public_interview',
      'documentary_released',
      'academic_publication_with_ethics_review',
    ].includes(t.source.consent_basis)
  ) {
    ok = false;
    fail(summary, path, 'source.consent_basis is missing or unsupported');
  }
  if (typeof t.quote?.direct_quote !== 'boolean') {
    ok = false;
    fail(summary, path, 'quote.direct_quote must be boolean');
  }
  if (typeof t.quote?.realtime_vs_retrospective !== 'string') {
    ok = false;
    fail(summary, path, 'quote.realtime_vs_retrospective is required');
  }
  if (t.simulated_app_input && typeof t.simulated_app_input.what_they_would_type !== 'string') {
    ok = false;
    fail(summary, path, 'simulated_app_input.what_they_would_type must be a string when present');
  }

  if (ok) summary.validated += 1;
}

function validateSftJsonl(path: string, expectedRows: number, summary: Summary): SftRow[] {
  const rows: SftRow[] = [];
  if (!safeExists(path)) {
    fail(summary, path, 'Missing JSONL file');
    return rows;
  }

  const lines = readFileSync(path, 'utf-8').split(/\r?\n/).filter((line) => line.trim());
  expectEqual(summary, path, lines.length, expectedRows);

  lines.forEach((line, index) => {
    summary.total += 1;
    let row: SftRow;
    try {
      row = JSON.parse(line) as SftRow;
    } catch (err) {
      fail(summary, path, `line ${index + 1}: invalid JSON (${err instanceof Error ? err.message : err})`);
      return;
    }
    rows.push(row);
    const messages = row.messages || [];
    const ok =
      Array.isArray(messages) &&
      messages.length >= 2 &&
      messages.every((m) => typeof m.role === 'string' && typeof m.content === 'string') &&
      row.meta &&
      typeof row.meta.task_family === 'string' &&
      typeof row.meta.source_case_id === 'string';
    if (!ok) {
      fail(summary, path, `line ${index + 1}: missing messages/meta task fields`);
      return;
    }
    summary.validated += 1;
  });

  return rows;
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

  // --- Real testimony archive ---
  //
  // This is intentionally separate from EvalCase validation: the testimony
  // archive is a richer public research artifact, not an app-input fixture.
  // The checks below make the public DB auditable with one command.
  const realTestimonyDir = resolve(scenariosDir, 'real_testimony');
  const handCurated = walk(realTestimonyDir).filter((f) =>
    /^T\d{3}\.yaml$/.test(basename(f)),
  );
  const crawledDir = resolve(realTestimonyDir, '_crawled');
  const crawled = walk(crawledDir).filter((f) => f.endsWith('.yaml'));
  expectEqual(summary, 'data/scenarios/real_testimony/T*.yaml', handCurated.length, 50);
  expectEqual(summary, 'data/scenarios/real_testimony/_crawled/*.yaml', crawled.length, 141);

  const manifestPathRt = join(realTestimonyDir, 'MANIFEST.yaml');
  if (safeExists(manifestPathRt)) {
    const manifest = parseFile(manifestPathRt) as Record<string, unknown>;
    if (manifest.total_testimonies !== handCurated.length + crawled.length) {
      fail(
        summary,
        manifestPathRt,
        `total_testimonies must equal public archive count (${handCurated.length + crawled.length})`,
      );
    }
    if (manifest.hand_curated_testimonies !== handCurated.length) {
      fail(summary, manifestPathRt, `hand_curated_testimonies must equal ${handCurated.length}`);
    }
    if (manifest.crawled_testimonies !== crawled.length) {
      fail(summary, manifestPathRt, `crawled_testimonies must equal ${crawled.length}`);
    }
  }

  const testimonyIds = new Set<string>();
  const testimonySourceUrls = new Set<string>();
  for (const f of [...handCurated, ...crawled]) {
    const data = parseFile(f);
    const sourceUrl = (data as RealTestimony)?.source?.url;
    if (typeof sourceUrl === 'string') testimonySourceUrls.add(sourceUrl);
    validateRealTestimony(f, data, basename(f, '.yaml'), testimonyIds, summary);
  }

  // --- SFT corpus inventory ---
  const sftDir = resolve(DATA_DIR, 'datasets', 'sft');
  validateSftJsonl(join(sftDir, 'state.jsonl'), 350, summary);
  validateSftJsonl(join(sftDir, 'tools.jsonl'), 350, summary);
  validateSftJsonl(join(sftDir, 'boundaries-v2-reference.jsonl'), 26, summary);
  const testimonySftRows = validateSftJsonl(
    join(sftDir, '_d50v8_staging', 'state_testimony_d50v8_new.jsonl'),
    216,
    summary,
  );
  const uniqueTestimonyUrls = new Set<string>();
  testimonySftRows.forEach((row, index) => {
    const sourceUrl = row.meta?.source_url;
    if (typeof sourceUrl !== 'string' || !testimonySourceUrls.has(sourceUrl)) {
      fail(
        summary,
        join(sftDir, '_d50v8_staging', 'state_testimony_d50v8_new.jsonl'),
        `line ${index + 1}: source_url must match a public testimony source URL`,
      );
      return;
    }
    uniqueTestimonyUrls.add(sourceUrl);
  });
  expectEqual(
    summary,
    'data/datasets/sft/_d50v8_staging/state_testimony_d50v8_new.jsonl unique source_url',
    uniqueTestimonyUrls.size,
    72,
  );

  printSummary('validate:data', summary);
  return summary.failed === 0 ? 0 : 1;
}

process.exit(main());
