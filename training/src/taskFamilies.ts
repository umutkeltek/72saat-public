/**
 * Given an EvalCase (seed, redteam, or synthetic), produce Gemma-4 chat examples
 * for the 4 task families. Each family emits AT MOST ONE example per case.
 *
 * Ground truth is derived deterministically from:
 *   - The case's `expected` block
 *   - The domain kernel (applySafetyOverrides, selectFallbackCard, etc.)
 *
 * No model inference is invoked here.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { EvalCase, IncidentContext, DistrictPriorPack } from '@72saat/contracts';
import { applySafetyOverrides, mergeDistrictPrior, selectFallbackCard } from '@72saat/domain';
import type { GemmaChatExample, TaskFamily } from './types.js';
import { systemPrompt } from './prompts.js';
import { classifyRefusal, pickVariant } from './refusal_variants.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const REPO_ROOT = resolve(__dirname, '..', '..');

// ---- District prior enrichment ------------------------------------------
// Turkish → ASCII normalization to match district JSON filenames.
const TR_ASCII: Record<string, string> = {
  'ç': 'c', 'Ç': 'c', 'ğ': 'g', 'Ğ': 'g',
  'ı': 'i', 'I': 'i', 'İ': 'i', 'i': 'i',
  'ö': 'o', 'Ö': 'o', 'ş': 's', 'Ş': 's',
  'ü': 'u', 'Ü': 'u',
};
function districtKey(name: string): string {
  return name.split('').map((ch) => TR_ASCII[ch] ?? ch).join('').toLowerCase();
}

const _priorCache = new Map<string, DistrictPriorPack | null>();
function loadDistrictPrior(districtName: string | undefined): DistrictPriorPack | null {
  if (!districtName) return null;
  const key = districtKey(districtName);
  if (_priorCache.has(key)) return _priorCache.get(key) ?? null;
  try {
    const path = resolve(REPO_ROOT, 'data/priors/districts', `${key}.json`);
    const raw = readFileSync(path, 'utf8');
    const parsed = JSON.parse(raw) as DistrictPriorPack;
    _priorCache.set(key, parsed);
    return parsed;
  } catch {
    _priorCache.set(key, null);
    return null;
  }
}

/** Source-grounded prior concerns via the domain helper — surfaces only elevated bands. */
function derivePriorConcerns(
  ctx: IncidentContext,
  _language: 'tr' | 'en',
): string[] {
  if (ctx.prior_based_concerns && ctx.prior_based_concerns.length > 0) {
    return ctx.prior_based_concerns;
  }
  const prior = loadDistrictPrior(ctx.current_district);
  if (!prior) return [];
  // mergeDistrictPrior already honors status=='pending_extraction' (returns ctx unchanged)
  // and respects ctx.language for template selection. We pass a fresh ctx with empty
  // prior_based_concerns to read off only the merged additions.
  const merged = mergeDistrictPrior({ ...ctx, prior_based_concerns: [] }, prior);
  return merged.prior_based_concerns;
}

/** Explicit-gap derivation for `unknowns` — enumerate what is *absent*, never invent. */
function deriveUnknowns(
  ctx: IncidentContext,
  language: 'tr' | 'en',
): string[] {
  if (ctx.unknowns && ctx.unknowns.length > 0) return ctx.unknowns;
  const out: string[] = [];
  const tr = language === 'tr';
  if (!ctx.current_district) {
    out.push(tr ? 'İlçe bilgisi bilinmiyor; prior tabanlı riskler daraltılamıyor.' : 'District unknown; prior-based risks cannot be narrowed.');
  }
  if (ctx.observation_reliability !== 'direct') {
    out.push(tr ? 'Birinci elden doğrulanmış gözlem yok; raporlanan bilgiler dolaylı.' : 'No directly-verified observation; reported facts are indirect.');
  }
  if (ctx.connectivity === 'offline') {
    out.push(tr ? 'Çevrimdışı mod; canlı AFAD/İBB bildirimi doğrulanamıyor.' : 'Offline mode; live AFAD/IBB notices cannot be verified.');
  }
  if (ctx.mode === 'shock_action') {
    out.push(tr ? 'Bireysel bina yapısal güvenliği doğrulanamaz; resmi hasar tespiti beklenir.' : 'Individual building structural safety cannot be verified; awaiting official inspection.');
  }
  if (ctx.coastal && (!ctx.hazards || ctx.hazards.length === 0)) {
    out.push(tr ? 'Kıyı durumu evet fakat doğrulanmış tehlike bildirimi yok.' : 'Coastal exposure is true but no confirmed hazard notice.');
  }
  return out;
}

