import { upgradeChipsRequired } from './upgrade-chips.mjs';
import { appendText } from './dom.mjs';
import { findModel } from './catalog.mjs';
import { upcomingRebirths, rebirthWishlist, matchRequirement } from './rebirth.mjs';

export function createRebirthView(roster, getSettings, updateSettings) {
  const numberFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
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
    const settings = getSettings();
    const path = settings.rebirthPath ?? 1;
    const current = settings.rebirthLevel ?? 7;
    const last = current + upcomingRebirths(path, current).length;
    wishlistRange.textContent = last === current ? 'Path ' + path :
      'Path ' + path + ' · ' + (last === current + 1 ? 'RB' + last : 'RB' + (current + 1) + '–' + last);
    wishlistItems.replaceChildren();
    const items = rebirthWishlist(roster.placements, path, current, roster.slots);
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
    const settings = getSettings();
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
      if (updateSettings({ ...getSettings(), rebirthCredits })) {
        renderRebirth();
        requirementList.querySelector('button').focus({ preventScroll: true });
      }
    });
    cards.append(money);
    for (const [name, minimum] of droids) {
      const { matched, inventory, needsCraft, needsColorCheck, upgrade } = matchRequirement(roster.placements, name, minimum, level, roster.slots);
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

  return renderRebirth;
}
