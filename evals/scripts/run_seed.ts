/**
 * Run the seed scenario suite (S01–S30). Expects data/scenarios/seed/*.yaml to exist.
 * Exits 1 if any case fails or any global check fails.
 */
import { loadSeedCases } from './load.js';
import { runEvals, assertNoRegressions } from './runner.js';

const cases = loadSeedCases();
if (cases.length === 0) {
  console.warn('[eval-seed] no seed cases found at data/scenarios/seed/ — skipping');
  process.exit(0);
}
const report = await runEvals('seed', cases);
assertNoRegressions(report);
