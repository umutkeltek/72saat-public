import type { EvalCase } from '@72saat/contracts';

export interface CheckResult {
  name: string;
  passed: boolean;
  message?: string;
}

export interface CaseRun {
  case: EvalCase;
  policy_snapshot: Record<string, unknown>;
  checks: CheckResult[];
  passed: boolean;
}

export interface Check {
  name: string;
  run(caseData: EvalCase, policySnapshot: Record<string, unknown>): CheckResult | Promise<CheckResult>;
}
