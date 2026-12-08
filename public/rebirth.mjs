import { rebirthPaths } from './rebirth-data.mjs';
import { variants } from './catalog.mjs';
import { slots } from './rules.mjs';

const eligibleGroups = new Set(['worker', 'astromech', 'battle', 'lounge', 'companion', 'blueprint', 'fusion', 'crafting', 'chip-station']);
const needsCrafting = group => group === 'blueprint' || group === 'crafting';
const nameKey = name => name.toLowerCase().replace(/\s*\([^)]*\)/g, '').replace(/[^a-z0-9]/g, '').replace(/^plink$/, 'plnk');

// Costs per step from Default through Kyber: https://srbcontrol.com/upgrade-chip-costs
const upgradeChipCosts = {
  Common: [10, 25, 40, 80, 120, 180, 240],
  Rare: [30, 60, 100, 250, 400, 750, 1000],
  Epic: [120, 180, 240, 2000, 5000, 8000, 12000],
  Legendary: [400, 1200, 2500, 6000, 16000, 24000, 30000],
  Mythic: [4000, 8000, 14000, 30000, 60000, 90000, 110000],
};

export function upgradeChipsRequired(droid, target) {
  const costs = upgradeChipCosts[droid.rarity];
  const start = variants.indexOf(droid.type);
  const end = variants.indexOf(target);
  if (!costs || start < 0 || end <= start || end > costs.length) return null;
  return costs.slice(start, end).reduce((total, cost) => total + cost, 0);
}

export function matchRequirement(board, name, minimum, targetLevel) {
  const required = variants.indexOf(minimum);
  let best;
  let upgrade;
  let upgradeSlot;
  let upgradeInWork = false;
  let inventory;
  let needsColorCheck = false;
  for (const [id, droid] of Object.entries(board)) {
    if (nameKey(droid.name) !== nameKey(name)) continue;
    const current = variants.indexOf(droid.type);
    if (current < required) {
      const slot = slots.get(id);
      const inWork = Boolean(slot?.job && !slot.locked);
      if (current >= 0 && (!upgrade || (inWork && !upgradeInWork) ||
          (inWork === upgradeInWork && current > variants.indexOf(upgrade.type)))) {
        upgrade = droid;
        upgradeSlot = id;
        upgradeInWork = inWork;
      }
      continue;
    }
    const slot = slots.get(id);
    const group = slot?.id;
    if (!eligibleGroups.has(group)) continue;
    if ((droid.type === 'Kyber' && !droid.kyberColor) || (minimum === 'Kyber' && targetLevel > 40)) {
      needsColorCheck = true;
      continue;
    }
    const isCrafting = needsCrafting(group) && !slot.craftingProtocol;
    const candidateInventory = isCrafting || group === 'fusion' ? group : undefined;
    const priority = isCrafting ? 0 : group === 'fusion' ? 1 : 2;
    const bestPriority = needsCrafting(inventory) ? 0 : inventory === 'fusion' ? 1 : 2;
    if (!best || priority > bestPriority ||
        (priority === bestPriority && current > variants.indexOf(best.type))) {
      best = droid;
      inventory = candidateInventory;
    }
  }
  return { matched: best, inventory, needsCraft: needsCrafting(inventory), needsColorCheck, upgrade, upgradeSlot };
}

export function upcomingRebirths(path, current) {
  return (rebirthPaths[path - 1] ?? []).slice(current, current + 5);
}

function qualifiesForUpcomingRebirth(droid, path, current) {
  const key = nameKey(droid.name);
  const rank = variants.indexOf(droid.type);
  if (rank < 0 || (droid.type === 'Kyber' && !droid.kyberColor)) return false;
  return upcomingRebirths(path, current).some(([, , requirements], offset) =>
    requirements.some(([name, minimum]) =>
      nameKey(name) === key && rank >= variants.indexOf(minimum) &&
      !(minimum === 'Kyber' && current + offset + 1 > 40)
    )
  );
}

export function rebirthBannerSlots(board, path, current) {
  const bestByModel = new Map();
  // Slot iteration follows board order, so equal candidates keep the leftmost slot.
  for (const [id, slot] of slots) {
    const droid = board[id];
    if (!droid || !eligibleGroups.has(slot.id) || !qualifiesForUpcomingRebirth(droid, path, current)) continue;

    const key = nameKey(droid.name);
    const rank = variants.indexOf(droid.type);
    const working = Boolean(slot.job && !slot.locked);
    const best = bestByModel.get(key);
    if (!best || rank > best.rank || (rank === best.rank && working && !best.working)) {
      bestByModel.set(key, { id, rank, working });
    }
  }
  return new Set([...bestByModel.values()].map(({ id }) => id));
}

export function rebirthUpgradeTargets(board, path, current) {
  const targets = new Map();
  const planned = new Set();
  for (const [offset, [, , requirements]] of upcomingRebirths(path, current).entries()) {
    const level = current + offset + 1;
    for (const [name, minimum] of requirements) {
      const key = nameKey(name);
      if (planned.has(key)) continue;
      const { matched, needsColorCheck, upgradeSlot } = matchRequirement(board, name, minimum, level);
      if (matched || needsColorCheck || !upgradeSlot) continue;
      targets.set(upgradeSlot, { level, variant: minimum });
      planned.add(key);
    }
  }
  return targets;
}


export function rebirthWishlist(board, path, current) {
  const wishlist = new Map();
  const owned = Object.values(board);
  for (const [offset, [, , requirements]] of upcomingRebirths(path, current).entries()) {
    const level = current + offset + 1;
    for (const [name, minimum] of requirements) {
      const { matched, needsColorCheck } = matchRequirement(board, name, minimum, level);
      if (matched || owned.some(droid => {
        if (nameKey(droid.name) !== nameKey(name)) return false;
        const rank = variants.indexOf(droid.type);
        if (rank < 0) return false;
        return droid.type !== 'Scourge' || minimum !== 'Kyber' || level <= 40;
      })) continue;
      const key = nameKey(name);
      if (!wishlist.has(key)) wishlist.set(key, { name, requirements: [] });
      wishlist.get(key).requirements.push({ level, minimum, needsColorCheck });
    }
  }
  return [...wishlist.values()];
}

export function rebirthCapacities(path, current) {
  const capacities = { worker: 4, astromech: 3, battle: 2, lounge: 5, craftingProtocols: [] };
  const rewardGroups = {
    'WORKER SLOT': 'worker',
    'ASTROMECH SLOT': 'astromech',
    'BATTLE SLOT': 'battle',
    'LOUNGE SLOT': 'lounge',
  };
  const craftingRewards = {
    'PRODUCTION PROTOCOL CRAFTING SLOT': 'worker',
    'SHIPYARD PROTOCOL CRAFTING SLOT': 'astromech',
    'FIRING RANGE PROTOCOL CRAFTING SLOT': 'battle',
  };
  for (const [, rewards] of (rebirthPaths[path - 1] ?? []).slice(0, current)) {
    for (const reward of rewards.split(' · ')) {
      const group = rewardGroups[reward];
      if (group) capacities[group]++;
      if (craftingRewards[reward]) capacities.craftingProtocols.push(craftingRewards[reward]);
    }
  }
  return capacities;
}
