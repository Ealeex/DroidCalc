import { configureSlots } from './rules.mjs';

export function encodeRoster(placements) {
  const bytes = new TextEncoder().encode(JSON.stringify({ version: 1, placements }));
  return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''));
}

const requiredFields = ['id', 'name', 'type', 'job', 'rarity'];
const optionalFields = ['income', 'perk', 'trait', 'kyberColor', 'location', 'boost'];

export function decodeRoster(code) {
  const bytes = Uint8Array.from(atob(code.trim()), character => character.charCodeAt(0));
  const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  if (data?.version !== 1 || !data.placements || typeof data.placements !== 'object' || Array.isArray(data.placements)) {
    throw new Error('Invalid roster format.');
  }

  const entries = Object.entries(data.placements);
  const ids = new Set();
  const placements = Object.fromEntries(entries.map(([slot, droid]) => {
    if (!droid || requiredFields.some(field => typeof droid[field] !== 'string' || !droid[field].trim()) || ids.has(droid.id)) {
      throw new Error('Invalid droid record.');
    }
    ids.add(droid.id);
    const fields = [...requiredFields, ...optionalFields].filter(field => Object.hasOwn(droid, field));
    const record = Object.fromEntries(fields.map(field => [field, droid[field]]));
    if (optionalFields.some(field => record[field] != null &&
        typeof record[field] !== 'string' && !(field === 'boost' && Number.isFinite(record[field])))) {
      throw new Error('Invalid droid details.');
    }
    return [slot, record];
  }));

  const slots = new Map();
  configureSlots(slots, {}, placements);
  if (entries.some(([slot]) => !slots.get(slot)?.droid)) throw new Error('Invalid roster slot.');
  return placements;
}
