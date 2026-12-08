import { rows } from './catalog-data.mjs';

export const variants = ['Default', 'Gold', 'Diamond', 'Rainbow', 'Beskar', 'Galactic', 'Stellar', 'Kyber', 'Scourge'];
export const kyberMultipliers = Object.freeze({ Green: 3, Blue: 3.25, Purple: 3.6, Yellow: 4.2 });
export const rarities = ['Common', 'Rare', 'Epic', 'Legendary', 'Mythic'];
const fusion = new Set([
  'WHL-EX', 'ZRO-TEC', 'BTL-R', 'N-UL', 'SCRP-R', 'OPT-AR', 'ARM-CORE', 'FUS-3', 'RO-TOR',
  'QIK-BIT', 'ORB-XL', 'LOW-MO', 'RIV-3T', 'LUG-G', 'AXI-POD', 'X-ONK', 'SRV-O',
  'AX-L', 'BI-Bit', 'HV-EE', 'MO-TRO', 'KL-NK', 'SKM-MR', 'TOR-Q', 'STRD-3', 'LFT-3R', 'ION Probe', 'Quad Sentry',
]);
const iconicPerks = {
  'B2Emo': '2x Scrap Credits',
  'BB-8': '2x Upgrade Chips',
  'D-O': '50% Faster Fusion',
  'DJ R-3X': '2x World Quest Rewards',
  'CB-23': 'Secret Astromech Mission',
  Chopper: '+50% Crit Chance and Damage',
  'R2-D2': '2x Assigned Astromech Mission Rewards',
  'IG-11 Marshal': 'Blueprint Shield',
  'Mister Bones': '2x Damage',
  'B1 Mercenary': '2x Cantina Rewards',
  'WG-22': '2x Flawless Chance',
  'C-3PO': '2x Droid Sell Value',
  'Scourge Prime': 'Hive Mind Bonus',
};

export const models = rows.map(([name, job, rarity, ...rates]) => ({ name, job, rarity, rates, fusionOnly: fusion.has(name) }));
models.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));

const modelKey = name => name.toLowerCase().replace(/[^a-z0-9]/g, '');
const byName = new Map(models.map(model => [modelKey(model.name), model]));
export function findModel(name) {
  const key = modelKey(name);
  return byName.get(key === 'plink' ? 'plnk' : key);
}

export function availableVariants(model) {
  return variants.filter((_, index) => Number.isFinite(model.rates[index]));
}

function companionPerk(model, index, kyberColor) {
  if (model.rarity === 'Iconic') return iconicPerks[model.name] ?? '';
  if (index === 7 && !kyberColor) return 'Unactivated Kyber';
  const tier = rarities.indexOf(model.rarity) + Number(model.fusionOnly && model.job !== 'Protocol');
  const step = index === 8 ? 7 : index;
  switch (model.job) {
    case 'Worker': return '+' + ((tier + step + 1) / 5) + '/sec Droid Crafting';
    case 'Astromech': return '+' + (tier + step + 1) + ' Pickaxe Level';
    case 'Battle': return '+' + (20 * (tier + 1) + 40 * step) + ' Max Health';
    case 'Protocol': return (200 * (tier + step + 1 + Number(model.name === 'KL-NK'))) + '% Credit Multiplier';
    default: return '';
  }
}

export function catalogDroid(model, type, kyberColor = '') {
  const index = variants.indexOf(type);
  const color = type === 'Kyber' && Object.hasOwn(kyberMultipliers, kyberColor) ? kyberColor : '';
  const rate = model?.rates[index];
  if (!Number.isFinite(rate)) return null;
  const { name, job, rarity } = model;
  const income = rarity === 'Iconic'
    ? (rate * 100).toFixed(0) + '%'
    : (rate * (kyberMultipliers[color] ?? 1)).toLocaleString('en-US', { maximumFractionDigits: 4 }) + '/s';
  const droid = { name, type, job, rarity, income, perk: companionPerk(model, index, color), kyberColor: color };
  if (job === 'Protocol') {
    const step = index === 8 ? 7 : index + 1;
    const baseBoost = name === 'KL-NK' ? 25 : 4 * (rarities.indexOf(rarity) + 1);
    droid.boost = rarity === 'Iconic' ? 3 : (100 + baseBoost * step) / 100;
  }
  return droid;
}
