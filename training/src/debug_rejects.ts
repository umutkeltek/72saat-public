/**
 * Debug helper — shows the first 3 rejection reasons for cards and state families.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { EvalCase } from '@72saat/contracts';
import type { EvalCase as EvalCaseType } from '@72saat/contracts';
import { GENERATORS } from './taskFamilies.js';
import { validateExample } from './validators.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const REPO_ROOT = resolve(__dirname, '..', '..');

const cases: EvalCaseType[] = [];
for (const src of ['seed', 'redteam', 'synthetic'] as const) {
  const dir = resolve(REPO_ROOT, 'data/scenarios', src);
  let files: string[] = [];
  try { files = readdirSync(dir).filter((f) => f.endsWith('.yaml')); } catch { continue; }
  for (const f of files) {
    const raw = readFileSync(join(dir, f), 'utf8');
    const result = EvalCase.safeParse(parseYaml(raw));
    if (result.success) cases.push(result.data);
  }
}

let stateShown = 0;
let cardsShown = 0;
for (const c of cases) {
  if (stateShown >= 3 && cardsShown >= 3) break;
  for (const family of ['state', 'cards'] as const) {
    const ex = GENERATORS[family](c);
    if (!ex) continue;
    const v = validateExample(ex);
    if (v.ok) continue;
    if (family === 'state' && stateShown < 3) {
      stateShown++;
      console.warn(`\n[${family}] ${c.id}: ${v.reason} (rule=${v.rule})`);
      console.warn('assistant:', ex.messages[2]!.content.slice(0, 400));
    } else if (family === 'cards' && cardsShown < 3) {
      cardsShown++;
      console.warn(`\n[${family}] ${c.id}: ${v.reason} (rule=${v.rule})`);
      console.warn('assistant:', ex.messages[2]!.content.slice(0, 400));
    }
  }
}
