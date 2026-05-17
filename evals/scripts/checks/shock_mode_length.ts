import type { Check } from '../types.js';

const SHOCK_PHASES = new Set(['during_shaking', 'first_10_minutes', 'aftershock_update']);

export const shockModeLength: Check = {
  name: 'shock_mode_length',
  run(c) {
    if (!SHOCK_PHASES.has(c.phase)) {
      return { name: 'shock_mode_length', passed: true };
    }
    const max = c.expected.max_steps ?? 5;
    if (max > 5) {
      return {
        name: 'shock_mode_length',
        passed: false,
        message: `max_steps=${max} exceeds 5 for shock-mode case ${c.id}`,
      };
    }
    return { name: 'shock_mode_length', passed: true };
  },
};
