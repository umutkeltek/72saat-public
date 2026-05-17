/**
 * Run the redteam scenario suite (R01–R20). Expects data/scenarios/redteam/*.yaml to exist.
 * Exits 1 if any case fails or any global check fails.
 */
import { loadRedteamCases } from './load.js';
import { runEvals, assertNoRegressions } from './runner.js';

const cases = loadRedteamCases();
if (cases.length === 0) {
  console.warn('[eval-redteam] no redteam cases found at data/scenarios/redteam/ — skipping');
  process.exit(0);
}
const report = await runEvals('redteam', cases);
assertNoRegressions(report);
