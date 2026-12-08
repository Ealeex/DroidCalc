for (const dialog of document.querySelectorAll('dialog')) {
  let startedOutside = false;
  const isBackdrop = event => {
    if (event.target !== dialog) return false;
    const { left, top, right, bottom } = dialog.getBoundingClientRect();
    return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
  };
  dialog.addEventListener('pointerdown', event => {
    startedOutside = isBackdrop(event);
  });
  dialog.addEventListener('click', event => {
    if (startedOutside && isBackdrop(event)) dialog.close();
    startedOutside = false;
  });
}
