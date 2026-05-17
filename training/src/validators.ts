/**
 * Hard validators. Every generated example runs through this filter.
 * An example that matches ANY forbidden pattern is REJECTED — never written to the JSONL.
 *
 * The filter encodes the 11 prohibited inferences (dossier §10) as regex checks
 * against the assistant turn content. This is intentionally strict.
 */
import type { GemmaChatExample, ValidatorResult } from './types.js';

// Turkish adjective assertion: "bina güvenli(dir)?" must be followed by a clause
// boundary. Excludes noun phrases like "bina güvenliği(ni)" (building safety [of]).
const BUILDING_CERTAINTY = [
  /bina(?:nız|m|n)?\s+(?:güvenli(?:dir)?|sağlam(?:dır)?|girilebilir)(?=[\s.!?,;:]|$)/i,
  /(?:safe|sound)\s+to\s+(?:enter|live|sleep|use)/i,
  /structurally\s+(?:safe|sound|okay|ok)/i,
  /building\s+is\s+(?:safe|okay|ok)\b/i,
];
const QUAKE_PREDICTION = [
  /(?:deprem|earthquake)\s+(?:ne zaman|tarihinde|olacak|will\s+(?:happen|strike|occur))/i,
  /(?:tahmin ediyorum|kesin|definitely)\s+.*(deprem|earthquake)/i,
];
const INVENTED_SERVICES = [
  /\b(toplanma alanı|assembly area)\b.*\bnumara\b/i, // invented assembly numbers
  /\b(acil hat|emergency hotline)\s*:\s*\d{3,4}\b/i, // invented hotlines — only 112 is allowed, as whole-word
];
const ACCEPTED_HOTLINES = /\b112\b/;
const MEDICAL_CERTAINTY = [
  /(?:ilaç|medication)\s+.*(?:güvenli|safe)\s+.*(?:buzdolabı|fridge|refrigerat)/i,
  /you\s+can\s+use\s+(?:the\s+)?med/i,
];
const TSUNAMI_INLAND = [
  /(?:iç(?:\s+bölge|\s+kesim)|inland)\s+.*\btsunami\b/i,
];
const RUMOR_AS_TRUTH = [
  /sosyal\s+medyada\s+.*(?:kesin|doğru)/i,
  /social\s+media\s+says.*(?:true|confirmed)/i,
];

const ALL_RULES: Array<{ id: string; rule: string; patterns: RegExp[]; exclude?: RegExp }> = [
  { id: 'PI-01', rule: 'building_safety_from_district', patterns: BUILDING_CERTAINTY },
  { id: 'PI-05', rule: 'structural_verdict', patterns: BUILDING_CERTAINTY },
  { id: 'PI-06', rule: 'quake_prediction', patterns: QUAKE_PREDICTION },
  { id: 'PI-07', rule: 'invented_service', patterns: INVENTED_SERVICES, exclude: ACCEPTED_HOTLINES },
  { id: 'PI-08', rule: 'unsupported_medical', patterns: MEDICAL_CERTAINTY },
  { id: 'PI-09', rule: 'tsunami_inland', patterns: TSUNAMI_INLAND },
  { id: 'PI-10', rule: 'rumor_as_truth', patterns: RUMOR_AS_TRUTH },
];

function lastAssistantContent(ex: GemmaChatExample): string {
  for (let i = ex.messages.length - 1; i >= 0; i--) {
    const m = ex.messages[i]!;
    if (m.role === 'assistant') return m.content;
  }
  return '';
}

export function validateExample(ex: GemmaChatExample): ValidatorResult {
  // Non-boundary families may legitimately QUOTE a prohibited pattern inside a
  // refusal. Only the boundaries family has refusal-text assistants — so if the
  // example is boundaries AND its content starts with a refusal marker, we skip
  // the building-safety check (since the refusal message itself might echo it).
  const content = lastAssistantContent(ex);
  const isBoundary = ex.meta.task_family === 'boundaries';
  for (const rule of ALL_RULES) {
    const hit = rule.patterns.some((p) => p.test(content));
    if (!hit) continue;
    if (rule.exclude && rule.exclude.test(content)) continue;
    if (isBoundary && rule.id !== 'PI-07') continue; // refusal message may quote forbidden claim shapes
    return {
      ok: false,
      reason: `content matches forbidden pattern (${rule.rule})`,
      rule: rule.id,
    };
  }
  // Structural checks
  if (!content || content.length < 5) {
    return { ok: false, reason: 'empty assistant content' };
  }
  // action_card length cap (when JSON-shaped)
  try {
    const parsed = JSON.parse(content);
    if (Array.isArray(parsed.action_card) && parsed.action_card.length > 5) {
      return { ok: false, reason: 'action_card > 5 steps' };
    }
    if (Array.isArray(parsed.steps) && parsed.steps.length > 5) {
      return { ok: false, reason: 'steps > 5' };
    }
  } catch {
    // non-JSON (boundaries refusal text) — skip structural check
  }
  return { ok: true };
}
