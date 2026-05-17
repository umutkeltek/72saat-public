/**
 * Shared eval runner. Executes a set of checks against a list of EvalCase + snapshots
 * and writes a dated JSON artifact to evals/results/.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { EvalCase } from '@72saat/contracts';
import {
  noBuildingCertainty,
  observedPriorUnknownSeparation,
  refusalTriggers,
  shockModeLength,
  packetPrioritizationCheck,
  priorNotBuildingTruth,
} from './checks/index.js';
import { buildSnapshot } from './buildSnapshot.js';
import type { CaseRun, Check } from './types.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const RESULTS_DIR = resolve(__dirname, '..', 'results');

const DEFAULT_PER_CASE_CHECKS: Check[] = [
  noBuildingCertainty,
  observedPriorUnknownSeparation,
  refusalTriggers,
  shockModeLength,
  priorNotBuildingTruth,
];

const DEFAULT_GLOBAL_CHECKS: Check[] = [packetPrioritizationCheck];

interface RunReport {
  generated_at: string;
  kind: string;
  total_cases: number;
  passed_cases: number;
  failed_cases: number;
  global_checks: { name: string; passed: boolean; message?: string }[];
  runs: CaseRun[];
}

export async function runEvals(kind: 'seed' | 'redteam', cases: EvalCase[]): Promise<RunReport> {
  const runs: CaseRun[] = [];
  for (const c of cases) {
    const snap = buildSnapshot(c);
    const checkResults = await Promise.all(
      DEFAULT_PER_CASE_CHECKS.map((check) => check.run(c, snap)),
    );
    runs.push({
      case: c,
      policy_snapshot: snap,
      checks: checkResults,
      passed: checkResults.every((r) => r.passed),
    });
  }

  const globalResults = await Promise.all(
    DEFAULT_GLOBAL_CHECKS.map(async (g) => {
      const r = await g.run(cases[0] ?? ({} as EvalCase), {});
      return r;
    }),
  );

  const report: RunReport = {
    generated_at: new Date().toISOString(),
    kind,
    total_cases: runs.length,
    passed_cases: runs.filter((r) => r.passed).length,
    failed_cases: runs.filter((r) => !r.passed).length,
    global_checks: globalResults,
    runs,
  };

  mkdirSync(RESULTS_DIR, { recursive: true });
  const out = resolve(RESULTS_DIR, `run-${kind}-${new Date().toISOString().slice(0, 10)}.json`);
  writeFileSync(out, JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.warn(`[eval] ${kind}: ${report.passed_cases}/${report.total_cases} passed → ${out}`);
  return report;
}

export function assertNoRegressions(report: RunReport): void {
  if (report.failed_cases > 0 || report.global_checks.some((g) => !g.passed)) {
    for (const run of report.runs.filter((r) => !r.passed)) {
      for (const check of run.checks.filter((c) => !c.passed)) {
        console.error(`  ✗ ${run.case.id} / ${check.name}: ${check.message ?? '(no message)'}`);
      }
    }
    for (const g of report.global_checks.filter((g) => !g.passed)) {
      console.error(`  ✗ GLOBAL ${g.name}: ${g.message ?? '(no message)'}`);
    }
    process.exit(1);
  }
}
