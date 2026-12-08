export function bindBoardDrag(boardElement, { checkMove, move, cancelCardClick, sellPanel, sell }) {
  let drag;
  let suppressDragClick = false;

  function dragDestination() {
    const hit = document.elementFromPoint(drag.x, drag.y);
    if (hit && sellPanel.contains(hit)) return sellPanel;
    const slot = hit?.closest('.slot');
    return slot && boardElement.contains(slot) ? slot : null;
  }

  function updateDragTarget() {
    const destination = dragDestination();
    if (drag.target !== destination) drag.target?.classList.remove('target');
    drag.target = destination;
    destination?.classList.toggle('target', destination === sellPanel || !checkMove(drag.from, destination.dataset.slot));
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
    const { from, card, wrapper, placeholder, target, frame } = drag;
    const destination = drop && placeholder ? dragDestination() : null;
    drag = undefined;
    if (!placeholder) return;
    suppressDragClick = true;
    cancelAnimationFrame(frame);
    target?.classList.remove('target');
    wrapper.classList.remove('dragging-card');
    wrapper.removeAttribute('style');
    if (placeholder.isConnected) placeholder.replaceWith(wrapper);
    else wrapper.remove();
    if (destination === sellPanel) sell(from, card.dataset.droidId);
    else if (destination && from !== destination.dataset.slot) move(from, destination.dataset.slot);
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
}
