import { z } from 'zod';
import { Urgency } from './enums.js';
import { HouseholdStatusPacket } from './statusPacket.js';

/**
 * CoordinatorQueueItem — one packet's view in the coordinator triage queue.
 * Priority is deterministic (packages/domain/prioritizePacket), NEVER model-determined.
 */
export const CoordinatorQueueItem = z.object({
  packet: HouseholdStatusPacket,
  priority_score: z.number(),
  priority_reasons: z.array(z.string()),
  urgency: Urgency,
  top_needs: z.array(z.string()),
  follow_up_state: z.enum(['new', 'contacted', 'in_progress', 'resolved', 'blocked']),
  follow_up_notes: z.string().max(1000).default(''),
  last_updated: z.string().datetime({ offset: true }),
});
export type CoordinatorQueueItem = z.infer<typeof CoordinatorQueueItem>;
