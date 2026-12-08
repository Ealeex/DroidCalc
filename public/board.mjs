import { upcomingRebirths, rebirthCapacities, rebirthWishlist, matchRequirement, rebirthBannerSlots, rebirthUpgradeTargets, upgradeChipsRequired } from './rebirth.mjs';
import { models, findModel, availableVariants, catalogDroid, kyberMultipliers } from './catalog.mjs';
import { creditsPerSecond, iconicRate, protocolBoost, protocolCraftingBonus, chipProduction, groupIncome, lowestContributor, replacementIncomeGain, nonIconicBaseRate, effectiveGlobal, isCreditLom } from './income.mjs';
import { groups, workGroups, slots, configureSlots, placeLegacyProtocols, fusionOutput, moveError } from './rules.mjs';

const storageKey = 'droidcalc-board-v1';
const boardElement = document.querySelector('#board');
const status = document.querySelector('#status');
const total = document.querySelector('#total');
const editor = document.querySelector('#editor');
const form = document.querySelector('#form');
const formError = document.querySelector('#form-error');
let board = {};
let selected;
let drag;
let suppressDragClick = false;
let loaded = false;
try {
  board = JSON.parse(localStorage.getItem(storageKey)) || {};
  loaded = true;
} catch {
  status.textContent = 'Saved droids could not be loaded.';
}

function save(next) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
    board = next;
    return true;
  } catch {
    return false;
  }
}

function appendText(parent, className, value, tag = 'span') {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = value;
  parent.append(element);
}

