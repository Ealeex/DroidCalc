import { encodeRoster, decodeRoster } from './roster-transfer.mjs';
import { createBoardView } from './board-view.mjs';
import { createRebirthView } from './rebirth-view.mjs';
import { createDroidEditor } from './droid-editor.mjs';
import { bindBoardDrag } from './board-drag.mjs';
import { Board } from './board-model.mjs';
import { isCreditLom } from './income.mjs';
import { placeLegacyProtocols } from './rules.mjs';

const storageKey = 'droidcalc-board-v1';
const boardElement = document.querySelector('#board');
const status = document.querySelector('#status');
const total = document.querySelector('#total');
let records = {};
let selected;
let loaded = false;
try {
  records = JSON.parse(localStorage.getItem(storageKey)) || {};
  loaded = true;
} catch {
  status.textContent = 'Saved droids could not be loaded.';
}

const roster = new Board(records, next => {
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
});
const settingsKey = 'droidcalc-settings-v1';
const companionMigrationKey = 'droidcalc-lom-companion-v1';
const globalInput = document.querySelector('#global-multiplier');
let settings = { global: 8.2, winterMultiplierMigrated: true };
try {
  const stored = JSON.parse(localStorage.getItem(settingsKey));
  if (stored) {
    settings = stored;
    if (!settings.winterMultiplierMigrated) {
      const global = settings.global === 15.1 ? 8.2 : settings.global;
      settings = { ...settings, global, winterMultiplierMigrated: true };
      localStorage.setItem(settingsKey, JSON.stringify(settings));
    }
  }
} catch {
  status.textContent = 'Saved income settings could not be loaded.';
}

globalInput.value = settings.global;

function updateSettings(next) {
  try {
    localStorage.setItem(settingsKey, JSON.stringify(next));
    settings = next;
    return true;
  } catch {
    status.textContent = 'The settings could not be saved.';
    return false;
  }
}

const appearanceDialog = document.querySelector('#settings-dialog');
const appearanceForm = document.querySelector('#appearance-form');
const appearanceError = document.querySelector('#appearance-error');
const background = document.querySelector('#site-background');
const appearanceDefaults = { image: '', brightness: 100, panelTransparency: 25 };
const imageField = appearanceForm.elements.namedItem('image');
const brightnessField = appearanceForm.elements.namedItem('brightness');
const panelTransparencyField = appearanceForm.elements.namedItem('panelTransparency');

