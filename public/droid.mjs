import { findModel } from './catalog.mjs';

function newDroidId() {
  // getRandomValues also works when DroidCalc is served over plain HTTP on the LAN.
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), value => value.toString(16).padStart(8, '0')).join('');
}

export class Droid {
  constructor(record, id = record.id ?? newDroidId()) {
    Object.assign(this, record);
    this.id = id;
  }

  get model() {
    return findModel(this.name);
  }

  withChanges(changes) {
    return new Droid(changes, this.id);
  }
}

export class Slot {
  constructor(key, definition, droid) {
    Object.assign(this, definition);
    this.key = key;
    this.droid = droid;
  }

  displayLabel(selected) {
    if (this.groundTarget) return selected ? 'Move to ground' : 'Add blueprint';
    return this.slotLabel ?? (this.slotPrefix ?? this.label) + ' ' + this.number;
  }
}
