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

  // The story uses the live gallery entries so edits propagate to repeated photos.
  const archiveFrames = new Map();
  for (const frame of document.querySelectorAll('[data-archive-key]')) {
    const key = frame.dataset.archiveKey;
    const frames = archiveFrames.get(key) || [];
    archiveFrames.set(key, frames);
    frames.push(frame);

    if (frame instanceof HTMLButtonElement) {
      frame.addEventListener('click', () => {
        document.dispatchEvent(new CustomEvent('album:preview', {
          detail: { key, id: frame.dataset.photoId, trigger: frame },
        }));
      });
    }
  }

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
    const frames = archiveFrames.get(key);
    if (frames) {
      for (const frame of frames) {
        const requested = frame.dataset.archiveId;
        const photo = requested ? photos.find(entry => entry.id === requested) : photos[0];
        const image = frame.querySelector('img');
        frame.hidden = !photo;
        if (!photo) {
          image.removeAttribute('src');
          delete frame.dataset.photoId;
          continue;
        }

        const src = frame.classList.contains('shared-collage__item') ? photo.thumb : photo.src;
        if (image.getAttribute('src') !== src) image.src = src;
        frame.dataset.photoId = photo.id;
        if (frame instanceof HTMLButtonElement) frame.setAttribute('aria-label', `Открыть снимок. ${photo.alt}`);
      }
      arrangeStory();
    }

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
