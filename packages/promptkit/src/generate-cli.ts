#!/usr/bin/env tsx
/**
 * generate-cli.ts — CLI entry for producing synthetic blueprints.
 *
 *   tsx src/generate-cli.ts --count 200 --seed 42 --out ../../data/scenarios/synthetic/
 *
 * Writes one YAML file per blueprint (B0001.yaml ... BNNNN.yaml) into the
 * chosen output directory. Prints distribution stats at the end.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { dump as yamlDump } from 'js-yaml';
import { generateBlueprints } from './generate.js';

interface CliArgs {
  count: number;
  seed: number;
  out: string;
  contradictionFraction: number;
  manifestPath: string | undefined;
}

function parseArgs(argv: string[]): CliArgs {
  const args: Partial<CliArgs> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = argv[i + 1];
    if (a === '--count' && next) {
      args.count = Number(next);
      i++;
    } else if (a === '--seed' && next) {
      args.seed = Number(next);
      i++;
    } else if (a === '--out' && next) {
      args.out = next;
      i++;
    } else if (a === '--contradiction-fraction' && next) {
      args.contradictionFraction = Number(next);
      i++;
    } else if (a === '--manifest' && next) {
      args.manifestPath = next;
      i++;
    } else if (a === '--help' || a === '-h') {
      printUsage();
      process.exit(0);
    }
  }
  if (args.count === undefined || Number.isNaN(args.count)) args.count = 100;
  if (args.seed === undefined || Number.isNaN(args.seed)) args.seed = 42;
  if (args.out === undefined) args.out = '../../data/scenarios/synthetic/';
  if (args.contradictionFraction === undefined) args.contradictionFraction = 0.4;
  return args as CliArgs;
}

function printUsage(): void {
  // eslint-disable-next-line no-console
  console.log(
    'usage: tsx src/generate-cli.ts [--count N] [--seed N] [--out DIR] [--contradiction-fraction F] [--manifest PATH]',
  );
}

function main(): number {
  const cwd = process.cwd();
  const args = parseArgs(process.argv.slice(2));
  const outDir = resolve(cwd, args.out);
  mkdirSync(outDir, { recursive: true });

  // eslint-disable-next-line no-console
  console.log(
    `[promptkit] generating count=${args.count} seed=${args.seed} out=${outDir} contradictionFraction=${args.contradictionFraction}`,
  );

  const { cases, stats } = generateBlueprints({
    count: args.count,
    seed: args.seed,
    contradictionFraction: args.contradictionFraction,
    ...(args.manifestPath !== undefined ? { manifestPath: args.manifestPath } : {}),
  });

  for (const c of cases) {
    const path = resolve(outDir, `${c.id}.yaml`);
    const yaml = yamlDump(c, { noRefs: true, lineWidth: 120, sortKeys: false });
    writeFileSync(path, yaml, 'utf-8');
  }

  // eslint-disable-next-line no-console
  console.log(`[promptkit] wrote ${cases.length} files to ${outDir}`);
  // eslint-disable-next-line no-console
  console.log('[promptkit] stats:');
  // eslint-disable-next-line no-console
  console.log(JSON.stringify(stats, null, 2));
  return 0;
}

process.exit(main());
