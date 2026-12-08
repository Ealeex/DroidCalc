const craftingGroups = ['worker', 'astromech', 'battle'];
const blueprints = { id: 'blueprint', label: 'Blueprint Inventory', count: 0 };

export const groups = [
  blueprints,
  { id: 'crafting', label: 'Crafting', count: 3 },
  { id: 'lounge', label: 'Lounge', count: 5 },
  { id: 'companion', label: 'Companion', count: 1 },
  { id: 'fusion', label: 'Fusion', count: 3 },
  { id: 'chip-station', label: 'Upgrade Chip Station', count: 1 },
  { id: 'worker', label: 'Worker', count: 7, job: 'Worker' },
  { id: 'astromech', label: 'Astromech', count: 5, job: 'Astromech' },
  { id: 'battle', label: 'Battle', count: 4, job: 'Battle' },
];

export const fusionOutput = 'fusion-output';
export const workGroups = groups.filter(group => group.job);
export const slots = new Map();

export function configureSlots(capacities = {}, board = {}) {
  slots.clear();
  for (const group of groups) {
    if (group === blueprints) continue;
    const count = capacities[group.id] ?? group.count;
    for (let number = 1; number <= count; number++) {
      const craftingGroup = group.id === 'crafting' ? craftingGroups[number - 1] : undefined;
      slots.set(group.id + '-' + number, { ...group, number, craftingGroup });
    }
    const prefix = group.id + '-';
    for (const id of Object.keys(board)) {
      if (!id.startsWith(prefix) || slots.has(id)) continue;
      const number = Number(id.slice(prefix.length));
      if (Number.isInteger(number) && number > count) slots.set(id, { ...group, number, locked: true });
    }
    if (group.id === 'crafting') {
      for (const craftingGroup of craftingGroups) {
        const id = 'crafting-protocol-' + craftingGroup;
        const locked = !capacities.craftingProtocols?.includes(craftingGroup);
        if (!locked || board[id]) {
          slots.set(id, { ...group, craftingGroup, craftingProtocol: true, job: 'Protocol', locked });
        }
      }
    }
    if (group.id === 'fusion') slots.set(fusionOutput, { ...group, number: count + 1 });
    if (group.job) slots.set('protocol-' + group.id, { ...group, job: 'Protocol' });
  }
  const holders = capacities.blueprintHolders ?? 0;
  for (let number = 1; number <= holders; number++) {
    slots.set('blueprint-holder-' + number, { ...blueprints, holder: true, number });
  }
  for (const id of Object.keys(board)) {
    if (/^blueprint-\d+$/.test(id)) slots.set(id, blueprints);
    const holder = /^blueprint-holder-(\d+)$/.exec(id);
    if (holder && !slots.has(id)) {
      slots.set(id, { ...blueprints, holder: true, number: Number(holder[1]), locked: true });
    }
  }
  slots.set(nextBlueprintSlot(board), { ...blueprints, groundTarget: true });
}

configureSlots();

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

export function moveError(board, from, to) {
  if (!slots.has(from) || !slots.has(to) || !board[from] || from === to) {
    return 'Choose a different destination.';
  }
  const source = slots.get(from);
  const destination = slots.get(to);
  if (to === fusionOutput) return 'Fusion Output is reserved for newly added fusion droids.';
  if (from === fusionOutput && board[to]) return 'Move the fusion droid into an empty slot.';
  if ((destination.id === 'chip-station' && board[from].rarity === 'Iconic') ||
      (source.id === 'chip-station' && board[to]?.rarity === 'Iconic')) {
    return 'Upgrade Chip Stations accept non-Iconic droids only.';
  }
  if (destination.locked) return destination.holder ? 'That blueprint holder is locked.' : 'That slot is locked at your current rebirth.';
  if (source.locked && board[to]) return 'Move this droid into an empty slot to clear the locked slot.';
  if (source.id === 'blueprint') {
    if (destination.id === 'blueprint') return '';
    if (board[to]) return 'Choose an empty slot for this blueprint.';
  }
  if (destination.id === 'blueprint') return 'Only blueprints can go into Blueprint Inventory.';
  if (destination.job === 'Protocol' && board[from].job !== 'Protocol') {
    return 'That slot requires a ' + destination.job + ' droid.';
  }
  if (board[to] && source.job === 'Protocol' && board[to].job !== 'Protocol') {
    return 'The swap would put a droid in the wrong job slot.';
  }
  return '';
}
