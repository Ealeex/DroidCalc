import { findModel } from './catalog.mjs';
import { Droid } from './droid.mjs';
import { configureSlots, moveError, fusionOutput } from './rules.mjs';

function hydratePlacements(records) {
  return Object.fromEntries(Object.entries(records)
    .filter(([, record]) => record && typeof record === 'object')
    .map(([key, record]) => [key, new Droid(record, record.id ?? 'legacy:' + key)]));
}

export class Board {
  constructor(records, persist) {
    this.persist = persist;
    this.placements = Object.freeze(hydratePlacements(records));
    this.slots = new Map();
    this.configure();
  }

  configure(capacities = this.capacities ?? {}) {
    this.capacities = capacities;
    configureSlots(this.slots, capacities, this.placements);
  }

  commit(next) {
    if (!this.persist(next)) return false;
    this.placements = Object.freeze(next);
    this.configure();
    return true;
  }

  checkMove(from, to) {
    return moveError(this.slots, from, to);
  }

  move(from, to) {
    const error = this.checkMove(from, to);
    if (error) return { error };

    const source = this.slots.get(from);
    const destination = this.slots.get(to);
    const droid = source.droid;
    const swapped = destination.droid;
    const startedCrafting = source.id === 'blueprint' && destination.id === 'crafting' && !destination.craftingProtocol;
    const next = { ...this.placements, [to]: droid };
    if (swapped) next[from] = swapped;
    else delete next[from];
    if (!this.commit(next)) return { error: 'The move could not be saved.' };
    return { droid, swapped, startedCrafting };
  }

  checkEntry(id, droid) {
    const slot = this.slots.get(id);
    const editing = Boolean(slot?.droid);
    if (!slot || (!editing && slot.locked)) return 'That slot is unavailable.';
    if (!editing && id === fusionOutput && !findModel(droid.name)?.fusionOnly) {
      return 'Fusion Output accepts fusion-only droids.';
    }
    if (slot.id === 'chip-station' && droid.rarity === 'Iconic') {
      return 'Upgrade Chip Stations accept non-Iconic droids only.';
    }
    if (slot.job === 'Protocol' && droid.job !== 'Protocol') {
      return 'That slot requires a Protocol droid.';
    }
    return '';
  }

  put(key, record) {
    const error = this.checkEntry(key, record);
    if (error) return { error };
    const existing = this.placements[key];
    const droid = existing ? existing.withChanges(record) : new Droid(record);
    if (!this.commit({ ...this.placements, [key]: droid })) return { error: 'The droid could not be saved.' };
    return { droid };
  }

  remove(key) {
    const next = { ...this.placements };
    delete next[key];
    return this.commit(next);
  }

  replaceRoster(records) {
    return this.commit(hydratePlacements(records));
  }

  clear() {
    return this.commit({});
  }
}
