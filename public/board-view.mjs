import { appendText } from './dom.mjs';
import { DroidCard, renderEmptySlot } from './droid-card.mjs';
import { summarizeBoardIncome } from './board-income.mjs';
import { groups } from './rules.mjs';
import { rebirthCapacities, rebirthBannerSlots, rebirthUpgradeTargets } from './rebirth.mjs';
import { iconicRate, protocolBoost, protocolCraftingBonus, chipProduction } from './income.mjs';

export function createBoardView({ roster, boardElement, status, total, chipStationToggle,
  getSettings, updateSettings, getSelected, renderRebirth }) {
  const numberFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

  function renderChipStationControls(section, ids) {
    const heading = document.createElement('div');
    heading.className = 'section-heading chip-station-controls';
    const production = ids.map(id => chipProduction(roster.slots.get(id)?.droid));
    const rate = production.reduce((sum, item) => sum + item.rate, 0);
    const prefix = production.some(item => item.estimated) ? '≈' : '';
    appendText(heading, 'detail', prefix + numberFormat.format(rate * 60) + ' base chips/hour');
    const label = document.createElement('label');
    const second = document.createElement('input');
    second.type = 'checkbox';
    second.checked = Boolean(getSettings().secondChipStation);
    label.append(second, ' Second station unlocked');
    second.addEventListener('change', () => {
      if (!second.checked && roster.placements['chip-station-2']) {
        second.checked = true;
        status.textContent = 'Move the droid out of the second Chip Station first.';
        return;
      }
      if (updateSettings({ ...getSettings(), secondChipStation: second.checked })) {
        render();
        boardElement.querySelector('.chip-station-controls input').focus({ preventScroll: true });
      } else {
        second.checked = Boolean(getSettings().secondChipStation);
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
        if (!updateSettings({ ...getSettings(), [key]: next })) return;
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


  function cardIncome(slot, droid, iconicBase) {
    if (slot.id === 'chip-station') {
      const { rate, estimated } = chipProduction(droid);
      return (estimated ? '≈' : '') + numberFormat.format(rate) + ' chips/min';
    }
    if (slot.craftingProtocol) {
      return slot.locked ? '' : '+' + numberFormat.format(protocolCraftingBonus(droid)) + '% passive crafting speed';
    }
    if (slot.incomeProtocol) return '';
    const rate = slot.job ? iconicRate(droid, iconicBase) : null;
    return rate === null ? droid.income : droid.income + ' · ' + numberFormat.format(rate) + ' base/s';
  }

  function render() {
    const settings = getSettings();
    const selected = getSelected();
    const { slots, placements: board } = roster;
    const blueprintScroll = boardElement.querySelector('.blueprint-ground')?.scrollTop ?? 0;
    const blueprintHolders = settings.blueprintHolders ?? 0;
    const loungeExtras = settings.loungeExtras ?? 0;
    const companionExtras = settings.companionExtras ?? 0;
    const capacities = rebirthCapacities(settings.rebirthPath ?? 1, settings.rebirthLevel ?? 7);
    capacities.lounge += loungeExtras;
    capacities.companion = 1 + companionExtras;
    capacities['chip-station'] = settings.secondChipStation ? 2 : 1;
    capacities.blueprintHolders = blueprintHolders;
    roster.configure(capacities);
    renderRebirth();
    boardElement.replaceChildren();
    const fusionLocked = (settings.rebirthLevel ?? 7) < 3;
    const stations = document.createElement('div');
    stations.className = 'board-stations';
    const work = document.createElement('div');
    work.className = 'board-work';
    chipStationToggle.setAttribute('aria-pressed', String(Boolean(settings.showChipStation)));
    const { total: creditsPerSecondTotal, iconicBase, replacements, recommendations, groupTotals } =
      summarizeBoardIncome(roster, settings.global);

    const path = settings.rebirthPath ?? 1;
    const level = settings.rebirthLevel ?? 7;
    const upgradeTargets = rebirthUpgradeTargets(board, path, level, slots);
    const rebirthTargets = rebirthBannerSlots(board, path, level, slots);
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
        appendText(heading, 'profit', numberFormat.format(groupTotals.get(group.id)) + ' credits/s', 'strong');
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
        const slot = slots.get(id);
        const { droid } = slot;
        const label = slot.displayLabel(selected);
        let view;
        if (droid) {
          const qualifies = rebirthTargets.has(id);
          const recommendation = recommendations.get(id);
          view = new DroidCard(droid, slot, {
            label,
            selected: selected === id,
            lockedLabel: slot.locked ? (slot.holder ? 'Holder locked' : 'Locked at RB' + level) : '',
            income: cardIncome(slot, droid, iconicBase),
            protocolCredits: droid.job === 'Protocol' && !slot.craftingProtocol
              ? numberFormat.format(protocolBoost(droid)) + '× Protocol credits' : '',
            qualifies,
            upgrade: !qualifies && upgradeTargets.get(id),
            replace: id === replaceId,
            recommendation: recommendation && { ...recommendation, name: board[recommendation.target].name },
          }).element;
        } else {
          view = renderEmptySlot(slot, label);
        }
        (slot.holder ? holders : container).append(view);
      }
      if (!isBlueprintGroup) section.append(container);
      (group.job ? work : stations).append(section);
    }
    boardElement.append(stations, work);
    stations.querySelector('.blueprint-ground').scrollTop = blueprintScroll;
    document.querySelector('#combined-income').textContent = numberFormat.format(creditsPerSecondTotal) + ' total credits/s';
  }

  return render;
}
