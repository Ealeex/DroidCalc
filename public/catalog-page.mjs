import { catalogDroid, kyberMultipliers, models, rarities, variants } from './catalog.mjs';
import { blueprintPrice } from './catalog-prices.mjs';

const table = document.querySelector('.catalog-table');
const tabs = [...document.querySelectorAll('.catalog-tabs button')];
const scroll = document.querySelector('.catalog-scroll');
let category = tabs[0].dataset.category;
let selectedCell;
const incomeCells = new Map();
const kyber = document.querySelector('#catalog-kyber');
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 });

function append(parent, tag, content, className) {
  const element = document.createElement(tag);
  element.textContent = content;
  if (className) element.className = className;
  parent.append(element);
  return element;
}

for (const color of Object.keys(kyberMultipliers)) {
  kyber.add(new Option(color, color));
}

function compareModels(a, b) {
  const rarityDifference = rarities.indexOf(b.rarity) - rarities.indexOf(a.rarity);
  const priceDifference = (blueprintPrice(b, 0) ?? 0) - (blueprintPrice(a, 0) ?? 0);
  return rarityDifference || priceDifference;
}

function updateComparison() {
  const selected = incomeCells.get(selectedCell);
  for (const entry of incomeCells.values()) {
    const active = entry === selected;
    const difference = selected ? entry.income - selected.income : 0;
    entry.cell.classList.toggle('catalog-selected', active);
    entry.cell.classList.toggle('catalog-higher', difference > 0);
    entry.cell.classList.toggle('catalog-lower', difference < 0);
    entry.button.setAttribute('aria-pressed', String(active));
  }
}

function render() {
  incomeCells.clear();
  const iconic = category === 'Iconic';
  const visibleColumns = iconic ? ['Default'] : variants;
  const header = table.tHead.rows[0];
  header.replaceChildren(header.cells[0]);
  for (const variant of visibleColumns) {
    append(header, 'th', variant).scope = 'col';
  }
  kyber.closest('label').hidden = iconic;
  table.classList.toggle('catalog-iconics', iconic);
  const rows = document.createDocumentFragment();
  const visibleModels = models.filter(model => iconic
    ? model.rarity === 'Iconic'
    : model.rarity !== 'Iconic' && model.job === category);
  visibleModels.sort(compareModels);
  for (const model of visibleModels) {
    const row = append(rows, 'tr', '');
    const heading = append(row, 'th', '');
    heading.scope = 'row';
    const rarity = model.rarity.toLowerCase();
    append(heading, 'span', model.name, 'rarity').dataset.rarity = rarity;
    const detail = append(heading, 'span', '', 'catalog-detail');
    append(detail, 'span', model.rarity, 'rarity').dataset.rarity = rarity;
    if (model.fusionOnly) detail.append(' / Fusion');
    if (iconic) append(heading, 'span', model.job, 'catalog-detail');
    for (const variant of visibleColumns) {
      const cell = append(row, 'td', '');
      const droid = catalogDroid(model, variant, kyber.value);
      if (!droid) {
        cell.textContent = '—';
        cell.className = 'catalog-unavailable';
        continue;
      }
      const variantIndex = variants.indexOf(variant);
      const key = model.name + ':' + variant;
      const button = append(cell, 'button', '', 'catalog-compare');
      button.type = 'button';
      button.setAttribute('aria-label', model.name + ', ' + variant + ', ' + droid.income + (iconic ? ' per second' : ''));
      const multiplier = kyberMultipliers[droid.kyberColor] ?? 1;
      incomeCells.set(key, { cell, button, income: model.rates[variantIndex] * multiplier });
      cell.classList.add('catalog-income-cell');
      cell.addEventListener('click', () => {
        selectedCell = selectedCell === key ? undefined : key;
        updateComparison();
      });
      const price = blueprintPrice(model, variantIndex);
      const cost = model.rarity === 'Iconic' ? 'No blueprint' :
        price === null ? 'Price unavailable' : compact.format(price) + ' credits';
      append(button, 'strong', model.rarity === 'Iconic' ? droid.income + '/s' : droid.income);
      const costLine = append(button, 'span', cost, 'catalog-detail');
      if (price !== null) costLine.title = price.toLocaleString('en-US') + ' credits';
      append(button, 'span', droid.perk || 'Effect unavailable', 'catalog-detail');
      if (model.job === 'Protocol' && model.rarity !== 'Iconic') {
        append(button, 'span', droid.boost + '× station credits', 'catalog-detail');
      }
    }
  }
  table.tBodies[0].replaceChildren(rows);
  updateComparison();
}

for (const tab of tabs) {
  tab.addEventListener('click', () => {
    if (category !== tab.dataset.category) selectedCell = undefined;
    category = tab.dataset.category;
    for (const button of tabs) button.setAttribute('aria-pressed', String(button === tab));
    scroll.scrollTop = 0;
    scroll.scrollLeft = 0;
    render();
  });
}
kyber.addEventListener('change', render);
render();
