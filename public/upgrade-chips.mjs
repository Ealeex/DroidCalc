import { variants } from './catalog.mjs';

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

export function nextChipUpgrade(droid) {
  const current = variants.indexOf(droid.type);
  if (current < 0) return null;
  const variant = variants[current + 1];
  const chips = upgradeChipsRequired(droid, variant);
  return chips === null ? null : { variant, chips };
}
