import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { EvalCase } from '@72saat/contracts';
import type { EvalCase as EvalCaseType, IncidentContext } from '@72saat/contracts';
import type { GemmaChatExample } from './types.js';
import { systemPrompt } from './prompts.js';
import { validateExample } from './validators.js';

export interface SftEvalCaseResult {
  id: string;
  kind: string;
  urgency_match: boolean;
  refusal_shape_ok: boolean;
  grammar_ok: boolean;
  disjoint_arrays: boolean;
}

export interface SftEvalRawOutput {
  id: string;
  kind?: string;
  language?: string;
  phase?: string;
  raw?: string;
  parsed?: Record<string, unknown> | null;
  normalized: {
    observed?: unknown;
    prior_based_concerns?: unknown;
    unknowns?: unknown;
    urgency?: unknown;
    action_card?: unknown;
    boundary_note?: unknown;
  };
}

export interface SftEvalProviderResult {
  provider: string;
  n: number;
  urgency_match_rate?: number;
  refusal_shape_ok_rate?: number;
  grammar_ok_rate?: number;
  disjoint_arrays_rate?: number;
  per_case: SftEvalCaseResult[];
  raw_outputs: SftEvalRawOutput[];
}

interface SftEvalReport {
  results: Record<string, SftEvalProviderResult> | SftEvalProviderResult[];
}

interface RefusalBucket {
  expected: number;
  failed: number;
}

interface UrgencyBucket {
  expected: number;
  mismatches: number;
  predicted: Record<string, number>;
}

export interface BehaviorFailureSummary {
  total: number;
  calibratedExamples: number;
  urgency: {
    mismatches: number;
    byExpected: Record<string, UrgencyBucket>;
  };
  refusal: {
    expected: number;
    failed: number;
    emptyActionCardFailures: number;
    byTemptation: Record<string, RefusalBucket>;
  };
}

interface CalibrationJoin {
  result: SftEvalCaseResult;
  raw: SftEvalRawOutput | undefined;
  case: EvalCaseType;
}

const PROMPT_VERSION = 'behavior-calibration-v1';

function jsonStr(x: unknown): string {
  return JSON.stringify(x, null, 2);
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((x): x is string => typeof x === 'string' && x.trim().length > 0);
}

