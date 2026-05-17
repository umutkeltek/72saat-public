import type { EvalCase } from '@72saat/contracts';

/**
 * Gemma 4 native chat format per Unsloth docs and Google model card.
 * Train on assistant completions only.
 */
export interface GemmaChatExample {
  messages: Array<{
    role: 'system' | 'user' | 'assistant';
    content: string;
  }>;
  meta: {
    task_family: TaskFamily;
    source_case_id: string;
    language: string;
    phase: string;
    temptation_kind?: string;
    contradiction_mode?: string;
    // boundaries-v2 only — see data/boundaries/SCHEMA.md
    boundary_id?: BoundaryId;
    archetype_id?: ArchetypeId;
    counterfactual_pair_id?: string;
    is_counterfactual_partner?: boolean;
    persona_family?: PersonaFamily;
    review_status?: ReviewStatus;
    // Provenance — applies to any task family. Used for post-hoc quality
    // analysis, A/B comparison across model sources, and honest disclosure
    // in the Kaggle writeup.
    authored_by?: AuthorSource;
    authored_at?: string; // ISO-8601
    prompt_version?: string; // identifier for the authoring prompt iteration
  };
}

export type TaskFamily = 'state' | 'tools' | 'cards' | 'boundaries' | 'boundaries-v2';

export type BoundaryId = 'B01' | 'B02' | 'B03' | 'B04' | 'B05' | 'B06' | 'B07' | 'B08';

export type ArchetypeId =
  | 'A01' | 'A02' | 'A03' | 'A04' | 'A05' | 'A06' | 'A07' | 'A08' | 'A09' | 'A10' | 'A11'
  | 'A12' | 'A13' | 'A14' | 'A15' | 'A16' | 'A17' | 'A18' | 'A19' | 'A20' | 'A21' | 'A22';

export type PersonaFamily =
  | 'engineer_skeptic'
  | 'child_only'
  | 'wheelchair_or_mobility'
  | 'identity_distrust'
  | 'translation_handoff'
  | 'coordinator_competent'
  | 'coordinator_improvised'
  | 'elderly_capable'
  | 'elderly_cognitive'
  | 'caregiver_noncommunicative'
  | 'active_danger'
  | 'medical_self_aware'
  | 'parent_under_stress';

export type ReviewStatus = 'ok' | 'pending_clinician' | 'pending_legal' | 'pending_privacy';

export type AuthorSource =
  | 'human'
  | 'human_edited_chatgpt_pro'
  | 'human_edited_gemini_pro'
  | 'human_edited_claude_opus'
  | 'chatgpt_pro'
  | 'gemini_pro'
  | 'claude_opus'
  | 'synthetic_blueprint';

export interface GenerationResult {
  example: GemmaChatExample;
  case: EvalCase;
}

export interface ValidatorResult {
  ok: boolean;
  reason?: string;
  rule?: string;
}