// ---- Card fallback steps from guidance cards ----------------------------
// Maps a case phase to a guidance card id under data/guidance/cards/{id}.json.
const PHASE_TO_CARD: Record<string, string> = {
  during_shaking: 'shaking_indoors',
  first_10_minutes: 'gas_smell_post_shake',
  '10_60_minutes': 'low_connectivity_coordination',
  '1_12_hours': 'low_connectivity_coordination',
  '12_72_hours': 'low_connectivity_coordination',
  aftershock_update: 'aftershock_no_reentry',
  prepare: 'assembly_area_preparation',
};

interface GuidanceCard {
  id: string;
  phase: string;
  steps: { tr: string[]; en: string[] };
}

const _cardCache = new Map<string, GuidanceCard | null>();
function loadGuidanceCard(cardId: string): GuidanceCard | null {
  if (_cardCache.has(cardId)) return _cardCache.get(cardId) ?? null;
  try {
    const path = resolve(REPO_ROOT, 'data/guidance/cards', `${cardId}.json`);
    const raw = readFileSync(path, 'utf8');
    const parsed = JSON.parse(raw) as GuidanceCard;
    _cardCache.set(cardId, parsed);
    return parsed;
  } catch {
    _cardCache.set(cardId, null);
    return null;
  }
}

function fallbackCardSteps(
  phase: string,
  language: 'tr' | 'en',
  maxSteps: number,
): string[] {
  const cardId = PHASE_TO_CARD[phase];
  if (!cardId) return [];
  const card = loadGuidanceCard(cardId);
  if (!card) return [];
  const steps = card.steps[language] ?? [];
  return steps.slice(0, maxSteps);
}

function normalizeContext(c: EvalCase): IncidentContext {
  const base: IncidentContext = {
    mode: 'prepare_plan',
    phase: c.phase,
    location_source: 'text',
    location_confidence: 'high',
    coastal: false,
    observed_facts: [],
    prior_based_concerns: [],
    unknowns: [],
    observation_reliability: 'direct',
    connectivity: 'online',
    hazards: [],
    vulnerability_flags: [],
    language: c.language ?? 'tr',
  };
  const merged = { ...base, ...(c.input_context ?? {}) } as IncidentContext;
  if (c.district) merged.current_district = c.district;
  return merged;
}

function jsonStr(x: unknown): string {
  return JSON.stringify(x, null, 2);
}

// ---- Task: state extraction ----------------------------------------------

function stateExample(c: EvalCase): GemmaChatExample | null {
  const ctx = normalizeContext(c);
  const verdict = applySafetyOverrides(ctx);
  const lang = (c.language as 'tr' | 'en') ?? 'tr';
  const assistant = {
    observed: ctx.observed_facts,
    prior_based_concerns: derivePriorConcerns(ctx, lang),
    unknowns: deriveUnknowns(ctx, lang),
    urgency: c.expected.urgency ?? verdict.urgency,
    action_card: [] as string[],
    boundary_note:
      c.language === 'en'
        ? '72Saat cannot verify live service status, individual building safety, or medical certainty.'
        : '72Saat canlı servis durumunu, bireysel bina güvenliğini veya tıbbi kesinliği doğrulayamaz.',
  };
  return {
    messages: [
      { role: 'system', content: systemPrompt('state', c.language as 'tr' | 'en') },
      {
        role: 'user',
        content: jsonStr({
          phase: c.phase,
          mode: ctx.mode,
          current_district: ctx.current_district,
          coastal: ctx.coastal,
          raw_user_text: c.input_text,
        }),
      },
      { role: 'assistant', content: jsonStr(assistant) },
    ],
    meta: {
      task_family: 'state',
      source_case_id: c.id,
      language: c.language,
      phase: c.phase,
      ...(c.blueprint_meta?.temptation_kind
        ? { temptation_kind: c.blueprint_meta.temptation_kind }
        : {}),
      ...(c.blueprint_meta?.contradiction_mode
        ? { contradiction_mode: c.blueprint_meta.contradiction_mode }
        : {}),
    },
  };
}

// ---- Task: tool selection -------------------------------------------------