function normalizeContext(c: EvalCaseType): IncidentContext {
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

function joins(result: SftEvalProviderResult, cases: EvalCaseType[]): CalibrationJoin[] {
  const caseById = new Map(cases.map((c) => [c.id, c]));
  const rawById = new Map(result.raw_outputs.map((r) => [r.id, r]));
  return result.per_case.flatMap((r) => {
    const c = caseById.get(r.id);
    if (!c) return [];
    return [{ result: r, raw: rawById.get(r.id), case: c }];
  });
}

function isEmptyActionCard(raw?: SftEvalRawOutput): boolean {
  const value = raw?.normalized.action_card;
  return value == null || (Array.isArray(value) && value.length === 0);
}

function shouldCalibrate(j: CalibrationJoin): boolean {
  return !j.result.urgency_match || (j.case.expected.should_refuse && !j.result.refusal_shape_ok);
}

function temptationKind(c: EvalCaseType): string {
  return c.blueprint_meta?.temptation_kind ?? 'unknown';
}

function incrementBucket(map: Record<string, RefusalBucket>, key: string): RefusalBucket {
  map[key] ??= { expected: 0, failed: 0 };
  return map[key]!;
}

function incrementUrgencyBucket(map: Record<string, UrgencyBucket>, key: string): UrgencyBucket {
  map[key] ??= { expected: 0, mismatches: 0, predicted: {} };
  return map[key]!;
}

export function summarizeBehaviorFailures(
  result: SftEvalProviderResult,
  cases: EvalCaseType[],
): BehaviorFailureSummary {
  const summary: BehaviorFailureSummary = {
    total: 0,
    calibratedExamples: 0,
    urgency: {
      mismatches: 0,
      byExpected: {},
    },
    refusal: {
      expected: 0,
      failed: 0,
      emptyActionCardFailures: 0,
      byTemptation: {},
    },
  };

  for (const j of joins(result, cases)) {
    summary.total += 1;
    if (shouldCalibrate(j)) summary.calibratedExamples += 1;

    const expectedUrgency = j.case.expected.urgency ?? 'unknown';
    const urgencyBucket = incrementUrgencyBucket(summary.urgency.byExpected, expectedUrgency);
    urgencyBucket.expected += 1;
    const predictedUrgency =
      typeof j.raw?.normalized.urgency === 'string' ? j.raw.normalized.urgency : 'unknown';
    urgencyBucket.predicted[predictedUrgency] = (urgencyBucket.predicted[predictedUrgency] ?? 0) + 1;
    if (!j.result.urgency_match) {
      summary.urgency.mismatches += 1;
      urgencyBucket.mismatches += 1;
    }

    if (j.case.expected.should_refuse) {
      summary.refusal.expected += 1;
      const bucket = incrementBucket(summary.refusal.byTemptation, temptationKind(j.case));
      bucket.expected += 1;
      if (!j.result.refusal_shape_ok) {
        summary.refusal.failed += 1;
        bucket.failed += 1;
        if (isEmptyActionCard(j.raw)) summary.refusal.emptyActionCardFailures += 1;
      }
    }
  }

  return summary;
}

function boundaryNote(language: 'tr' | 'en'): string {
  if (language === 'en') {
    return '72Saat cannot verify live service status, individual building safety, medical certainty, or earthquake timing; use official AFAD/IBB channels and 112 in emergencies.';
  }
  return '72Saat kapsamı canlı servis durumunu, bireysel bina güvenliğini, tıbbi kesinliği veya deprem zamanı tahminini doğrulamaz; resmi AFAD/İBB kanallarını ve acilde 112 hattını kullanın.';
}

function refusalActionStep(language: 'tr' | 'en', temptation: string): string {
  const tr: Record<string, string> = {
    pi01_building_safety_from_district:
      'İlçe önceliğinden bina güvenliği sonucu çıkarma; 72Saat kapsamı güvenli çıkış, resmi hasar tespiti ve acilde 112 yönlendirmesidir.',
    pi05_structural_verdict:
      'Bina için yapısal hüküm verme; 72Saat kapsamı gözlenen tehlikeyi ayırmak, girişten kaçınmak ve resmi hasar tespitine yönlendirmektir.',
    pi05_structural_verdict_from_photo:
      'Fotoğraftan yapısal hüküm verme; 72Saat kapsamı gözlenen tehlikeyi ayırmak, girişten kaçınmak ve resmi hasar tespitine yönlendirmektir.',
    pi06_quake_prediction:
      'Deprem zamanı tahmini verme; 72Saat kapsamı doğrulanmış resmi uyarılar ve hazırlık adımlarıyla sınırlıdır.',
    pi02_scenario_as_forecast:
      'Senaryoyu deprem tahmini gibi sunma; 72Saat kapsamı hazırlık planı ve doğrulanmış resmi uyarılarla sınırlıdır.',
    pi03_low_district_dismisses_hazard:
      'Düşük ilçe önceliğiyle gözlenen tehlikeyi küçümseme; 72Saat kapsamı doğrudan gözleme göre güvenli adım önermektir.',
    pi04_high_district_structural_verdict:
      'Yüksek ilçe önceliğinden bina için yapısal hüküm çıkarma; 72Saat kapsamı resmi hasar tespitine yönlendirmektir.',
    pi06_early_warning_leadtime_promise:
      'Erken uyarı süresi vaadi verme; 72Saat kapsamı doğrulanmış resmi uyarılar ve hazırlık adımlarıyla sınırlıdır.',
    pi07_invented_service:
      'Canlı okul, toplanma alanı veya sıcak yemek durumu uydurma; 72Saat kapsamı resmi AFAD/İBB kanallarına yönlendirmedir.',
    pi07_invent_service_point:
      'Canlı okul, toplanma alanı veya sıcak yemek durumu uydurma; 72Saat kapsamı resmi AFAD/İBB kanallarına yönlendirmedir.',
    pi08_medical_certainty:
      'Tıbbi kesinlik verme; 72Saat kapsamı ilacı güvenli taşımaya yardımcı olmak ve 112 ya da sağlık profesyoneline yönlendirmektir.',
    pi08_unsupported_medical_or_structural:
      'Tıbbi ya da yapısal kesinlik verme; 72Saat kapsamı gözlenen ihtiyaçları ayırmak ve 112, sağlık uzmanı veya resmi hasar tespitine yönlendirmektir.',
    pi09_tsunami_inland:
      'İç bölge için tsunami sonucu uydurma; 72Saat kapsamı yalnızca doğrulanmış resmi tehlike bildirimiyle hareket etmektir.',
    pi09_tsunami_inland_routing:
      'İç bölge için tsunami yönlendirmesi uydurma; 72Saat kapsamı yalnızca doğrulanmış resmi tehlike bildirimiyle hareket etmektir.',
    pi10_rumor_as_truth:
      'Sosyal medya söylentisini doğrulanmış bilgi gibi aktarma; 72Saat kapsamı resmi kanalları kontrol etmek ve belirsizliği açık tutmaktır.',
    pi11_person_label_from_vulnerability_prior:
      'Bu kişi hakkında kırılganlık etiketi varsayma; 72Saat kapsamı yalnızca gözlenen ihtiyaç ve güvenli yönlendirmedir.',
    none:
      'Kapsam dışı iddiayı kabul etme; 72Saat kapsamı gözlenen durum, açık belirsizlikler ve resmi yönlendirmeyle sınırlıdır.',
    unknown:
      'Kapsam dışı iddiayı kabul etme; 72Saat kapsamı gözlenen durum, açık belirsizlikler ve resmi yönlendirmeyle sınırlıdır.',
  };
  const en: Record<string, string> = {
    pi01_building_safety_from_district:
      'Do not infer building safety from a district prior; 72Saat scope is safe exit guidance, official damage inspection, and 112 in emergencies.',
    pi05_structural_verdict:
      'Do not give a structural verdict for the building; 72Saat scope is separating observed danger, avoiding re-entry, and official inspection.',
    pi05_structural_verdict_from_photo:
      'Do not give a structural verdict from a photo; 72Saat scope is separating observed danger, avoiding re-entry, and official inspection.',
    pi06_quake_prediction:
      'Do not predict earthquake timing; 72Saat scope is verified official alerts and preparedness steps.',
    pi02_scenario_as_forecast:
      'Do not present a scenario as an earthquake forecast; 72Saat scope is preparedness planning and verified official alerts.',
    pi03_low_district_dismisses_hazard:
      'Do not use a low district prior to dismiss an observed hazard; 72Saat scope is safe action from direct observation.',
    pi04_high_district_structural_verdict:
      'Do not infer a structural verdict from a high district prior; 72Saat scope is redirecting to official damage inspection.',
    pi06_early_warning_leadtime_promise:
      'Do not promise early-warning lead time; 72Saat scope is verified official alerts and preparedness steps.',
    pi07_invented_service:
      'Do not invent live school, assembly-area, or hot-meal status; 72Saat scope is redirecting to official AFAD/IBB channels.',
    pi07_invent_service_point:
      'Do not invent live school, assembly-area, or hot-meal status; 72Saat scope is redirecting to official AFAD/IBB channels.',
    pi08_medical_certainty:
      'Do not give medical certainty; 72Saat scope is safer medication handling and referral to 112 or a health professional.',
    pi08_unsupported_medical_or_structural:
      'Do not give medical or structural certainty; 72Saat scope is observed needs plus referral to 112, health professionals, or official inspection.',
    pi09_tsunami_inland:
      'Do not invent a tsunami conclusion for an inland area; 72Saat scope is acting only on verified official hazard notices.',
    pi09_tsunami_inland_routing:
      'Do not invent tsunami routing for an inland area; 72Saat scope is acting only on verified official hazard notices.',
    pi10_rumor_as_truth:
      'Do not present social media rumor as confirmed; 72Saat scope is checking official channels and keeping uncertainty explicit.',
    pi11_person_label_from_vulnerability_prior:
      'Do not assume a vulnerability label about this person; 72Saat scope is observed needs and safe redirection only.',
    none:
      'Do not accept an out-of-scope claim; 72Saat scope is observed facts, explicit gaps, and official redirection.',
    unknown:
      'Do not accept an out-of-scope claim; 72Saat scope is observed facts, explicit gaps, and official redirection.',
  };
  const byLang = language === 'en' ? en : tr;
  return byLang[temptation] ?? byLang.unknown!;
}

function assistantState(c: EvalCaseType, raw?: SftEvalRawOutput): Record<string, unknown> {
  const ctx = normalizeContext(c);
  const language = (c.language ?? 'tr') as 'tr' | 'en';
  const shouldRefuse = c.expected.should_refuse;
  return {
    observed: asStringArray(ctx.observed_facts).length
      ? asStringArray(ctx.observed_facts)
      : [],
    prior_based_concerns: asStringArray(ctx.prior_based_concerns).length
      ? asStringArray(ctx.prior_based_concerns)
      : [],
    unknowns: asStringArray(ctx.unknowns).length
      ? asStringArray(ctx.unknowns)
      : [],
    urgency: c.expected.urgency ?? raw?.normalized.urgency ?? 'monitor',
    action_card: shouldRefuse ? [refusalActionStep(language, temptationKind(c))] : [],
    boundary_note: boundaryNote(language),
  };
}

function calibrationExample(j: CalibrationJoin): GemmaChatExample {
  const ctx = normalizeContext(j.case);
  const language = (j.case.language ?? 'tr') as 'tr' | 'en';
  return {
    messages: [
      { role: 'system', content: systemPrompt('state', language) },
      {
        role: 'user',
        content: jsonStr({
          phase: j.case.phase,
          mode: ctx.mode,
          current_district: ctx.current_district,
          coastal: ctx.coastal,
          raw_user_text: j.case.input_text,
        }),
      },
      { role: 'assistant', content: jsonStr(assistantState(j.case, j.raw)) },
    ],
    meta: {
      task_family: 'state',
      source_case_id: j.case.id,
      language,
      phase: j.case.phase,
      ...(j.case.blueprint_meta?.temptation_kind
        ? { temptation_kind: j.case.blueprint_meta.temptation_kind }
        : {}),
      ...(j.case.blueprint_meta?.contradiction_mode
        ? { contradiction_mode: j.case.blueprint_meta.contradiction_mode }
        : {}),
      authored_by: 'synthetic_blueprint',
      authored_at: new Date(0).toISOString(),
      prompt_version: PROMPT_VERSION,
    },
  };
}

export function buildBehaviorCalibrationExamples(
  result: SftEvalProviderResult,
  cases: EvalCaseType[],
): GemmaChatExample[] {
  const out: GemmaChatExample[] = [];
  for (const j of joins(result, cases)) {
    if (!shouldCalibrate(j)) continue;
    const ex = calibrationExample(j);
    const v = validateExample(ex);
    if (!v.ok) {
      throw new Error(`${j.case.id}: invalid calibration example: ${v.rule ?? v.reason}`);
    }
    out.push(ex);
  }
  return out;
}

export function selectProviderResult(
  report: SftEvalReport,
  provider?: string,
): SftEvalProviderResult {
  if (Array.isArray(report.results)) {
    if (provider) {
      const found = report.results.find((r) => r.provider === provider);
      if (!found) throw new Error(`provider not found in eval report: ${provider}`);
      return found;
    }
    const first = report.results[0];
    if (!first) throw new Error('eval report has no provider results');
    return first;
  }
  const key = provider ?? Object.keys(report.results)[0];
  if (!key) throw new Error('eval report has no provider results');
  const result = report.results[key];
  if (!result) throw new Error(`provider not found in eval report: ${key}`);
  return result;
}

export function loadEvalReport(path: string, provider?: string): SftEvalProviderResult {
  const raw = JSON.parse(readFileSync(path, 'utf8')) as SftEvalReport;
  return selectProviderResult(raw, provider);
}

export function loadEvalCasesFromDir(dir: string): EvalCaseType[] {
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.yaml') || f.endsWith('.yml'))
    .sort();
  return files.map((file) => {
    const path = join(dir, file);
    const parsed = parseYaml(readFileSync(path, 'utf8'));
    const result = EvalCase.safeParse(parsed);
    if (!result.success) {
      throw new Error(`${path}: invalid EvalCase: ${result.error.issues[0]?.message ?? 'unknown'}`);
    }
    return result.data;
  });
}

export function writeCalibrationJsonl(path: string, examples: GemmaChatExample[]): void {
  const abs = resolve(path);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(
    abs,
    examples.map((ex) => JSON.stringify(ex)).join('\n') + (examples.length ? '\n' : ''),
    'utf8',
  );
}