const settingsKey = 'droidcalc-settings-v1';
const companionMigrationKey = 'droidcalc-lom-companion-v1';
const globalInput = document.querySelector('#global-multiplier');
const numberFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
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
const requirementList = document.querySelector('#rebirth-requirements');
const rebirthPages = document.querySelector('#rebirth-pages');
const rebirthPageLabel = document.querySelector('#rebirth-page');
const previousRebirth = document.querySelector('#rebirth-prev');
const nextRebirth = document.querySelector('#rebirth-next');
let rebirthPage = 0;
previousRebirth.addEventListener('click', () => {
  rebirthPage--;
  renderRebirth();
  if (previousRebirth.disabled) nextRebirth.focus();
});
nextRebirth.addEventListener('click', () => {
  rebirthPage++;
  renderRebirth();
  if (nextRebirth.disabled) previousRebirth.focus();
});
const rebirthUnlock = document.querySelector('#rebirth-unlock');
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
  if (!save({})) {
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



function requirementCard(title, detail, status, interactive = false) {
  const card = document.createElement(interactive ? 'button' : 'div');
  card.className = 'requirement-card';
  if (interactive) {
    card.type = 'button';
    card.setAttribute('aria-pressed', String(status === 'complete'));
  }
  const content = document.createElement('span');
  content.className = 'slot-content';
  appendText(content, '', title, 'strong');
  appendText(content, 'detail', detail);
  card.append(content);
  const ribbon = { complete: 'Complete', craft: 'Craft', upgradable: 'Upgradable' }[status];
  if (ribbon) {
    card.classList.add('requirement-' + status);
    const corner = document.createElement('span');
    corner.className = 'corner-badge';
    appendText(corner, 'corner-badge-label', ribbon);
    card.append(corner);
  }
  return card;
}

const wishlist = document.querySelector('#wishlist');
const wishlistRange = document.querySelector('#wishlist-range');
const wishlistItems = document.querySelector('#wishlist-items');
document.querySelector('#open-wishlist').addEventListener('click', () => {
  const path = settings.rebirthPath ?? 1;
  const current = settings.rebirthLevel ?? 7;
  const last = current + upcomingRebirths(path, current).length;
  wishlistRange.textContent = last === current ? 'Path ' + path :
    'Path ' + path + ' · ' + (last === current + 1 ? 'RB' + last : 'RB' + (current + 1) + '–' + last);
  wishlistItems.replaceChildren();
  const items = rebirthWishlist(board, path, current);
  if (!items.length) {
    appendText(wishlistItems, '', last === current ? 'No upcoming rebirths on this path.' : 'You already own the droids needed in this range. Some may need upgrades.', 'p');
  }
  const nextCards = document.createElement('div');
  nextCards.className = 'wishlist-cards';
  const laterCards = document.createElement('div');
  laterCards.className = 'wishlist-cards';
  for (const item of items) {
    const model = findModel(item.name);
    const byVariant = new Map();
    for (const requirement of item.requirements) {
      const variants = byVariant.get(requirement.minimum) ?? [];
      variants.push(requirement);
      byVariant.set(requirement.minimum, variants);
    }
    for (const [variant, requirements] of byVariant) {
      const card = document.createElement('article');
      card.className = 'slot wishlist-card';
      card.dataset.variant = variant.toLowerCase();
      appendText(card, 'slot-label', variant + ' minimum');
      appendText(card, 'droid-name', model?.name ?? item.name, 'strong');
      if (model) {
        const details = document.createElement('span');
        details.className = 'detail';
        const rarity = document.createElement('span');
        rarity.className = 'rarity';
        rarity.dataset.rarity = model.rarity.toLowerCase();
        rarity.textContent = model.rarity;
        details.append(rarity, ' · ' + model.job);
        card.append(details);
      }
      appendText(card, 'detail', requirements.map(req => 'RB' + req.level).join(' · '));
      if (requirements.some(req => req.needsColorCheck)) {
        appendText(card, 'detail', 'Check existing Kyber in game');
      }
      const group = requirements.some(req => req.level === current + 1) ? nextCards : laterCards;
      group.append(card);
    }
  }
  if (nextCards.childElementCount || laterCards.childElementCount) {
    appendText(wishlistItems, 'wishlist-group-heading', 'Next rebirth · RB' + (current + 1), 'h3');
    if (nextCards.childElementCount) wishlistItems.append(nextCards);
    else appendText(wishlistItems, 'detail', 'You already own the droids for the next rebirth. Some may need upgrades.', 'p');
  }
  if (laterCards.childElementCount) {
    appendText(wishlistItems, 'wishlist-group-heading', 'Later rebirths', 'h3');
    wishlistItems.append(laterCards);
  }
  wishlist.showModal();
});


function renderRebirth() {
  const path = settings.rebirthPath ?? 1;
  const current = settings.rebirthLevel ?? 7;
  const upcoming = upcomingRebirths(path, current);
  const selection = path + ':' + current;
  if (requirementList.dataset.selection !== selection) rebirthPage = 0;
  requirementList.dataset.selection = selection;
  requirementList.replaceChildren();
  rebirthPage = Math.max(0, Math.min(rebirthPage, upcoming.length - 1));
  rebirthPages.hidden = upcoming.length === 0;
  previousRebirth.disabled = rebirthPage === 0;
  nextRebirth.disabled = rebirthPage >= upcoming.length - 1;
  if (!upcoming.length) {
    rebirthPageLabel.textContent = '';
    rebirthUnlock.textContent = 'No further rebirth listed for this path.';
    return;
  }

  const [credits, unlock, droids] = upcoming[rebirthPage];
  const level = current + rebirthPage + 1;
  const key = path + ':' + level;
  rebirthPageLabel.textContent = 'RB' + level;
  rebirthUnlock.textContent = unlock === 'NONE' ? '' : 'Unlocks ' + unlock.toLowerCase();
  const cards = document.createElement('div');
  cards.className = 'rebirth-step-cards';
  const paid = Boolean(settings.rebirthCredits?.[key]);
  const money = requirementCard(credits + ' credits', paid ? 'Ready' : 'Mark ready', paid ? 'complete' : undefined, true);
  money.addEventListener('click', () => {
    const rebirthCredits = { ...settings.rebirthCredits, [key]: !paid };
    if (updateSettings({ ...settings, rebirthCredits })) {
      renderRebirth();
      requirementList.querySelector('button').focus({ preventScroll: true });
    }
  });
  cards.append(money);
  for (const [name, minimum] of droids) {
    const { matched, inventory, needsCraft, needsColorCheck, upgrade } = matchRequirement(board, name, minimum, level);
    let detail = 'Missing';
    if (matched) {
      const label = { blueprint: 'Blueprint', fusion: 'In Fusion', crafting: 'In Crafting' }[inventory] ?? 'Owned';
      detail = label + ': ' + matched.type;
    }
    else if (needsColorCheck) detail = 'Check Kyber color in game';
    else if (upgrade) {
      const chips = upgradeChipsRequired(upgrade, minimum);
      detail = 'From ' + upgrade.type;
      if (chips !== null) detail += ' · ' + numberFormat.format(chips) + ' chips';
    }
    let status;
    if (matched) status = needsCraft ? 'craft' : 'complete';
    else if (upgrade && !needsColorCheck) status = 'upgradable';
    cards.append(requirementCard(minimum + ' ' + name, detail, status));
  }
  requirementList.append(cards);
}


const chipStationToggle = document.querySelector('#toggle-chip-station');
chipStationToggle.addEventListener('click', () => {
  if (updateSettings({ ...settings, showChipStation: !settings.showChipStation })) render();
});

function renderChipStationControls(section, ids) {
  const heading = document.createElement('div');
  heading.className = 'section-heading chip-station-controls';
  const production = ids.map(id => chipProduction(board[id]));
  const rate = production.reduce((sum, item) => sum + item.rate, 0);
  const prefix = production.some(item => item.estimated) ? '≈' : '';
  appendText(heading, 'detail', prefix + numberFormat.format(rate * 60) + ' base chips/hour');
  const label = document.createElement('label');
  const second = document.createElement('input');
  second.type = 'checkbox';
  second.checked = Boolean(settings.secondChipStation);
  label.append(second, ' Second station unlocked');
  second.addEventListener('change', () => {
    if (!second.checked && board['chip-station-2']) {
      second.checked = true;
      status.textContent = 'Move the droid out of the second Chip Station first.';
      return;
    }
    if (updateSettings({ ...settings, secondChipStation: second.checked })) {
      render();
      boardElement.querySelector('.chip-station-controls input').focus({ preventScroll: true });
    } else {
      second.checked = Boolean(settings.secondChipStation);
    }
  });
  heading.append(label);
  section.append(heading);
}


function renderCapacityControl(heading, group, countLabel, key, extras, maximum = Infinity) {
  const controls = document.createElement('div');
  controls.className = 'slot-count-controls';
  for (const adjustment of [-1, 0, 1]) {
    if (adjustment === 0) {
      appendText(controls, 'count', countLabel);
      continue;
    }
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.capacityGroup = group;
    button.dataset.adjustment = adjustment;
    button.textContent = adjustment < 0 ? '−' : '+';
    button.setAttribute('aria-label', (adjustment < 0 ? 'Remove one extra ' : 'Add one ') + group + ' slot');
    const next = extras + adjustment;
    button.disabled = next < 0 || next > maximum;
    button.addEventListener('click', () => {
      if (!updateSettings({ ...settings, [key]: next })) return;
      render();
      const selector = '[data-capacity-group="' + group + '"]';
      const target = boardElement.querySelector(selector + '[data-adjustment="' + adjustment + '"]:enabled') ??
        boardElement.querySelector(selector + ':enabled');
      target?.focus({ preventScroll: true });
    });
    controls.append(button);
  }
  heading.append(controls);
}


function render() {
  const blueprintScroll = boardElement.querySelector('.blueprint-ground')?.scrollTop ?? 0;
  const blueprintHolders = settings.blueprintHolders ?? 0;
  const loungeExtras = settings.loungeExtras ?? 0;
  const companionExtras = settings.companionExtras ?? 0;
  const capacities = rebirthCapacities(settings.rebirthPath ?? 1, settings.rebirthLevel ?? 7);
  capacities.lounge += loungeExtras;
  capacities.companion = 1 + companionExtras;
  capacities['chip-station'] = settings.secondChipStation ? 2 : 1;
  capacities.blueprintHolders = blueprintHolders;
  configureSlots(capacities, board);
  renderRebirth();
  boardElement.replaceChildren();
  const fusionLocked = (settings.rebirthLevel ?? 7) < 3;
  const stations = document.createElement('div');
  stations.className = 'board-stations';
  const work = document.createElement('div');
  work.className = 'board-work';
  chipStationToggle.setAttribute('aria-pressed', String(Boolean(settings.showChipStation)));
  const companions = [...slots]
    .filter(([id, slot]) => slot.id === 'companion' && !slot.locked && board[id])
    .map(([id]) => board[id]);
  const global = effectiveGlobal(settings.global, ...companions);
  let creditsPerSecondTotal = 0;
  const iconicBase = [...slots].reduce((sum, [id, slot]) => {
    const droid = board[id];
    if (slot.locked || !slot.job || slot.job === 'Protocol') return sum;
    return sum + nonIconicBaseRate(droid);
  }, 0);
  const replacements = new Map();
  const recommendations = new Map();
  const replacementSources = new Set(['lounge', 'fusion', 'blueprint']);
  const stored = [...slots].filter(([id, slot]) => board[id] && replacementSources.has(slot.id));
  for (const group of workGroups) {
    const protocolId = 'protocol-' + group.id;
    const occupied = new Map([...slots]
      .filter(([id, slot]) => slot.id === group.id && !slot.locked && board[id])
      .map(([id]) => [id, board[id]]));
    const target = lowestContributor(occupied, protocolId, global, iconicBase, group.job);
    if (!target) continue;
    replacements.set(group.id, target);
    for (const [id, slot] of stored) {
      const needsCraft = slot.id === 'blueprint';
      if (!needsCraft && moveError(board, id, target)) continue;
      const gain = replacementIncomeGain(occupied, target, board[id], protocolId, global, iconicBase, group.job);
      if (gain > (recommendations.get(id)?.gain ?? 0) + 1e-6) {
        recommendations.set(id, { gain, target, needsCraft });
      }
    }
  }

  const path = settings.rebirthPath ?? 1;
  const level = settings.rebirthLevel ?? 7;
  const upgradeTargets = rebirthUpgradeTargets(board, path, level);
  const rebirthTargets = rebirthBannerSlots(board, path, level);
  const blueprintCount = [...slots].filter(([id, slot]) => slot.id === 'blueprint' && board[id]).length;
  const count = Object.keys(board).length - blueprintCount;
  total.textContent = count + (count === 1 ? ' droid' : ' droids') +
    (blueprintCount ? ' · ' + blueprintCount + (blueprintCount === 1 ? ' blueprint' : ' blueprints') : '');
  for (const group of groups) {
    if (fusionLocked && group.id === 'fusion') continue;
    const isChipStation = group.id === 'chip-station';
    if (isChipStation && !settings.showChipStation) continue;
    const section = document.createElement('section');
    section.className = group.id;
    const heading = document.createElement('div');
    heading.className = 'section-heading';
    appendText(heading, '', group.label, 'h3');
    const protocolId = group.job ? 'protocol-' + group.id : undefined;
    const ids = [...slots.keys()].filter(id => slots.get(id).id === group.id && id !== protocolId);
    const isBlueprintGroup = group.id === 'blueprint';
    const unlockedIds = ids.filter(id => !slots.get(id).locked);
    const occupiedCount = unlockedIds.filter(id => board[id]).length;
    if (protocolId) {
      const protocol = board[protocolId];
      const boost = protocol ? protocolBoost(protocol) : 1;
      const droids = unlockedIds.map(id => board[id]).filter(Boolean);
      const income = groupIncome(droids, global, boost, iconicBase, group.job);
      creditsPerSecondTotal += income.total;
      appendText(heading, 'profit', numberFormat.format(income.total) + ' credits/s', 'strong');
    }
    const countLabel = isBlueprintGroup ? String(occupiedCount) : occupiedCount + ' / ' + unlockedIds.length;
    if (isBlueprintGroup) {
      const used = unlockedIds.filter(id => slots.get(id).holder && board[id]).length;
      renderCapacityControl(heading, 'Blueprint holder', used + ' / ' + blueprintHolders, 'blueprintHolders', blueprintHolders);
    } else if (group.id === 'lounge') {
      renderCapacityControl(heading, group.label, countLabel, 'loungeExtras', loungeExtras);
    } else if (group.id === 'companion') {
      renderCapacityControl(heading, group.label, countLabel, 'companionExtras', companionExtras, 1);
    } else {
      appendText(heading, 'count', countLabel);
    }
    section.append(heading);
    if (isChipStation) renderChipStationControls(section, unlockedIds);

    const container = document.createElement('div');
    container.className = 'slots';
    let holders;
    if (isBlueprintGroup) {
      const areas = document.createElement('div');
      areas.className = 'blueprint-areas';
      const holderCount = ids.filter(id => slots.get(id).holder).length;
      if (holderCount) {
        const holderArea = document.createElement('div');
        holderArea.className = 'blueprint-holder-area';
        holderArea.style.setProperty('--holder-count', holderCount);
        holders = document.createElement('div');
        holders.className = 'slots blueprint-holders';
        holderArea.setAttribute('role', 'group');
        holderArea.setAttribute('aria-label', 'Blueprint holders');
        holderArea.append(holders);
        areas.append(holderArea);
      }
      const groundArea = document.createElement('div');
      groundArea.className = 'blueprint-ground-area';
      container.classList.add('blueprint-ground');
      groundArea.setAttribute('role', 'group');
      groundArea.setAttribute('aria-label', 'Blueprints on the ground');
      groundArea.append(container);
      areas.append(groundArea);
      section.append(areas);
    }
    const cardIds = protocolId ? [...ids, protocolId] : ids;
    const replaceId = replacements.get(group.id);
    for (const id of cardIds) {
      const droid = board[id];
      const card = document.createElement('button');
      card.type = 'button';
      card.className = droid ? 'slot' : 'slot empty';
      card.dataset.slot = id;
      card.classList.toggle('movable', Boolean(droid));
      if (droid) card.dataset.variant = droid.type.toLowerCase();
      if (droid?.kyberColor) card.dataset.kyberColor = droid.kyberColor.toLowerCase();
      if (droid) card.setAttribute('aria-pressed', String(selected === id));
      card.classList.toggle('selected', selected === id);
      const { number, locked, craftingGroup, craftingProtocol, holder, groundTarget } = slots.get(id);
      const craftingLabel = craftingGroup && workGroups.find(workGroup => workGroup.id === craftingGroup).label;
      if (craftingGroup) card.classList.add(craftingGroup);
      if (locked) card.classList.add('locked-slot');
      if (id === fusionOutput) card.classList.add('fusion-output');
      if (id === protocolId) card.classList.add('protocol');
      const content = document.createElement('span');
      content.className = 'slot-content';
      card.append(content);
      const slotLabel = craftingLabel ? craftingLabel + ' Crafting' + (craftingProtocol ? ' Protocol' : '') : id === fusionOutput ? 'Fusion Output' : isChipStation ? 'Station ' + number : isBlueprintGroup ? (holder ? 'Holder ' + number : groundTarget ? (selected ? 'Move to ground' : 'Add blueprint') : 'Blueprint') : id === protocolId ? group.label + ' Protocol' : group.id === 'companion' && ids.length === 1 ? group.label : group.label + ' ' + number;
      if (!droid) appendText(content, 'slot-label', slotLabel);
      if (droid) {
        card.dataset.job = droid.job.toLowerCase();
        card.setAttribute('aria-label', droid.name + ', ' + slotLabel);
        if (locked) appendText(content, 'slot-label', holder ? 'Holder locked' : 'Locked at RB' + (settings.rebirthLevel ?? 7));
        appendText(content, 'droid-name', droid.name, 'strong');
        const details = document.createElement('span');
        details.className = 'detail';
        const variant = droid.kyberColor ? droid.kyberColor + ' Kyber' : droid.type;
        details.append(variant + ' · ');
        const rarity = document.createElement('span');
        rarity.className = 'rarity';
        rarity.dataset.rarity = droid.rarity.toLowerCase();
        rarity.textContent = droid.rarity;
        details.append(rarity, ' · ');
        const jobLabel = { Astromech: 'Astro', Protocol: 'Proto' }[droid.job] ?? droid.job;
        appendText(details, 'droid-job', jobLabel);
        content.append(details);
        const calculatedRate = protocolId && id !== protocolId ? iconicRate(droid, iconicBase) : null;
        const incomeLabel = calculatedRate === null
          ? droid.income
          : droid.income + ' · ' + numberFormat.format(calculatedRate) + ' base/s';
        if (isChipStation) {
          const { rate, estimated } = chipProduction(droid);
          appendText(content, 'income', (estimated ? '≈' : '') + numberFormat.format(rate) + ' chips/min');
        } else if (craftingProtocol && !locked) {
          appendText(content, 'income', '+' + numberFormat.format(protocolCraftingBonus(droid)) + '% passive crafting speed');
        } else if (id !== protocolId && !craftingProtocol) {
          appendText(content, 'income', incomeLabel);
        }
        if (droid.job === 'Protocol' && !craftingProtocol) appendText(content, 'detail', numberFormat.format(protocolBoost(droid)) + '× Protocol credits');
        if (droid.perk) appendText(content, 'detail', droid.perk);
        const trait = droid.trait?.trim();
        if (trait && !/^(unknown|none)$/i.test(trait)) appendText(content, 'detail', 'Trait: ' + trait);
      } else if (!groundTarget) {
        appendText(content, 'detail', 'Empty');
      }
      const wrapper = document.createElement('div');
      wrapper.className = 'slot-card';
      if (craftingGroup) {
        wrapper.dataset.craftingGroup = craftingGroup;
        wrapper.dataset.craftingRow = craftingProtocol ? 'protocol' : 'station';
      }
      wrapper.append(card);
      const qualifies = rebirthTargets.has(id);
      const upgrade = !qualifies && upgradeTargets.get(id);
      if (upgrade) {
        wrapper.classList.add('upgrade-candidate');
        const corner = document.createElement('span');
        corner.className = 'corner-badge corner-badge-top';
        const label = document.createElement('span');
        label.className = 'corner-badge-label';
        label.textContent = 'Upgrade';
        label.setAttribute('aria-label', 'Upgrade to ' + upgrade.variant + ' for RB' + upgrade.level);
        corner.append(label);
        card.append(corner);
        card.title = 'Upgrade to ' + upgrade.variant + ' for RB' + upgrade.level;
      } else if (qualifies) {
        wrapper.classList.add('rebirth-candidate');
        const corner = document.createElement('span');
        corner.className = 'corner-badge corner-badge-top';
        corner.title = 'Qualifies for a rebirth requirement';
        appendText(corner, 'corner-badge-label', 'Rebirth');
        card.append(corner);
      }
      const recommendation = recommendations.get(id);
      if (id === replaceId || recommendation) {
        if (recommendation) {
          card.classList.add('replacement-upgrade');
          const current = board[recommendation.target];
          const note = (recommendation.needsCraft ? 'Craft, then replace ' : 'Replace ') + current.name + ' for +' + numberFormat.format(recommendation.gain) + ' group credits/s';
          card.title = card.title ? card.title + '. ' + note : note;
        }
        card.classList.add('replace-candidate');
        const corner = document.createElement('span');
        corner.className = 'corner-badge';
        appendText(corner, 'corner-badge-label', recommendation ? 'Swap In' : 'Replace');
        card.append(corner);
      }
      (holder ? holders : container).append(wrapper);
    }
    if (!isBlueprintGroup) section.append(container);
    (group.job ? work : stations).append(section);
  }
  boardElement.append(stations, work);
  stations.querySelector('.blueprint-ground').scrollTop = blueprintScroll;
  document.querySelector('#combined-income').textContent = numberFormat.format(creditsPerSecondTotal) + ' total credits/s';
}

function move(from, to) {
  const error = moveError(board, from, to);
  if (error) {
    status.textContent = error;
    return;
  }
  const next = { ...board, [to]: board[from] };
  const swapped = board[to];
  const destination = slots.get(to);
  const startedCrafting = slots.get(from).id === 'blueprint' && destination.id === 'crafting' && !destination.craftingProtocol;
  if (swapped) next[from] = swapped;
  else delete next[from];
  if (!save(next)) {
    status.textContent = 'The move could not be saved.';
    return;
  }
  selected = undefined;
  render();
  boardElement.querySelector('[data-slot="' + to + '"]').focus({ preventScroll: true });
  status.textContent = swapped
    ? 'Swapped ' + board[to].name + ' and ' + swapped.name + '.'
    : (startedCrafting ? 'Started crafting ' : 'Moved ') + board[to].name + '.';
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
  if (!board[id]) {
    if (slots.get(id)?.locked) {
      status.textContent = 'That slot is locked.';
      return;
    }
    openEditor(id);
    return;
  }
  selected = selected ? undefined : id;
  render();
  boardElement.querySelector('[data-slot="' + id + '"]').focus({ preventScroll: true });
  status.textContent = selected ? board[selected].name + ' selected. Choose a destination.' : '';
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
  if (event.detail === 0 || !board[id]) {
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
  if (!card || !board[card.dataset.slot]) return;
  event.preventDefault();
  openEditor(card.dataset.slot);
}

boardElement.addEventListener('dblclick', editOccupiedCard);
boardElement.addEventListener('contextmenu', editOccupiedCard);


function dragDestination() {
  const slot = document.elementFromPoint(drag.x, drag.y)?.closest('.slot');
  return slot && boardElement.contains(slot) ? slot : null;
}

function updateDragTarget() {
  const destination = dragDestination();
  if (drag.target !== destination) drag.target?.classList.remove('target');
  drag.target = destination;
  destination?.classList.toggle('target', !moveError(board, drag.from, destination.dataset.slot));
}

function scrollWhileDragging() {
  if (!drag?.placeholder) return;
  const edge = 56;
  const distance = drag.y < edge ? drag.y - edge : Math.max(0, drag.y - (window.innerHeight - edge));
  if (distance) {
    window.scrollBy(0, distance / 4);
    updateDragTarget();
  }
  drag.frame = requestAnimationFrame(scrollWhileDragging);
}

boardElement.addEventListener('pointerdown', event => {
  suppressDragClick = false;
  if (event.button !== 0 || !event.isPrimary || drag) return;
  const card = event.target.closest('.slot.movable');
  if (!card) return;
  drag = {
    card,
    from: card.dataset.slot,
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
  };
});

window.addEventListener('pointermove', event => {
  if (!drag || drag.pointerId !== event.pointerId) return;
  drag.x = event.clientX;
  drag.y = event.clientY;
  if (!drag.placeholder) {
    if (Math.hypot(drag.x - drag.startX, drag.y - drag.startY) < 6) return;
    cancelCardClick();
    const wrapper = drag.card.parentElement;
    const { left, top, width, height } = wrapper.getBoundingClientRect();
    drag.offsetX = drag.startX - left;
    drag.offsetY = drag.startY - top;
    drag.placeholder = document.createElement('div');
    drag.placeholder.className = 'slot-card drag-origin';
    Object.assign(drag.placeholder.dataset, wrapper.dataset);
    const accent = getComputedStyle(drag.card).getPropertyValue('--accent');
    wrapper.before(drag.placeholder);
    document.body.append(wrapper);
    wrapper.classList.add('dragging-card');
    wrapper.style.width = width + 'px';
    wrapper.style.height = height + 'px';
    wrapper.style.setProperty('--accent', accent);
    drag.wrapper = wrapper;
    boardElement.setPointerCapture(event.pointerId);
    drag.frame = requestAnimationFrame(scrollWhileDragging);
  }
  event.preventDefault();
  drag.wrapper.style.left = drag.x - drag.offsetX + 'px';
  drag.wrapper.style.top = drag.y - drag.offsetY + 'px';
  updateDragTarget();
}, { passive: false });

function finishDrag(event, drop = false) {
  if (!drag || drag.pointerId !== event.pointerId) return;
  const { from, wrapper, placeholder, target, frame } = drag;
  const to = drop && placeholder ? dragDestination()?.dataset.slot : undefined;
  drag = undefined;
  if (!placeholder) return;
  suppressDragClick = true;
  cancelAnimationFrame(frame);
  target?.classList.remove('target');
  wrapper.classList.remove('dragging-card');
  wrapper.removeAttribute('style');
  if (placeholder.isConnected) placeholder.replaceWith(wrapper);
  else wrapper.remove();
  if (to && from !== to) move(from, to);
}

window.addEventListener('pointerup', event => {
  if (drag?.pointerId === event.pointerId) {
    drag.x = event.clientX;
    drag.y = event.clientY;
  }
  finishDrag(event, true);
});
window.addEventListener('pointercancel', finishDrag);
boardElement.addEventListener('lostpointercapture', finishDrag);
boardElement.addEventListener('click', event => {
  if (!suppressDragClick || !event.detail) return;
  suppressDragClick = false;
  event.stopImmediatePropagation();
  event.preventDefault();
}, true);

const title = document.querySelector('#editor-title');
const description = document.querySelector('#editor-description');
const submitButton = document.querySelector('#save-droid');
const deleteButton = document.querySelector('#delete-droid');
const deleteConfirmation = document.querySelector('#delete-confirmation');
const deleteMessage = document.querySelector('#delete-message');
const keepButton = document.querySelector('#keep-droid');
const confirmDeleteButton = document.querySelector('#confirm-delete');
const modelField = form.elements.namedItem('model');
const variantChips = document.querySelector('#variant-chips');
const modelSuggestions = document.querySelector('#model-suggestions');
const kyberField = form.elements.namedItem('kyberColor');
const kyberLabel = document.querySelector('#kyber-color-label');
kyberField.add(new Option('Inactive', ''));
for (const color of Object.keys(kyberMultipliers)) kyberField.add(new Option(color, color));
const preview = document.querySelector('#catalog-preview');
let editingSlot;
let editorModels = [];
let editorModel;
let useSavedDroid = false;
let selectedVariant;
let suggestions = [];
let activeSuggestion = -1;

function selectedDroid() {
  const previous = board[editingSlot];
  if (useSavedDroid) return previous;
  const model = editorModel;
  const droid = catalogDroid(model, selectedVariant, kyberField.value);
  if (!droid) return null;
  if (!previous || findModel(previous.name) !== model) return { ...droid, trait: 'Unknown' };
  if (previous.type === droid.type && (previous.kyberColor ?? '') === droid.kyberColor) return previous;
  return { ...previous, ...droid, name: previous.name, trait: previous.trait || 'Unknown' };
}

function updatePreview() {
  const showKyber = !useSavedDroid && selectedVariant === 'Kyber';
  kyberLabel.hidden = !showKyber;
  kyberField.disabled = !showKyber;
  const droid = selectedDroid();
  preview.replaceChildren();
  if (!droid) return;
  const stats = [
    ['Rarity', droid.rarity],
    ['Job', droid.job],
    ['Income', droid.income],
    ['Companion perk', droid.perk || '—'],
    ['Trait', droid.trait || 'Unknown'],
  ];
  if (droid.job === 'Protocol') stats.push(['Protocol credits', numberFormat.format(protocolBoost(droid)) + '×']);
  for (const [label, value] of stats) {
    appendText(preview, '', label, 'dt');
    appendText(preview, '', value, 'dd');
  }
}

function updateVariants(preferred) {
  const choices = useSavedDroid ? [board[editingSlot].type] : editorModel ? availableVariants(editorModel) : [];
  selectedVariant = choices.includes(preferred) ? preferred : choices[0];
  variantChips.replaceChildren();
  for (const type of choices) {
    const label = document.createElement('label');
    label.className = 'variant-chip';
    label.dataset.variant = type.toLowerCase();
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'type';
    radio.value = type;
    radio.checked = type === selectedVariant;
    label.append(radio, type);
    variantChips.append(label);
  }
  updatePreview();
}

function positionSuggestions() {
  if (modelSuggestions.hidden) return;
  const { left, bottom, width } = modelField.getBoundingClientRect();
  modelSuggestions.style.left = left + window.scrollX + 'px';
  modelSuggestions.style.top = bottom + window.scrollY + 4 + 'px';
  modelSuggestions.style.width = width + 'px';
  modelSuggestions.style.maxHeight = 'min(11rem, ' + Math.max(0, window.innerHeight - bottom - 12) + 'px)';
}

function closeSuggestions() {
  modelSuggestions.hidePopover();
  modelSuggestions.hidden = true;
  modelField.setAttribute('aria-expanded', 'false');
  modelField.removeAttribute('aria-activedescendant');
  activeSuggestion = -1;
}

function showSuggestions() {
  const query = modelField.value.toLowerCase().replace(/[^a-z0-9]/g, '');
  suggestions = editorModels.filter(model => model.name.toLowerCase().replace(/[^a-z0-9]/g, '').includes(query));
  modelSuggestions.replaceChildren();
  activeSuggestion = -1;
  modelField.removeAttribute('aria-activedescendant');
  for (const [index, model] of suggestions.entries()) {
    const option = document.createElement('div');
    option.id = 'model-suggestion-' + index;
    option.setAttribute('role', 'option');
    option.setAttribute('aria-selected', 'false');
    option.textContent = model.name + (model.fusionOnly ? ' (Fusion only)' : '');
    option.addEventListener('pointerdown', event => event.preventDefault());
    option.addEventListener('click', () => chooseModel(model));
    modelSuggestions.append(option);
  }
  if (!suggestions.length) {
    closeSuggestions();
    return;
  }
  modelSuggestions.hidden = false;
  positionSuggestions();
  if (!modelSuggestions.matches(':popover-open')) modelSuggestions.showPopover();
  modelField.setAttribute('aria-expanded', 'true');
}

function chooseModel(model) {
  editorModel = model;
  useSavedDroid = false;
  modelField.value = model.name;
  modelField.setCustomValidity('');
  updateVariants(selectedVariant);
  closeSuggestions();
}

function typedModel() {
  const exact = findModel(modelField.value);
  return editorModels.includes(exact) ? exact : undefined;
}

function modelTextChanged() {
  const committed = useSavedDroid ? board[editingSlot]?.name : editorModel?.name;
  return modelField.value !== (committed ?? '');
}

modelField.addEventListener('input', () => {
  const valid = !modelTextChanged() || typedModel() || !modelField.value;
  modelField.setCustomValidity(valid ? '' : 'Choose a droid from the suggestions.');
  showSuggestions();
});

modelField.addEventListener('click', showSuggestions);
modelField.addEventListener('blur', () => {
  const exact = typedModel();
  if (exact && modelTextChanged()) chooseModel(exact);
  else closeSuggestions();
});
editor.addEventListener('close', closeSuggestions);
window.addEventListener('resize', positionSuggestions);
window.addEventListener('scroll', positionSuggestions, true);
modelField.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !modelSuggestions.hidden) {
    event.preventDefault();
    closeSuggestions();
    return;
  }
  if (event.key === 'Enter') {
    const exact = modelTextChanged() ? typedModel() : undefined;
    const option = modelSuggestions.hidden ? undefined : suggestions[activeSuggestion] ??
      (suggestions.length === 1 ? suggestions[0] : undefined);
    if (option || exact) {
      event.preventDefault();
      chooseModel(option ?? exact);
    }
    return;
  }
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  if (modelSuggestions.hidden) showSuggestions();
  if (!suggestions.length) return;
  event.preventDefault();
  modelSuggestions.children[activeSuggestion]?.setAttribute('aria-selected', 'false');
  const direction = event.key === 'ArrowDown' ? 1 : -1;
  activeSuggestion = activeSuggestion < 0 ? (direction > 0 ? 0 : suggestions.length - 1) :
    (activeSuggestion + direction + suggestions.length) % suggestions.length;
  const option = modelSuggestions.children[activeSuggestion];
  option.setAttribute('aria-selected', 'true');
  modelField.setAttribute('aria-activedescendant', option.id);
  option.scrollIntoView({ block: 'nearest' });
});

