(() => {
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const story = document.querySelector('[data-couple]');
  const stage = story.querySelector('[data-couple-stage]');
  const slides = [...story.querySelectorAll('[data-couple-slide]')];
  const markers = [...story.querySelectorAll('.couple__progress i')];
  let visibleSlides = [];
  let scrollFrame = 0;
  let activeMarker = -1;

  function updateSlides() {
    scrollFrame = 0;
    if (!visibleSlides.length) return;

    const section = story.getBoundingClientRect();
    const fixedFrame = stage.getBoundingClientRect();
    const distance = section.height - fixedFrame.height;
    const progress = story.classList.contains('is-pinned') && distance > 0
      ? Math.min(1, Math.max(0, (fixedFrame.top - section.top) / distance))
      : 0;
    const position = progress * (visibleSlides.length - 1);

    visibleSlides.forEach((slide, index) => {
      const offset = position - index;
      const opacity = Math.max(0, 1 - Math.abs(offset));
      slide.style.setProperty('--frame-opacity', opacity.toFixed(3));
      if (opacity > 0) slide.style.setProperty('--frame-scale', (1 + offset * .035).toFixed(3));
    });

    const active = Math.round(position);
    if (active !== activeMarker) {
      markers[activeMarker]?.classList.remove('is-current');
      markers[active]?.classList.add('is-current');
      activeMarker = active;
    }
  }

  function queueSlideUpdate() {
    if (!scrollFrame) scrollFrame = requestAnimationFrame(updateSlides);
  }

  function arrangeStory() {
    visibleSlides = slides.filter(slide => !slide.hidden);
    story.style.setProperty('--frames', visibleSlides.length);
    story.classList.toggle('is-pinned', motion.matches && visibleSlides.length > 1);
    stage.classList.toggle('is-text-only', !visibleSlides.length);
    markers.forEach((marker, index) => { marker.hidden = index >= (motion.matches ? visibleSlides.length : 0); });
    queueSlideUpdate();
  }

  function watchStory(visible) {
    if (visible) {
      window.addEventListener('scroll', queueSlideUpdate, { passive: true });
      queueSlideUpdate();
    } else {
      window.removeEventListener('scroll', queueSlideUpdate);
    }
  }

  if ('IntersectionObserver' in window) {
    const proximity = new IntersectionObserver(([entry]) => watchStory(entry.isIntersecting), { rootMargin: '200px 0px' });
    proximity.observe(story);
  } else {
    watchStory(true);
  }
  window.addEventListener('resize', queueSlideUpdate, { passive: true });
  motion.addEventListener?.('change', arrangeStory);

  // Story frames follow their source galleries until a different photo is chosen.
  const archiveFrames = new Map();
  const galleryPhotos = new Map();
  const sceneTools = [...document.querySelectorAll('[data-scene-tools]')];
  let frameSelections = new Map();

  for (const frame of document.querySelectorAll('[data-archive-key]')) {
    const key = frame.dataset.archiveKey;
    const frames = archiveFrames.get(key) || [];
    archiveFrames.set(key, frames);
    frames.push(frame);

    if (frame instanceof HTMLButtonElement) {
      frame.addEventListener('click', () => {
        document.dispatchEvent(new CustomEvent('album:preview', {
          detail: { key: frame.dataset.previewKey, id: frame.dataset.photoId, trigger: frame },
        }));
      });
    }
  }

  function renderFrames(frames) {
    for (const frame of frames) {
      const { archiveKey, archiveId, photoSlot } = frame.dataset;
      const gallery = galleryPhotos.get(archiveKey);
      const selected = frameSelections.get(photoSlot);
      if (!gallery && !selected) continue;
      const photo = selected ?? (archiveId ? gallery.find(entry => entry.id === archiveId) : gallery[0]);
      const image = frame.querySelector('img');
      frame.hidden = !photo;
      if (!photo) {
        image.removeAttribute('src');
        delete frame.dataset.photoId;
        continue;
      }
      const src = frame.classList.contains('shared-collage__item') ? (photo.thumb || photo.src) : photo.src;
      if (image.getAttribute('src') !== src) image.src = src;
      image.width = photo.width;
      image.height = photo.height;
      frame.dataset.photoId = photo.id;
      frame.dataset.previewKey = selected ? 'moments' : archiveKey;
      if (frame instanceof HTMLButtonElement) {
        frame.setAttribute('aria-label', `Открыть снимок. ${photo.alt}`);
      } else {
        image.alt = photo.alt;
      }
    }
    if (frames.some(frame => frame.matches('[data-couple-slide]'))) arrangeStory();
  }

  const editableFrames = [...document.querySelectorAll('[data-photo-slot]')];
  for (const tools of sceneTools) {
    const prefix = `frame:${tools.dataset.sceneTools}-`;
    const frames = editableFrames.filter(frame => frame.dataset.photoSlot.startsWith(prefix));
    frames.forEach((frame, index) => {
      const button = document.createElement('button');
      const label = frame.dataset.photoLabel || `Заменить кадр ${index + 1}`;
      button.type = 'button';
      button.className = 'gallery-change-lead';
      button.textContent = label;
      button.addEventListener('click', () => {
        document.dispatchEvent(new CustomEvent('album:pick', {
          detail: { target: frame.dataset.photoSlot, trigger: button, title: label, currentId: frame.dataset.photoId },
        }));
      });
      tools.append(button);
    });
  }

  document.addEventListener('album:editing', ({ detail: { editing, ready } }) => {
    for (const tools of sceneTools) {
      tools.hidden = !editing;
      tools.querySelectorAll('button').forEach(button => { button.disabled = !ready; });
    }
  });

  document.addEventListener('album:slots', ({ detail: { selections } }) => {
    const changed = editableFrames.filter(({ dataset }) => {
      return selections.get(dataset.photoSlot)?.id !== frameSelections.get(dataset.photoSlot)?.id;
    });
    frameSelections = selections;
    renderFrames(changed);
  });

  let entrance;
  if (motion.matches && 'IntersectionObserver' in window) {
    entrance = new IntersectionObserver(entries => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        target.classList.add('has-entered');
        entrance.unobserve(target);
      }
    }, { threshold: .13 });
    document.querySelectorAll('[data-reveal]').forEach(target => entrance.observe(target));
  }
  const watchedCards = new Map();

  document.addEventListener('album:changed', ({ detail: { key, photos } }) => {
    galleryPhotos.set(key, photos);
    const frames = archiveFrames.get(key);
    if (frames) renderFrames(frames);

    if (!entrance) return;
    watchedCards.get(key)?.forEach(card => entrance.unobserve(card));
    const cards = [...document.querySelectorAll(`[data-gallery="${key}"] [data-gallery-grid] > .gallery-card`)];
    watchedCards.set(key, cards);
    if (!document.body.classList.contains('is-editing-album')) {
      cards.forEach((card, index) => {
        card.style.setProperty('--reveal-delay', `${(index % 3) * 65}ms`);
        entrance.observe(card);
      });
    }
  });

  const countdown = document.querySelector('[data-countdown]');
  if (!motion.matches) return;
  countdown.closest('.opening').classList.add('is-introducing');
  countdown.hidden = false;
  const ticks = ['18:16:58', '18:16:59', '18:17:00'];
  ticks.forEach((time, index) => {
    window.setTimeout(() => { countdown.textContent = time; }, (index + 1) * 700);
  });
  window.setTimeout(() => countdown.classList.add('has-counted'), 2400);
  window.setTimeout(() => { countdown.hidden = true; }, 2950);
})();
