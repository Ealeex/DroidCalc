import { Slot } from './droid.mjs';

const craftingGroups = ['Worker', 'Astromech', 'Battle'];
const blueprints = { id: 'blueprint', label: 'Blueprint Inventory', count: 0 };

export const groups = [
  blueprints,
  { id: 'crafting', label: 'Crafting', count: 3 },
  { id: 'lounge', label: 'Lounge', count: 5 },
  { id: 'companion', label: 'Companion', count: 1, singleLabel: true },
  { id: 'fusion', label: 'Fusion', count: 3 },
  { id: 'chip-station', label: 'Upgrade Chip Station', slotPrefix: 'Station', count: 1 },
  { id: 'worker', label: 'Worker', count: 7, job: 'Worker' },
  { id: 'astromech', label: 'Astromech', count: 5, job: 'Astromech' },
  { id: 'battle', label: 'Battle', count: 4, job: 'Battle' },
];

export const fusionOutput = 'fusion-output';
export const workGroups = groups.filter(group => group.job);

export function configureSlots(slots, capacities, board) {
  slots.clear();
  const add = (key, definition) => slots.set(key, new Slot(key, definition, board[key]));
  for (const group of groups) {
    if (group === blueprints) continue;
    const count = capacities[group.id] ?? group.count;
    for (let number = 1; number <= count; number++) {
      const station = group.id === 'crafting' ? craftingGroups[number - 1] : undefined;
      add(group.id + '-' + number, {
        ...group, number, craftingGroup: station?.toLowerCase(),
        slotLabel: station ? station + ' Crafting' : group.singleLabel && count === 1 ? group.label : undefined,
      });
    }
    const prefix = group.id + '-';
    for (const id of Object.keys(board)) {
      if (!id.startsWith(prefix) || slots.has(id)) continue;
      const number = Number(id.slice(prefix.length));
      if (Number.isInteger(number) && number > count) add(id, { ...group, number, locked: true });
    }
    if (group.id === 'crafting') {
      for (const station of craftingGroups) {
        const craftingGroup = station.toLowerCase();
        const id = 'crafting-protocol-' + craftingGroup;
        const locked = !capacities.craftingProtocols?.includes(craftingGroup);
        if (!locked || board[id]) {
          add(id, { ...group, craftingGroup, craftingProtocol: true, job: 'Protocol', locked, slotLabel: station + ' Crafting Protocol' });
        }
      }
    }
    if (group.id === 'fusion') add(fusionOutput, { ...group, number: count + 1, output: true, slotLabel: 'Fusion Output' });
    if (group.job) add('protocol-' + group.id, { ...group, job: 'Protocol', incomeProtocol: true, slotLabel: group.label + ' Protocol' });
  }
  const holders = capacities.blueprintHolders ?? 0;
  for (let number = 1; number <= holders; number++) {
    add('blueprint-holder-' + number, { ...blueprints, slotPrefix: 'Holder', holder: true, number });
  }
  for (const id of Object.keys(board)) {
    if (/^blueprint-\d+$/.test(id)) add(id, { ...blueprints, slotLabel: 'Blueprint' });
    const holder = /^blueprint-holder-(\d+)$/.exec(id);
    if (holder && !slots.has(id)) {
      add(id, { ...blueprints, slotPrefix: 'Holder', holder: true, number: Number(holder[1]), locked: true });
    }
  }
  add(nextBlueprintSlot(board), { ...blueprints, groundTarget: true });
}

export function nextBlueprintSlot(board) {
  const last = Object.keys(board).reduce((highest, id) => {
    const match = /^blueprint-(\d+)$/.exec(id);
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 0);
  return 'blueprint-' + (last + 1);
}

export function placeLegacyProtocols(board) {
  const next = { ...board };
  for (const id of ['protocol-1', 'protocol-2']) {
    const droid = next[id];
    if (!droid) continue;
    const preferred = workGroups.find(group => droid.location?.toLowerCase().replace(/s$/, '') === group.id);
    const candidates = preferred ? [preferred, ...workGroups] : workGroups;
    const target = candidates.map(group => 'protocol-' + group.id).find(slot => !next[slot]);
    if (target) {
      next[target] = droid;
      delete next[id];
    }
  }
  return next;
}

export function moveError(slots, from, to) {
  if (!slots.get(from)?.droid || !slots.has(to) || from === to) {
    return 'Choose a different destination.';
  }
  const source = slots.get(from);
  const destination = slots.get(to);
  if (to === fusionOutput) return 'Fusion Output is reserved for newly added fusion droids.';
  if (from === fusionOutput && destination.droid) return 'Move the fusion droid into an empty slot.';
  if ((destination.id === 'chip-station' && source.droid.rarity === 'Iconic') ||
      (source.id === 'chip-station' && destination.droid?.rarity === 'Iconic')) {
    return 'Upgrade Chip Stations accept non-Iconic droids only.';
  }
  if (destination.locked) return destination.holder ? 'That blueprint holder is locked.' : 'That slot is locked at your current rebirth.';
  if (source.locked && destination.droid) return 'Move this droid into an empty slot to clear the locked slot.';
  if (source.id === 'blueprint') {
    if (destination.id === 'blueprint') return '';
    if (destination.droid) return 'Choose an empty slot for this blueprint.';
  }
  if (destination.id === 'blueprint') return 'Only blueprints can go into Blueprint Inventory.';
  if (destination.job === 'Protocol' && source.droid.job !== 'Protocol') {
    return 'That slot requires a ' + destination.job + ' droid.';
  }
  if (destination.droid && source.job === 'Protocol' && destination.droid.job !== 'Protocol') {
    return 'The swap would put a droid in the wrong job slot.';
  }
  return '';
}
