import type { HouseholdStatusPacket, Urgency } from '@72saat/contracts';

export interface PacketPriority {
  score: number;
  urgency: Urgency;
  reasons: string[];
  top_needs: string[];
}

/**
 * Deterministic scoring. Coordinator queue order NEVER depends on the model.
 *
 * Weights:
 *   injured:      1000 each
 *   missing:      750  each
 *   gas hazard:   500
 *   fire hazard:  500
 *   blocked_exit: 300
 *   debris:       150
 *   meds critical (supply or vulnerability): 400
 *   water critical: 250
 *   power critical: 120
 *   food critical: 150
 *   vulnerability flags (each): 60
 *   contactability=none: 100 (harder to reach → escalate priority)
 */
export function prioritizePacket(packet: HouseholdStatusPacket): PacketPriority {
  let score = 0;
  const reasons: string[] = [];
  const topNeeds: string[] = [];

  if (packet.people_injured_count > 0) {
    const delta = packet.people_injured_count * 1000;
    score += delta;
    reasons.push(`${packet.people_injured_count} injured (+${delta})`);
    topNeeds.push('medical');
  }
  if (packet.people_missing_count > 0) {
    const delta = packet.people_missing_count * 750;
    score += delta;
    reasons.push(`${packet.people_missing_count} missing (+${delta})`);
    topNeeds.push('locate');
  }

  if (packet.hazard_flags.includes('gas')) {
    score += 500;
    reasons.push('gas hazard (+500)');
    topNeeds.push('gas_shutoff');
  }
  if (packet.hazard_flags.includes('fire')) {
    score += 500;
    reasons.push('fire hazard (+500)');
    topNeeds.push('fire_response');
  }
  if (packet.hazard_flags.includes('blocked_exit')) {
    score += 300;
    reasons.push('blocked_exit (+300)');
    topNeeds.push('rescue_path');
  }
  if (packet.hazard_flags.includes('debris')) {
    score += 150;
    reasons.push('debris (+150)');
  }
  if (packet.hazard_flags.includes('water_issue')) {
    score += 120;
    reasons.push('water_issue (+120)');
  }

  if (packet.supply_status.meds === 'critical' || packet.supply_status.meds === 'none') {
    score += 400;
    reasons.push('meds critical (+400)');
    topNeeds.push('meds');
  }
  if (packet.supply_status.water === 'critical' || packet.supply_status.water === 'none') {
    score += 250;
    reasons.push('water critical (+250)');
    topNeeds.push('water');
  }
  if (packet.supply_status.food === 'critical' || packet.supply_status.food === 'none') {
    score += 150;
    reasons.push('food critical (+150)');
    topNeeds.push('food');
  }
  if (packet.supply_status.power === 'critical' || packet.supply_status.power === 'none') {
    score += 120;
    reasons.push('power critical (+120)');
  }

  const vulnBoost = packet.vulnerability_flags.length * 60;
  if (vulnBoost > 0) {
    score += vulnBoost;
    reasons.push(`vulnerabilities (+${vulnBoost})`);
  }

  if (packet.contactability === 'none') {
    score += 100;
    reasons.push('uncontactable (+100)');
  }

  const urgency: Urgency =
    score >= 1000 ? 'urgent' : score >= 300 ? 'act_now' : 'monitor';

  return {
    score,
    urgency,
    reasons,
    top_needs: Array.from(new Set(topNeeds)),
  };
}
