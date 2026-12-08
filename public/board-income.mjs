import { workGroups } from './rules.mjs';
import { effectiveGlobal, groupIncome, lowestContributor, nonIconicBaseRate, protocolBoost, replacementIncomeGain } from './income.mjs';

export function summarizeBoardIncome(roster, baseMultiplier) {
  const { slots, placements: board } = roster;
  const companions = [...slots]
    .filter(([id, slot]) => slot.id === 'companion' && !slot.locked && board[id])
    .map(([id]) => board[id]);
  const global = effectiveGlobal(baseMultiplier, ...companions);
  const iconicBase = [...slots].reduce((sum, [id, slot]) => {
    const droid = board[id];
    if (slot.locked || !slot.job || slot.job === 'Protocol') return sum;
    return sum + nonIconicBaseRate(droid);
  }, 0);
  const replacements = new Map();
  const recommendations = new Map();
  const groupTotals = new Map();
  const replacementSources = new Set(['lounge', 'fusion', 'blueprint']);
  const stored = [...slots].filter(([id, slot]) => board[id] && replacementSources.has(slot.id));
  for (const group of workGroups) {
    const protocolId = 'protocol-' + group.id;
    const occupied = new Map([...slots]
      .filter(([id, slot]) => slot.id === group.id && !slot.locked && board[id])
      .map(([id]) => [id, board[id]]));
    const protocol = occupied.get(protocolId);
    const droids = [...occupied].filter(([id]) => id !== protocolId).map(([, droid]) => droid);
    const income = groupIncome(droids, global, protocol ? protocolBoost(protocol) : 1, iconicBase, group.job);
    groupTotals.set(group.id, income.total);
    const target = lowestContributor(occupied, protocolId, global, iconicBase, group.job);
    if (!target) continue;
    replacements.set(group.id, target);
    for (const [id, slot] of stored) {
      const needsCraft = slot.id === 'blueprint';
      if (!needsCraft && roster.checkMove(id, target)) continue;
      const gain = replacementIncomeGain(occupied, target, board[id], protocolId, global, iconicBase, group.job);
      if (gain > (recommendations.get(id)?.gain ?? 0) + 1e-6) {
        recommendations.set(id, { gain, target, needsCraft });
      }
    }
  }

  const total = [...groupTotals.values()].reduce((sum, income) => sum + income, 0);
  return { total, iconicBase, replacements, recommendations, groupTotals };
}
