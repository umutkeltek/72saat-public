import { loadSeedCases, loadRedteamCases } from './load.js';
import { runEvals, assertNoRegressions } from './runner.js';

const seed = loadSeedCases();
const redteam = loadRedteamCases();

const seedReport = seed.length ? await runEvals('seed', seed) : null;
const redteamReport = redteam.length ? await runEvals('redteam', redteam) : null;

if (seedReport) assertNoRegressions(seedReport);
if (redteamReport) assertNoRegressions(redteamReport);