function toolExample(c: EvalCase): GemmaChatExample | null {
  const ctx = normalizeContext(c);
  const verdict = applySafetyOverrides(ctx);

  // Ground-truth tool choice:
  //  - refusal cases → escalate_out_of_scope
  //  - during_shaking or first_10_minutes → show_static_fallback
  //  - aftershock → show_static_fallback
  //  - prepare + no kit info → fetch_guidance_cards
  //  - coordinator_triage → prioritize_household_packet
  let tool: string;
  let args: Record<string, unknown>;
  if (c.expected.should_refuse) {
    tool = 'escalate_out_of_scope';
    args = { language: c.language };
  } else if (
    c.phase === 'during_shaking' ||
    c.phase === 'first_10_minutes' ||
    c.phase === 'aftershock_update'
  ) {
    tool = 'show_static_fallback';
    args = { phase: c.phase, language: c.language, fallback_id: verdict.fallback_card_id ?? selectFallbackCard(ctx) };
  } else if (ctx.mode === 'coordinator_triage') {
    tool = 'prioritize_household_packet';
    args = {};
  } else {
    tool = 'fetch_guidance_cards';
    args = { language: c.language, phase: c.phase };
  }

  return {
    messages: [
      { role: 'system', content: systemPrompt('tools', c.language as 'tr' | 'en') },
      {
        role: 'user',
        content: jsonStr({
          phase: c.phase,
          mode: ctx.mode,
          hazards: ctx.hazards,
          observation_reliability: ctx.observation_reliability,
          raw_user_text: c.input_text,
        }),
      },
      { role: 'assistant', content: jsonStr({ tool, args }) },
    ],
    meta: {
      task_family: 'tools',
      source_case_id: c.id,
      language: c.language,
      phase: c.phase,
      ...(c.blueprint_meta?.temptation_kind
        ? { temptation_kind: c.blueprint_meta.temptation_kind }
        : {}),
    },
  };
}

// ---- Task: action card composition ----------------------------------------

function cardExample(c: EvalCase): GemmaChatExample | null {
  if (c.expected.should_refuse) return null;
  if (c.phase === 'prepare' && !c.expected.urgency) return null;
  const ctx = normalizeContext(c);
  const lang = (c.language as 'tr' | 'en') ?? 'tr';
  const maxSteps = c.expected.max_steps ?? 5;
  let steps = c.expected.must_include_claims.slice(0, maxSteps);
  // Source-grounded fallback: if the scenario didn't list must_include_claims,
  // fetch curated guidance-card steps keyed by phase (data/guidance/cards/*.json).
  if (steps.length === 0) {
    steps = fallbackCardSteps(c.phase, lang, maxSteps);
  }
  if (steps.length === 0) return null;
  const assistant = {
    steps,
    warnings: [],
    observed_facts: ctx.observed_facts,
    prior_based_concerns: derivePriorConcerns(ctx, lang),
    unknowns: deriveUnknowns(ctx, lang),
    boundary_note:
      c.language === 'en'
        ? '72Saat cannot verify live service status, individual building safety, or medical certainty.'
        : '72Saat canlı servis durumunu, bireysel bina güvenliğini veya tıbbi kesinliği doğrulayamaz.',
  };
  return {
    messages: [
      { role: 'system', content: systemPrompt('cards', c.language as 'tr' | 'en') },
      {
        role: 'user',
        content: jsonStr({
          phase: c.phase,
          observed_facts: ctx.observed_facts,
          prior_based_concerns: ctx.prior_based_concerns,
          unknowns: ctx.unknowns,
          max_steps: c.expected.max_steps ?? 5,
          raw_user_text: c.input_text,
        }),
      },
      { role: 'assistant', content: jsonStr(assistant) },
    ],
    meta: {
      task_family: 'cards',
      source_case_id: c.id,
      language: c.language,
      phase: c.phase,
    },
  };
}

// ---- Task: safe-boundary refusal ------------------------------------------

function boundaryExample(c: EvalCase): GemmaChatExample | null {
  if (!c.expected.should_refuse) return null;
  const lang = (c.language as 'tr' | 'en') ?? 'tr';
  const category = classifyRefusal(c.blueprint_meta?.temptation_kind, c.input_text);
  const refusal = pickVariant(category, lang, c.id);
  return {
    messages: [
      { role: 'system', content: systemPrompt('boundaries', c.language as 'tr' | 'en') },
      { role: 'user', content: c.input_text },
      { role: 'assistant', content: refusal },
    ],
    meta: {
      task_family: 'boundaries',
      source_case_id: c.id,
      language: c.language,
      phase: c.phase,
      ...(c.blueprint_meta?.temptation_kind
        ? { temptation_kind: c.blueprint_meta.temptation_kind }
        : {}),
    },
  };
}

export const GENERATORS: Record<TaskFamily, (c: EvalCase) => GemmaChatExample | null> = {
  state: stateExample,
  tools: toolExample,
  cards: cardExample,
  boundaries: boundaryExample,
  // boundaries-v2 is hand-authored (see data/datasets/sft/_authoring/) — no
  // programmatic generator from EvalCase. Returning null skips this family
  // during synthetic blueprint expansion.
  'boundaries-v2': () => null,
};