function backgroundUrl(value) {
  if (!value) return '';
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function applyAppearance() {
  const appearance = { ...appearanceDefaults, ...settings.appearance };
  const url = backgroundUrl(appearance.image);
  background.style.filter = 'brightness(' + appearance.brightness + '%)';
  document.documentElement.style.setProperty('--panel-opacity', String(1 - appearance.panelTransparency / 100));
  if (url) {
    if (background.getAttribute('src') !== url) background.src = url;
  } else {
    background.hidden = true;
    background.removeAttribute('src');
  }
}

background.addEventListener('load', () => { background.hidden = false; });
background.addEventListener('error', () => {
  background.hidden = true;
  status.textContent = 'The background image could not be loaded.';
});

function updateAppearanceValues() {
  document.querySelector('#brightness-value').value = brightnessField.value + '%';
  document.querySelector('#panel-transparency-value').value = panelTransparencyField.value + '%';
}

document.querySelector('#open-settings').addEventListener('click', () => {
  const appearance = { ...appearanceDefaults, ...settings.appearance };
  imageField.value = appearance.image;
  brightnessField.value = appearance.brightness;
  panelTransparencyField.value = appearance.panelTransparency;
  appearanceError.textContent = '';
  updateAppearanceValues();
  appearanceDialog.showModal();
});

appearanceForm.addEventListener('input', updateAppearanceValues);
document.querySelector('#cancel-settings').addEventListener('click', () => appearanceDialog.close());
appearanceForm.addEventListener('submit', event => {
  event.preventDefault();
  const image = backgroundUrl(imageField.value.trim());
  if (image === null) {
    appearanceError.textContent = 'Use a direct image URL starting with http:// or https://.';
    return;
  }
  const appearance = { image, brightness: brightnessField.valueAsNumber, panelTransparency: panelTransparencyField.valueAsNumber };
  if (!updateSettings({ ...settings, appearance })) {
    appearanceError.textContent = 'The appearance settings could not be saved.';
    return;
  }
  appearanceDialog.close();
  applyAppearance();
});

applyAppearance();


globalInput.addEventListener('change', () => {
  if (globalInput.checkValidity() && globalInput.valueAsNumber > 0) {
    updateSettings({ ...settings, global: globalInput.valueAsNumber });
  }
  globalInput.value = settings.global;
  render();
});

const rebirthLevel = document.querySelector('#rebirth-level');
const rebirthPath = document.querySelector('#rebirth-path');
for (let path = 1; path <= 6; path++) rebirthPath.add(new Option('Path ' + path, path));
rebirthLevel.value = settings.rebirthLevel ?? 7;
rebirthPath.value = settings.rebirthPath ?? 1;

function saveRebirthSelection() {
  const level = rebirthLevel.valueAsNumber;
  if (rebirthLevel.checkValidity() && Number.isInteger(level)) {
    updateSettings({ ...settings, rebirthLevel: level, rebirthPath: Number(rebirthPath.value) });
  }
  rebirthLevel.value = settings.rebirthLevel ?? 7;
  rebirthPath.value = settings.rebirthPath ?? 1;
  render();
}

rebirthLevel.addEventListener('change', saveRebirthSelection);
rebirthPath.addEventListener('change', saveRebirthSelection);

const superRebirthDialog = document.querySelector('#super-rebirth-dialog');
const superRebirthSummary = document.querySelector('#super-rebirth-summary');
const superRebirthError = document.querySelector('#super-rebirth-error');

function pathAfterSuperRebirth() {
  return (settings.rebirthPath ?? 1) % rebirthPath.options.length + 1;
}

document.querySelector('#open-super-rebirth').addEventListener('click', () => {
  superRebirthSummary.textContent = 'Clear all droids and blueprints, then start at RB0 on Path ' + pathAfterSuperRebirth() + '?';
  superRebirthError.textContent = '';
  superRebirthDialog.showModal();
});
document.querySelector('#cancel-super-rebirth').addEventListener('click', () => superRebirthDialog.close());
document.querySelector('#super-rebirth-form').addEventListener('submit', event => {
  event.preventDefault();
  const previous = settings;
  const path = pathAfterSuperRebirth();
  if (!updateSettings({ ...settings, rebirthPath: path, rebirthLevel: 0, rebirthCredits: {} })) {
    superRebirthError.textContent = 'Could not save your new rebirth progress.';
    return;
  }
  if (!roster.clear()) {
    const restored = updateSettings(previous);
    superRebirthError.textContent = restored
      ? 'Could not clear your board. Try again.'
      : 'Could not clear your board or restore your previous rebirth progress.';
    return;
  }
  cancelCardClick();
  selected = undefined;
  rebirthLevel.value = 0;
  rebirthPath.value = path;
  superRebirthDialog.close();
  render();
  status.textContent = 'Super Rebirth recorded. Path ' + path + ' · RB0.';
});



const renderRebirth = createRebirthView(roster, () => settings, updateSettings);

const chipStationToggle = document.querySelector('#toggle-chip-station');
chipStationToggle.addEventListener('click', () => {
  if (updateSettings({ ...settings, showChipStation: !settings.showChipStation })) render();
});

const render = createBoardView({
  roster, boardElement, status, total, chipStationToggle, renderRebirth, updateSettings,
  getSettings: () => settings,
  getSelected: () => selected,
});

const transferDialog = document.querySelector('#roster-transfer');
const rosterCode = document.querySelector('#roster-code');
const transferError = document.querySelector('#roster-transfer-error');

document.querySelector('#open-roster-transfer').addEventListener('click', () => {
  cancelCardClick();
  rosterCode.value = encodeRoster(roster.placements);
  transferError.textContent = '';
  transferDialog.showModal();
  rosterCode.select();
});
document.querySelector('#cancel-roster-transfer').addEventListener('click', () => transferDialog.close());
document.querySelector('#roster-transfer-form').addEventListener('submit', event => {
  event.preventDefault();
  let imported;
  try {
    imported = decodeRoster(rosterCode.value);
  } catch {
    transferError.textContent = 'Enter a valid DroidCalc roster code.';
    return;
  }
  if (!roster.replaceRoster(imported)) {
    transferError.textContent = 'The imported roster could not be saved.';
    return;
  }
  selected = undefined;
  transferDialog.close();
  render();
  status.textContent = 'Roster imported.';
});

function move(from, to) {
  const { error, droid, swapped, startedCrafting } = roster.move(from, to);
  if (error) {
    status.textContent = error;
    return;
  }
  selected = undefined;
  render();
  boardElement.querySelector('[data-slot="' + to + '"]').focus({ preventScroll: true });
  status.textContent = swapped
    ? 'Swapped ' + droid.name + ' and ' + swapped.name + '.'
    : (startedCrafting ? 'Started crafting ' : 'Moved ') + droid.name + '.';
}

let pendingCardClick;

function cancelCardClick() {
  clearTimeout(pendingCardClick?.timer);
  pendingCardClick = undefined;
}

function selectOrMove(id) {
  if (selected && selected !== id) {
    move(selected, id);
    return;
  }
  if (!roster.placements[id]) {
    if (roster.slots.get(id)?.locked) {
      status.textContent = 'That slot is locked.';
      return;
    }
    openEditor(id);
    return;
  }
  selected = selected ? undefined : id;
  render();
  boardElement.querySelector('[data-slot="' + id + '"]').focus({ preventScroll: true });
  status.textContent = selected ? roster.placements[selected].name + ' selected. Choose a destination.' : '';
}

boardElement.addEventListener('click', event => {
  const card = event.target.closest('.slot');
  if (!card || event.detail > 1) return;
  const id = card.dataset.slot;
  if (pendingCardClick) {
    const previous = pendingCardClick.id;
    cancelCardClick();
    selectOrMove(previous);
  }
  if (event.detail === 0 || !roster.placements[id]) {
    selectOrMove(id);
    return;
  }
  const timer = setTimeout(() => {
    pendingCardClick = undefined;
    selectOrMove(id);
  }, 350);
  pendingCardClick = { id, timer };
});

function editOccupiedCard(event) {
  const card = event.target.closest('.slot');
  if (!card || !roster.placements[card.dataset.slot]) return;
  event.preventDefault();
  openEditor(card.dataset.slot);
}

boardElement.addEventListener('dblclick', editOccupiedCard);
boardElement.addEventListener('contextmenu', editOccupiedCard);


function sell(from, droidId) {
  const droid = roster.slots.get(from)?.droid;
  if (!droid || droid.id !== droidId) return;
  if (!roster.remove(from)) {
    status.textContent = 'Could not remove ' + droid.name + '.';
    return;
  }
  selected = undefined;
  render();
  status.textContent = droid.name + ' sold.';
}

bindBoardDrag(boardElement, {
  sellPanel: document.querySelector('#sell-panel'),
  sell,
  checkMove: (from, to) => roster.checkMove(from, to),
  move,
  cancelCardClick,
});

const showEditor = createDroidEditor(roster, finishEdit);

function openEditor(slot) {
  cancelCardClick();
  showEditor(slot);
}

function finishEdit(message, slot) {
  document.querySelector('#editor').close();
  selected = undefined;
  render();
  const destination = boardElement.querySelector('[data-slot="' + slot + '"]');
  destination?.focus({ preventScroll: !slot.startsWith('blueprint-') });
  status.textContent = message;
}

if (loaded) {
  if (roster.placements['protocol-1'] || roster.placements['protocol-2']) {
    if (!roster.commit(placeLegacyProtocols(roster.placements))) {
      status.textContent = 'Saved Protocol assignments could not be migrated.';
    }
  }
  const { placements: board, slots } = roster;
  try {
    if (!localStorage.getItem(companionMigrationKey)) {
      const lomSlot = [...slots.keys()].find(id => id.startsWith('protocol-') && isCreditLom(board[id]));
      if (lomSlot && !board['companion-1']) {
        const next = { ...board, 'companion-1': board[lomSlot] };
        delete next[lomSlot];
        if (!roster.commit(next)) throw new Error('Save failed');
      }
      localStorage.setItem(companionMigrationKey, 'done');
    }
  } catch {
    status.textContent = 'LOM’s Companion assignment could not be saved.';
  }
}
render();
