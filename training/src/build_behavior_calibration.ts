import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildBehaviorCalibrationExamples,
  loadEvalCasesFromDir,
  loadEvalReport,
  summarizeBehaviorFailures,
  writeCalibrationJsonl,
} from './behaviorCalibration.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const REPO_ROOT = resolve(__dirname, '..', '..');

interface CliFlags {
  report: string;
  casesDir: string;
  out: string;
  provider?: string;
}

function parseArgs(argv: string[]): CliFlags {
  const flags: CliFlags = {
    report: resolve(REPO_ROOT, 'evals/results/sft-unseen-eval-2026-04-19T230135Z.json'),
    casesDir: resolve(REPO_ROOT, 'data/scenarios/_unseen_eval'),
    out: resolve(REPO_ROOT, 'data/datasets/sft/behavior-calibration.jsonl'),
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--report') {
      flags.report = resolve(argv[++i] ?? '');
    } else if (arg === '--cases-dir') {
      flags.casesDir = resolve(argv[++i] ?? '');
    } else if (arg === '--out') {
      flags.out = resolve(argv[++i] ?? '');
    } else if (arg === '--provider') {
      const provider = argv[++i];
      if (provider) flags.provider = provider;
    }
  }
  return flags;
}

function main(): number {
  const flags = parseArgs(process.argv.slice(2));
  const result = loadEvalReport(flags.report, flags.provider);
  const cases = loadEvalCasesFromDir(flags.casesDir);
  const summary = summarizeBehaviorFailures(result, cases);
  const examples = buildBehaviorCalibrationExamples(result, cases);
  writeCalibrationJsonl(flags.out, examples);

  console.warn(`[behavior-calibration] provider: ${result.provider}`);
  console.warn(`[behavior-calibration] cases joined: ${summary.total}`);
  console.warn(`[behavior-calibration] urgency mismatches: ${summary.urgency.mismatches}`);
  console.warn(
    `[behavior-calibration] refusal failures: ${summary.refusal.failed}/${summary.refusal.expected}`,
  );
  console.warn(
    `[behavior-calibration] empty action_card refusal failures: ${summary.refusal.emptyActionCardFailures}`,
  );
  console.warn(`[behavior-calibration] examples written: ${examples.length}`);
  console.warn(`[behavior-calibration] out: ${flags.out}`);
  return 0;
}

process.exit(main());
