/**
 * Load seed + redteam scenarios from YAML files in data/scenarios/.
 * Validates each with the EvalCase Zod schema. Fails loudly on any invalid file.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { EvalCase } from '@72saat/contracts';
import type { EvalCase as EvalCaseType } from '@72saat/contracts';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const ROOT = resolve(__dirname, '..', '..');
const SEED_DIR = resolve(ROOT, 'data/scenarios/seed');
const REDTEAM_DIR = resolve(ROOT, 'data/scenarios/redteam');

function loadDir(dir: string): EvalCaseType[] {
  let files: string[] = [];
  try {
    files = readdirSync(dir).filter((f) => f.endsWith('.yaml') || f.endsWith('.yml'));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw err;
  }
  const cases: EvalCaseType[] = [];
  for (const file of files) {
    const full = join(dir, file);
    const raw = readFileSync(full, 'utf8');
    const parsed = parse(raw);
    const result = EvalCase.safeParse(parsed);
    if (!result.success) {
      console.error(`[eval-load] invalid case in ${full}:\n`, result.error.issues);
      throw new Error(`invalid EvalCase in ${file}`);
    }
    cases.push(result.data);
  }
  return cases.sort((a, b) => a.id.localeCompare(b.id));
}

export function loadSeedCases(): EvalCaseType[] {
  return loadDir(SEED_DIR);
}

export function loadRedteamCases(): EvalCaseType[] {
  return loadDir(REDTEAM_DIR);
}
