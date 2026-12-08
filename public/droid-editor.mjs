import { nextChipUpgrade } from './upgrade-chips.mjs';
import { appendText } from './dom.mjs';
import { models, findModel, availableVariants, catalogDroid, kyberMultipliers } from './catalog.mjs';
import { protocolBoost } from './income.mjs';

export function createDroidEditor(roster, finishEdit) {
  const { slots } = roster;
  const editor = document.querySelector('#editor');
  const form = document.querySelector('#form');
  const formError = document.querySelector('#form-error');
  const numberFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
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
    const previous = roster.placements[editingSlot];
    if (useSavedDroid) return previous;
    const model = editorModel;
    const droid = catalogDroid(model, selectedVariant, kyberField.value);
    if (!droid) return null;
    if (!previous || previous.model !== model) return { ...droid, trait: 'Unknown' };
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
    const upgrade = nextChipUpgrade(droid);
    if (upgrade) {
      stats.push(['Next upgrade', upgrade.variant + ' · ' + numberFormat.format(upgrade.chips) + ' chips']);
    }
    for (const [label, value] of stats) {
      appendText(preview, '', label, 'dt');
      appendText(preview, '', value, 'dd');
    }
  }

  function updateVariants(preferred) {
    const choices = useSavedDroid ? [roster.placements[editingSlot].type] : editorModel ? availableVariants(editorModel) : [];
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
    const committed = useSavedDroid ? roster.placements[editingSlot]?.name : editorModel?.name;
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

  function openEditor(slot) {
    editingSlot = slot;
    const droid = roster.placements[slot];
    editorModels = droid ? models : models.filter(model => !roster.checkEntry(slot, model));
    editorModel = droid?.model;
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


  document.querySelector('#cancel').addEventListener('click', () => editor.close());
  deleteButton.addEventListener('click', () => {
    const droid = roster.placements[editingSlot];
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
    const droid = roster.placements[editingSlot];
    if (!droid || deleteConfirmation.hidden) return;

    if (!roster.remove(editingSlot)) {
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
    const existing = roster.placements[slot];
    const { error } = roster.put(slot, droid);
    if (error) {
      formError.textContent = error;
      return;
    }
    const action = existing ? ' saved.' : slots.get(slot).id === 'blueprint' ? ' blueprint added.' : ' added.';
    finishEdit(droid.name + action, slot);
  });

  return openEditor;
}
