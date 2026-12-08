import { rarities } from './catalog.mjs';

const scales = { k: 1e3, m: 1e6, b: 1e9, t: 1e12 };

export function creditsPerSecond(income) {
  const match = /^(\d+(?:\.\d+)?)\s*([kmbt]?)\s*\/\s*s$/i.exec(String(income).replace(/,/g, '').trim());
  if (!match) return null;
  const rate = Number(match[1]) * (scales[match[2].toLowerCase()] ?? 1);
  return Number.isFinite(rate) ? rate : null;
}

export function protocolBoost(droid) {
  const saved = Number(droid.boost);
  if (Number.isFinite(saved) && saved > 0) return saved;
  const match = /(\d+(?:\.\d+)?)\s*[x×]\s*Credits\b/i.exec(droid.perk);
  return Number(match?.[1]) || 1.12;
}

// Standard Protocol crafting bonuses scale 15 times their income bonus.
export function protocolCraftingBonus(droid) {
  if (droid.rarity === 'Iconic') return 4000;
  return (protocolBoost(droid) - 1) * 1500;
}

export function incomePercentage(income) {
  const match = /^(\d+(?:\.\d+)?)\s*%(?:\s*\/\s*s)?$/i.exec(String(income).trim());
  const percent = Number(match?.[1]);
  return Number.isFinite(percent) ? percent / 100 : null;
}

export function iconicRate(droid, base) {
  if (droid.rarity !== 'Iconic') return null;
  const percentage = incomePercentage(droid.income);
  return percentage === null ? null : base * percentage;
}

export function groupIncome(droids, global, boost, iconicBase, job) {
  const rates = droids.map(droid => creditsPerSecond(droid.income));
  const base = rates.reduce((sum, rate) => sum + (rate ?? 0), 0);
  const iconicRates = droids.map(droid => iconicBase === undefined ? null : iconicRate(droid, iconicBase));
  const iconic = iconicRates.reduce((sum, rate) => sum + (rate ?? 0), 0);
  const matchingBase = droids.reduce((sum, droid, index) =>
    sum + (droid.job === job ? (rates[index] ?? 0) + (iconicRates[index] ?? 0) : 0), 0);
  const stationBonus = matchingBase * 0.1;
  const effective = global * boost;
  return {
    base: base + iconic,
    iconic,
    stationBonus,
    effective,
    total: (base + iconic + stationBonus) * effective,
    excluded: rates.filter((rate, index) => rate === null && iconicRates[index] === null).length,
  };
}


export function isCreditLom(droid) {
  return droid?.name.toUpperCase() === 'LOM' && /600%\s+Credit Multiplier/i.test(droid.perk);
}

export function effectiveGlobal(global, ...companions) {
  return companions.reduce((multiplier, companion) => {
    const perk = /(\d+(?:\.\d+)?)\s*%\s+Credit\s+Multiplier\b/i.exec(companion?.perk?.replace(/,/g, '') ?? '');
    const percent = Number(perk?.[1]);
    if (!Number.isFinite(percent)) return multiplier;

    // Companion credit perks add their percentage as multiplier points.
    return multiplier + percent / 100;
  }, global);
}

function eligibleForReplacement(droid) {
  return Boolean(droid && droid.job !== 'Protocol' && droid.rarity !== 'Iconic');
}

export function lowestContributor(entries, protocolId, global, iconicBase, job) {
  const protocol = entries.get(protocolId);
  const boost = protocol ? protocolBoost(protocol) : 1;
  const workers = [...entries].filter(([id]) => id !== protocolId);
  let lowestId;
  let highestWithout = -Infinity;
  for (const [id, droid] of workers) {
    const fixed = creditsPerSecond(droid.income);
    if (!eligibleForReplacement(droid) || fixed === null) continue;
    const remainingWorkers = workers.filter(([workerId]) => workerId !== id).map(([, worker]) => worker);
    const remainingBase = Math.max(0, iconicBase - nonIconicBaseRate(droid));
    const remaining = groupIncome(
      remainingWorkers,
      global,
      boost,
      remainingBase,
      job
    );
    if (remaining.total > highestWithout) {
      highestWithout = remaining.total;
      lowestId = id;
    }
  }
  return lowestId;
}

export function nonIconicBaseRate(droid) {
  return !droid || droid.rarity === 'Iconic' ? 0 : (creditsPerSecond(droid.income) ?? 0);
}

export function replacementIncomeGain(entries, target, candidate, protocolId, global, iconicBase, job) {
  const original = entries.get(target);
  if (target === protocolId || !eligibleForReplacement(original) || !eligibleForReplacement(candidate)) return 0;
  if (candidate.job !== job) return 0;
  const candidateRarity = rarities.indexOf(candidate.rarity);
  const originalRarity = rarities.indexOf(original.rarity);
  if (candidateRarity < 0 || originalRarity < 0 || candidateRarity < originalRarity) return 0;

  const total = (lineup, base) => {
    const protocol = lineup.get(protocolId);
    const workers = [...lineup].filter(([id]) => id !== protocolId).map(([, droid]) => droid);
    return groupIncome(workers, global, protocol ? protocolBoost(protocol) : 1, base, job).total;
  };
  const updated = new Map(entries).set(target, candidate);
  const nextBase = iconicBase - nonIconicBaseRate(original) + nonIconicBaseRate(candidate);
  return total(updated, nextBase) - total(entries, iconicBase);
}

const chipRarities = ['Common', 'Rare', 'Epic', 'Legendary', 'Mythic'];
const chipVariants = ['Default', 'Gold', 'Diamond', 'Rainbow', 'Beskar', 'Galactic', 'Stellar', 'Kyber'];

export function chipProduction(droid) {
  const rarity = chipRarities.indexOf(droid?.rarity) + 1;
  const variant = chipVariants.indexOf(droid?.type) + 1;
  const scourge = droid?.type === 'Scourge';
  const yellow = droid?.type === 'Kyber' && droid.kyberColor === 'Yellow';
  const rank = scourge ? 7 : yellow ? 9 : variant;
  return { rate: 2 * rarity * rank, estimated: Boolean(scourge || (yellow && rarity < 5)) };
}