variantChips.addEventListener('change', event => {
  selectedVariant = event.target.value;
  updatePreview();
});
kyberField.addEventListener('change', updatePreview);

function slotEntryError(id, droid, editing = false) {
  const slot = slots.get(id);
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

function openEditor(slot) {
  cancelCardClick();
  editingSlot = slot;
  const droid = board[slot];
  editorModels = droid ? models : models.filter(model => !slotEntryError(slot, model));
  editorModel = droid ? findModel(droid.name) : undefined;
  useSavedDroid = Boolean(droid && (!editorModel || !availableVariants(editorModel).includes(droid.type)));
  modelField.value = useSavedDroid ? droid.name : editorModel?.name ?? '';
  modelField.setCustomValidity('');
  closeSuggestions();
  kyberField.value = droid?.kyberColor ?? '';
  updateVariants(droid?.type);
  const entryType = slots.get(slot)?.id === 'blueprint' ? 'blueprint' : 'droid';
  title.textContent = (droid ? 'Edit ' : 'Add ') + entryType;
  description.textContent = droid
    ? 'Change the model or variant to apply its catalog stats.'
    : 'Choose a model and variant for this slot.';
  submitButton.textContent = droid ? 'Save changes' : 'Add ' + entryType;
  deleteButton.hidden = !droid;
  deleteConfirmation.hidden = true;
  submitButton.disabled = false;
  formError.textContent = '';
  editor.showModal();
  modelField.focus();
}


function finishEdit(message, slot) {
  editor.close();
  selected = undefined;
  render();
  const destination = boardElement.querySelector('[data-slot="' + slot + '"]');
  destination?.focus({ preventScroll: !slot.startsWith('blueprint-') });
  status.textContent = message;
}

document.querySelector('#cancel').addEventListener('click', () => editor.close());
deleteButton.addEventListener('click', () => {
  const droid = board[editingSlot];
  if (!droid) return;
  deleteMessage.textContent = 'Delete ' + droid.name + ' from your roster?';
  formError.textContent = '';
  deleteConfirmation.hidden = false;
  deleteButton.hidden = true;
  submitButton.disabled = true;
  keepButton.focus();
});

keepButton.addEventListener('click', () => {
  deleteConfirmation.hidden = true;
  deleteButton.hidden = false;
  submitButton.disabled = false;
  formError.textContent = '';
  deleteButton.focus();
});

confirmDeleteButton.addEventListener('click', () => {
  const droid = board[editingSlot];
  if (!droid || deleteConfirmation.hidden) return;

  const next = { ...board };
  delete next[editingSlot];
  if (!save(next)) {
    formError.textContent = 'The droid could not be deleted.';
    return;
  }
  finishEdit(droid.name + ' deleted.', editingSlot);
});

form.addEventListener('submit', event => {
  event.preventDefault();
  if (!deleteConfirmation.hidden) return;


  const droid = selectedDroid();
  if (!droid) {
    formError.textContent = 'Choose a droid model and variant from the catalog.';
    return;
  }
  const slot = editingSlot;
  const existing = board[slot];
  const error = slotEntryError(slot, droid, Boolean(existing));
  if (error) {
    formError.textContent = error;
    return;
  }

  if (!save({ ...board, [slot]: droid })) {
    formError.textContent = 'The droid could not be saved.';
    return;
  }
  const action = existing ? ' saved.' : slots.get(slot).id === 'blueprint' ? ' blueprint added.' : ' added.';
  finishEdit(droid.name + action, slot);
});


if (loaded) {
  if (board['protocol-1'] || board['protocol-2']) {
    const migrated = placeLegacyProtocols(board);
    if (!save(migrated)) board = migrated;
  }
  try {
    if (!localStorage.getItem(companionMigrationKey)) {
      const lomSlot = [...slots.keys()].find(id => id.startsWith('protocol-') && isCreditLom(board[id]));
      if (lomSlot && !board['companion-1']) {
        const next = { ...board, 'companion-1': board[lomSlot] };
        delete next[lomSlot];
        if (!save(next)) throw new Error('Save failed');
      }
      localStorage.setItem(companionMigrationKey, 'done');
    }
  } catch {
    status.textContent = 'LOM’s Companion assignment could not be saved.';
  }
}
render();
