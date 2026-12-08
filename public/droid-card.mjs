import { appendText } from './dom.mjs';

const numberFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const jobLabels = { Astromech: 'Astro', Protocol: 'Proto' };

function slotButton(slot) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'slot';
  button.dataset.slot = slot.key;
  if (slot.craftingGroup) button.classList.add(slot.craftingGroup);
  if (slot.locked) button.classList.add('locked-slot');
  if (slot.output) button.classList.add('fusion-output');
  if (slot.incomeProtocol) button.classList.add('protocol');
  return button;
}

function slotFrame(slot, button) {
  const frame = document.createElement('div');
  frame.className = 'slot-card';
  if (slot.craftingGroup) {
    frame.dataset.craftingGroup = slot.craftingGroup;
    frame.dataset.craftingRow = slot.craftingProtocol ? 'protocol' : 'station';
  }
  frame.append(button);
  return frame;
}

export function renderEmptySlot(slot, label) {
  const button = slotButton(slot);
  button.classList.add('empty');
  const content = document.createElement('span');
  content.className = 'slot-content';
  appendText(content, 'slot-label', label);
  if (!slot.groundTarget) appendText(content, 'detail', 'Empty');
  button.append(content);
  return slotFrame(slot, button);
}

export class DroidCard {
  constructor(droid, slot, view) {
    this.droid = droid;
    this.button = slotButton(slot);
    this.element = slotFrame(slot, this.button);
    const card = this.button;
    card.classList.add('movable');
    card.dataset.droidId = droid.id;
    card.dataset.variant = droid.type.toLowerCase();
    card.dataset.job = droid.job.toLowerCase();
    if (droid.kyberColor) card.dataset.kyberColor = droid.kyberColor.toLowerCase();
    card.setAttribute('aria-label', droid.name + ', ' + view.label);
    this.setSelected(view.selected);
    this.renderDetails(view);
    this.renderBadges(view);
  }

  setSelected(selected) {
    this.button.classList.toggle('selected', selected);
    this.button.setAttribute('aria-pressed', String(selected));
  }

  renderDetails({ lockedLabel, income, protocolCredits }) {
    const { droid } = this;
    const content = document.createElement('span');
    content.className = 'slot-content';
    if (lockedLabel) appendText(content, 'slot-label', lockedLabel);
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
    const jobLabel = jobLabels[droid.job] ?? droid.job;
    appendText(details, 'droid-job', jobLabel);
    content.append(details);
    if (income) appendText(content, 'income', income);
    if (protocolCredits) appendText(content, 'detail', protocolCredits);
    if (droid.perk) appendText(content, 'detail', droid.perk);
    const trait = droid.trait?.trim();
    if (trait && !/^(unknown|none)$/i.test(trait)) appendText(content, 'detail', 'Trait: ' + trait);
    this.button.append(content);
  }

  renderBadges({ qualifies, upgrade, replace, recommendation }) {
    const { button: card, element: wrapper } = this;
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
    if (replace || recommendation) {
      if (recommendation) {
        card.classList.add('replacement-upgrade');
        const note = (recommendation.needsCraft ? 'Craft, then replace ' : 'Replace ') + recommendation.name + ' for +' + numberFormat.format(recommendation.gain) + ' group credits/s';
        card.title = card.title ? card.title + '. ' + note : note;
      }
      card.classList.add('replace-candidate');
      const corner = document.createElement('span');
      corner.className = 'corner-badge';
      appendText(corner, 'corner-badge-label', recommendation ? 'Swap In' : 'Replace');
      card.append(corner);
    }
  }
}
