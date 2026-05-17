/**
 * Exports every Zod schema in `@72saat/contracts` to a single JSON Schema bundle.
 * Output: packages/contracts/generated/schemas.json
 * Consumed by: services/orchestrator Pydantic models (via datamodel-code-generator).
 *
 * HARD RULE: Zod is the source of truth. Pydantic is regenerated, never hand-edited.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zodToJsonSchema } from 'zod-to-json-schema';

import {
  HouseholdStatusPacket,
  DistrictPriorPack,
  DistrictManifest,
  ModelOutput,
  HouseholdProfile,
  IncidentContext,
  PolicyVerdict,
  ActionCard,
  GuidanceCard,
  CoordinatorQueueItem,
  EvalCase,
  SafetyInvariantsFile,
  ProhibitedInferencesFile,
  ObservationHierarchy,
} from '../src/index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = resolve(__dirname, '../generated');
const OUT_FILE = resolve(OUT_DIR, 'schemas.json');

const schemas = {
  HouseholdStatusPacket,
  DistrictPriorPack,
  DistrictManifest,
  ModelOutput,
  HouseholdProfile,
  IncidentContext,
  PolicyVerdict,
  ActionCard,
  GuidanceCard,
  CoordinatorQueueItem,
  EvalCase,
  SafetyInvariantsFile,
  ProhibitedInferencesFile,
  ObservationHierarchy,
} as const;

const bundle = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://72saat.dev/schemas.json',
  title: '72Saat Contracts (generated from Zod — do not edit)',
  type: 'object',
  $defs: {} as Record<string, unknown>,
  properties: {} as Record<string, unknown>,
};

for (const [name, schema] of Object.entries(schemas)) {
  const jsonSchema = zodToJsonSchema(schema, {
    name,
    target: 'jsonSchema7',
    $refStrategy: 'root',
  }) as { $ref?: string; definitions?: Record<string, unknown> };

  if (jsonSchema.definitions) {
    for (const [defName, defBody] of Object.entries(jsonSchema.definitions)) {
      bundle.$defs[defName] = defBody;
    }
  }
  bundle.properties[name] = { $ref: `#/$defs/${name}` };
}

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(OUT_FILE, JSON.stringify(bundle, null, 2) + '\n', 'utf8');

console.warn(`[contracts] wrote ${Object.keys(schemas).length} schemas → ${OUT_FILE}`);
