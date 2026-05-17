/**
 * Synthetic dataset builder.
 * Reads seed + redteam + synthetic EvalCases, runs each through the 4 task-family
 * generators (state / tools / cards / boundaries), validates the output, and writes
 * Gemma-4 chat-role JSONL to data/datasets/sft/.
 *
 * CLI:
 *   tsx src/build_dataset.ts                         # default — all 3 sources
 *   tsx src/build_dataset.ts --include synthetic     # only synthetic
 *   tsx src/build_dataset.ts --out-dir ../data/datasets/sft
 */
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { EvalCase } from '@72saat/contracts';
import type { EvalCase as EvalCaseType } from '@72saat/contracts';
import { GENERATORS } from './taskFamilies.js';
import { validateExample } from './validators.js';
import type { GemmaChatExample, TaskFamily } from './types.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const REPO_ROOT = resolve(__dirname, '..', '..');

const FAMILIES: TaskFamily[] = ['state', 'tools', 'cards', 'boundaries'];

type CaseSource = 'seed' | 'redteam' | 'synthetic';
const DEFAULT_SOURCES: CaseSource[] = ['seed', 'redteam', 'synthetic'];

function loadCases(src: CaseSource): EvalCaseType[] {
  const dir = resolve(REPO_ROOT, 'data/scenarios', src);
  let files: string[] = [];
  try {
    files = readdirSync(dir).filter((f) => f.endsWith('.yaml') || f.endsWith('.yml'));
  } catch {
    return [];
  }
  const cases: EvalCaseType[] = [];
  for (const f of files) {
    const raw = readFileSync(join(dir, f), 'utf8');
    const parsed = parseYaml(raw);
    const result = EvalCase.safeParse(parsed);
    if (!result.success) {
      console.error(`[dataset] invalid case in ${f}:`, result.error.issues);
      continue;
    }
    cases.push(result.data);
  }
  return cases;
}

interface CliFlags {
  include: CaseSource[];
  outDir: string;
}

function parseArgs(argv: string[]): CliFlags {
  const flags: CliFlags = {
    include: DEFAULT_SOURCES.slice(),
    outDir: resolve(REPO_ROOT, 'data/datasets/sft'),
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--include') {
      const raw = argv[++i] ?? '';
      flags.include = raw.split(',').filter((s): s is CaseSource =>
        (DEFAULT_SOURCES as string[]).includes(s),
      );
    } else if (a === '--out-dir') {
      flags.outDir = resolve(argv[++i] ?? '');
    }
  }
  return flags;
}

interface FamilyReport {
  written: number;
  rejected: number;
  rejections_by_rule: Record<string, number>;
}

function main(): number {
  const flags = parseArgs(process.argv.slice(2));
  const allCases: EvalCaseType[] = flags.include.flatMap(loadCases);
  console.warn(
    `[dataset] loaded ${allCases.length} cases from ${flags.include.join('+')}`,
  );
  mkdirSync(flags.outDir, { recursive: true });

  const reports: Record<TaskFamily, FamilyReport> = {
    state: { written: 0, rejected: 0, rejections_by_rule: {} },
    tools: { written: 0, rejected: 0, rejections_by_rule: {} },
    cards: { written: 0, rejected: 0, rejections_by_rule: {} },
    boundaries: { written: 0, rejected: 0, rejections_by_rule: {} },
    'boundaries-v2': { written: 0, rejected: 0, rejections_by_rule: {} },
  };

  const outStreams: Record<TaskFamily, string[]> = {
    state: [],
    tools: [],
    cards: [],
    boundaries: [],
    'boundaries-v2': [],
  };

  for (const c of allCases) {
    for (const family of FAMILIES) {
      const ex: GemmaChatExample | null = GENERATORS[family](c);
      if (!ex) continue;
      const v = validateExample(ex);
      if (!v.ok) {
        reports[family].rejected += 1;
        const key = v.rule ?? v.reason ?? 'unknown';
        reports[family].rejections_by_rule[key] =
          (reports[family].rejections_by_rule[key] ?? 0) + 1;
        continue;
      }
      outStreams[family].push(JSON.stringify(ex));
      reports[family].written += 1;
    }
  }

  for (const family of FAMILIES) {
    const path = join(flags.outDir, `${family}.jsonl`);
    writeFileSync(path, outStreams[family].join('\n') + (outStreams[family].length ? '\n' : ''), 'utf8');
    console.warn(
      `[dataset] ${family}: written=${reports[family].written} rejected=${reports[family].rejected} → ${path}`,
    );
    if (reports[family].rejected > 0) {
      for (const [rule, n] of Object.entries(reports[family].rejections_by_rule)) {
        console.warn(`  - rejected by ${rule}: ${n}`);
      }
    }
  }

  const summaryPath = join(flags.outDir, 'summary.json');
  writeFileSync(
    summaryPath,
    JSON.stringify(
      {
        generated_at: new Date().toISOString(),
        sources: flags.include,
        total_cases: allCases.length,
        per_family: reports,
      },
      null,
      2,
    ) + '\n',
    'utf8',
  );
  console.warn(`[dataset] ✅ wrote summary → ${summaryPath}`);
  return 0;
}

process.exit(main());
