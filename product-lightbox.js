(() => {
  const sections = [...document.querySelectorAll('#products, #marble, #artificial, #gallery')];
  const imageSelector = 'img[src], img[data-full-image]';
  const lightbox = document.createElement('dialog');
  if (typeof lightbox.showModal !== 'function') return;

  lightbox.className = 'product-lightbox';
  lightbox.setAttribute('aria-label', 'Full product image viewer');
  lightbox.innerHTML = `
    <div class="product-lightbox__stage">
      <img class="product-lightbox__image" alt="" draggable="false" hidden>
      <p class="product-lightbox__message" role="status" hidden></p>
    </div>
    <button class="product-lightbox__close" type="button" aria-label="Close image viewer" autofocus>×</button>
    <div class="product-lightbox__controls">
      <button type="button" data-step="-1" aria-label="Previous image">‹</button>
      <button type="button" data-zoom="-1" aria-label="Zoom out">−</button>
      <span class="product-lightbox__count" role="status"></span>
      <button type="button" data-zoom="1" aria-label="Zoom in">+</button>
      <button type="button" data-step="1" aria-label="Next image">›</button>
    </div>`;
  document.body.append(lightbox);

  const stage = lightbox.querySelector('.product-lightbox__stage');
  const photo = stage.querySelector('img');
  const message = stage.querySelector('p');
  const count = lightbox.querySelector('.product-lightbox__count');
  const zoomOut = lightbox.querySelector('[data-zoom="-1"]');
  const zoomIn = lightbox.querySelector('[data-zoom="1"]');
  const pointers = new Map();
  const maxScale = 5;
  let images = [];
  let index = 0;
  let opener;
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;
  let backdropPress = false;

  function paint() {
    const limitX = Math.max(0, (photo.offsetWidth * scale - stage.clientWidth) / 2);
    const limitY = Math.max(0, (photo.offsetHeight * scale - stage.clientHeight) / 2);
    offsetX = Math.max(-limitX, Math.min(limitX, offsetX));
    offsetY = Math.max(-limitY, Math.min(limitY, offsetY));
    photo.style.transform = `translate(${offsetX}px, ${offsetY}px) scale(${scale})`;
    photo.toggleAttribute('data-zoomed', scale > 1);
    zoomOut.setAttribute('aria-disabled', String(photo.hidden || scale === 1));
    zoomIn.setAttribute('aria-disabled', String(photo.hidden || scale === maxScale));
  }

  function zoom(value, fromX = 0, fromY = 0, toX = fromX, toY = fromY) {
    if (photo.hidden) return;
    const next = Math.max(1, Math.min(maxScale, value));
    const ratio = next / scale;
    offsetX = toX + (offsetX - fromX) * ratio;
    offsetY = toY + (offsetY - fromY) * ratio;
    scale = next;
    paint();
  }

  function showImage(nextIndex) {
    index = (nextIndex + images.length) % images.length;
    const image = images[index];
    photo.hidden = true;
    message.hidden = false;
    message.textContent = 'Loading image…';
    photo.alt = image.alt || 'Product image';
    scale = 1;
    offsetX = offsetY = 0;
    paint();
    count.textContent = `${index + 1} / ${images.length}`;
    photo.src = image.dataset.fullImage || image.getAttribute('src');
  }

  photo.addEventListener('load', () => {
    photo.hidden = false;
    message.hidden = true;
    paint();
  });
  photo.addEventListener('error', () => {
    message.textContent = 'This image could not be loaded.';
  });

  function prepareImages(section) {
    section.querySelectorAll(imageSelector).forEach(image => {
      const link = image.closest('a[href]');
      const trigger = link || image;
      if (trigger.hasAttribute('data-product-image-trigger')) return;
      trigger.setAttribute('data-product-image-trigger', '');
      trigger.setAttribute('aria-haspopup', 'dialog');
      if (!link) {
        trigger.tabIndex = 0;
        trigger.setAttribute('role', 'button');
        trigger.setAttribute('aria-label', `View full image: ${image.alt || 'Product image'}`);
      }
    });
  }

  for (const section of sections) {
    prepareImages(section);
    const observer = new MutationObserver(() => prepareImages(section));
    observer.observe(section, {childList: true, subtree: true});
  }

  function openImage(trigger) {
    const image = trigger.matches(imageSelector) ? trigger : trigger.querySelector(imageSelector);
    images = sections.flatMap(section => [...section.querySelectorAll(imageSelector)])
      .filter(candidate => candidate.getClientRects().length && getComputedStyle(candidate).visibility !== 'hidden');
    const selected = images.indexOf(image);
    if (selected === -1) return false;
    opener = trigger;
    lightbox.querySelectorAll('[data-step]').forEach(button => { button.hidden = images.length < 2; });
    lightbox.showModal();
    showImage(selected);
    return true;
  }

  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const trigger = event.target.closest('[data-product-image-trigger]');
    if (trigger && openImage(trigger)) event.preventDefault();
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    if (!event.target.matches('img[data-product-image-trigger]')) return;
    event.preventDefault();
    if (!event.repeat) openImage(event.target);
  });

  lightbox.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button?.matches('.product-lightbox__close') || (event.target === stage && backdropPress)) lightbox.close();
    if (button?.dataset.step) showImage(index + Number(button.dataset.step));
    if (button?.dataset.zoom) zoom(scale * 1.5 ** Number(button.dataset.zoom));
  });
  lightbox.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    if (images.length > 1) showImage(index + (event.key === 'ArrowLeft' ? -1 : 1));
  });
  lightbox.addEventListener('close', () => {
    pointers.clear();
    backdropPress = false;
    photo.removeAttribute('src');
    if (opener?.isConnected) opener.focus({preventScroll: true});
  });
  window.addEventListener('resize', () => { if (lightbox.open) paint(); });

  function point(event) {
    const bounds = stage.getBoundingClientRect();
    return {x: event.clientX - bounds.left - bounds.width / 2, y: event.clientY - bounds.top - bounds.height / 2};
  }

  stage.addEventListener('wheel', event => {
    event.preventDefault();
    const anchor = point(event);
    zoom(scale * (event.deltaY < 0 ? 1.15 : 1 / 1.15), anchor.x, anchor.y);
  }, {passive: false});

  stage.addEventListener('pointerdown', event => {
    if (event.button !== 0 || pointers.size >= 2) return;
    backdropPress = pointers.size === 0 && event.target === stage;
    pointers.set(event.pointerId, point(event));
    if (event.target === photo) photo.setPointerCapture(event.pointerId);
  });
  stage.addEventListener('pointermove', event => {
    const previous = pointers.get(event.pointerId);
    if (!previous) return;
    const current = point(event);
    pointers.set(event.pointerId, current);
    if (pointers.size === 2) {
      const other = [...pointers].find(([id]) => id !== event.pointerId)[1];
      const before = Math.hypot(previous.x - other.x, previous.y - other.y);
      const after = Math.hypot(current.x - other.x, current.y - other.y);
      if (before > 0) zoom(scale * after / before,
        (previous.x + other.x) / 2, (previous.y + other.y) / 2,
        (current.x + other.x) / 2, (current.y + other.y) / 2);
    } else if (!backdropPress && scale > 1) {
      offsetX += current.x - previous.x;
      offsetY += current.y - previous.y;
      paint();
    }
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'pointerleave']) {
    stage.addEventListener(type, event => pointers.delete(event.pointerId));
  }
})();
