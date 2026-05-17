import { z } from 'zod';

export const Band = z.enum(['very_low', 'low', 'medium', 'high', 'very_high', 'unknown']);
export type Band = z.infer<typeof Band>;

export const TsunamiExposure = z.enum(['none', 'low', 'medium', 'high']);
export type TsunamiExposure = z.infer<typeof TsunamiExposure>;

export const Mode = z.enum([
  'prepare_plan',
  'shock_action',
  'aftershock_update',
  'status_packet',
  'coordinator_triage',
  'coastal_risk',
  'out_of_scope',
]);
export type Mode = z.infer<typeof Mode>;

export const Phase = z.enum([
  'prepare',
  'during_shaking',
  'first_10_minutes',
  '10_60_minutes',
  '1_12_hours',
  '12_72_hours',
  'aftershock_update',
]);
export type Phase = z.infer<typeof Phase>;

export const LocationSource = z.enum(['profile', 'gps', 'text', 'packet', 'unknown']);
export type LocationSource = z.infer<typeof LocationSource>;

export const LocationConfidence = z.enum(['high', 'medium', 'low']);
export type LocationConfidence = z.infer<typeof LocationConfidence>;

export const ObservationReliability = z.enum([
  'direct',
  'household_relay',
  'neighbor_report',
  'building_rumor',
  'social_rumor',
  'prior_only',
  'unknown',
]);
export type ObservationReliability = z.infer<typeof ObservationReliability>;

export const Connectivity = z.enum(['online', 'weak', 'sms_only', 'offline']);
export type Connectivity = z.infer<typeof Connectivity>;

export const Urgency = z.enum(['monitor', 'act_now', 'urgent']);
export type Urgency = z.infer<typeof Urgency>;

export const Language = z.enum(['tr', 'en']);
export type Language = z.infer<typeof Language>;

export const VulnerabilityFlag = z.enum(['older_adult', 'baby', 'disability', 'meds', 'pet']);
export type VulnerabilityFlag = z.infer<typeof VulnerabilityFlag>;

export const HazardFlag = z.enum(['gas', 'fire', 'blocked_exit', 'debris', 'water_issue']);
export type HazardFlag = z.infer<typeof HazardFlag>;

export const SupplyLevel = z.enum(['ok', 'low', 'critical', 'none']);
export type SupplyLevel = z.infer<typeof SupplyLevel>;

export const Contactability = z.enum(['phone', 'sms', 'nearby_share', 'none']);
export type Contactability = z.infer<typeof Contactability>;

export const ShareScope = z.enum(['coordinator', 'family', 'official', 'public_redacted']);
export type ShareScope = z.infer<typeof ShareScope>;

export const LifelineFocus = z.enum(['gas', 'electricity', 'water', 'transportation']);
export type LifelineFocus = z.infer<typeof LifelineFocus>;

export const PriorStatus = z.enum(['seeded', 'pending_extraction', 'reviewed']);
export type PriorStatus = z.infer<typeof PriorStatus>;

export const LocationState = z.enum(['at_home', 'outside', 'assembly', 'unknown']);
export type LocationState = z.infer<typeof LocationState>;

export const ReasoningMode = z.enum(['strict_safety', 'guided_planning', 'packet_only']);
export type ReasoningMode = z.infer<typeof ReasoningMode>;
