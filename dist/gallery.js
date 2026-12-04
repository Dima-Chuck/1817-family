(() => {
  const { photos, heroPhoto, bundledContent } = window.familyAlbumPhotos;

  const icons = {
    add: '<path d="M12 5v14M5 12h14"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    previous: '<path d="m15 18-6-6 6-6"/>',
    next: '<path d="m9 18 6-6-6-6"/>',
    portrait: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m3 16 5-5 4 4 2-2 7 6"/><circle cx="16" cy="9" r="1"/>',
    remove: '<path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/>',
  };

  function icon(name) {
    return `<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
  }

  const storeName = 'photo-changes';
  const momentsKey = 'moments';
  const sourceKeys = ['together', ...Object.keys(photos).filter(key => key !== 'together' && key !== momentsKey), momentsKey];
  const sourceNames = { dima: 'Дима', dasha: 'Даша', nastya: 'Настя', sofia: 'Соня', together: 'Вместе', moments: 'Наши моменты' };
  const photoCount = new Intl.PluralRules('ru');
  const photoNouns = { one: 'фотография', few: 'фотографии', many: 'фотографий' };
  const imageFormat = /^image\/(?:jpeg|png|webp|gif|avif|heic|heif)$/i;
  const imageExtension = /\.(?:jpe?g|png|webp|gif|avif|heic|heif)$/i;
  const acceptedImages = 'image/jpeg,image/png,image/webp,image/gif,image/avif,image/heic,image/heif,.heic,.heif';
  const editButtons = [...document.querySelectorAll('[data-edit-album]')];
  const albumStatus = document.querySelector('[data-album-status]');
  const coverTools = document.querySelector('[data-cover-tools]');
  const apiEndpoint = document.querySelector('meta[name="album-api"]')?.content;
  const loginDialog = document.querySelector('[data-album-login]');
  const account = document.querySelector('[data-album-account]');
  const galleries = new Map();
  const changes = new Map();
  const chosenLeads = new Map();
  const chosenSlots = new Map();
  let database;
  let editing = false;
  let saving = false;
  let sharedState;
  let snapshot = '';

  async function requestShared(action, data = new FormData()) {
    if (action) {
      data.set('action', action);
      data.set('csrf', sharedState?.csrf ?? '');
    }
    const response = await fetch(apiEndpoint, action ? { method: 'POST', body: data, cache: 'no-store' } : { cache: 'no-store' });
    const state = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(state?.records)) {
      throw new Error(state?.error || 'Сервер альбома недоступен. Попробуйте ещё раз.');
    }
    return state;
  }

  function applySharedState(state) {
    sharedState = state;
    database = true;
    if (editing && !state.authenticated) toggleEditing();
    account.hidden = !state.authenticated;
    account.querySelector('[data-album-admin]').hidden = state.role !== 'admin';
    for (const button of editButtons) {
      const label = button.querySelector('[data-edit-label]');
      button.disabled = false;
      if (state.authenticated) {
        if (!editing) {
          button.setAttribute('aria-label', 'Редактировать альбом');
          label.textContent = label.dataset.originalLabel;
        }
      } else {
        button.setAttribute('aria-label', 'Войти для редактирования');
        label.textContent = 'Войти';
      }
    }
    const next = JSON.stringify(state.records);
    if (next !== snapshot) {
      snapshot = next;
      changes.clear();
      chosenLeads.clear();
      chosenSlots.clear();
      state.records.forEach(remember);
      galleries.forEach(gallery => renderGallery(gallery));
    }
    refreshEditStatus();
  }

  async function refreshShared() {
    if (saving || editing || lightbox.open || picker.open) return;
    const previousState = sharedState;
    try {
      const state = await requestShared();
      if (!saving && sharedState === previousState) applySharedState(state);
    } catch (error) {
      if (!sharedState) {
        albumStatus.hidden = false;
        albumStatus.textContent = error.message;
      }
    }
  }

  function openDatabase() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('album-1817', 1);
      request.onupgradeneeded = () => request.result.createObjectStore(storeName, { keyPath: 'id' });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('Хранилище занято другой вкладкой.'));
    });
  }

  function readChanges(connection) {
    return new Promise((resolve, reject) => {
      const request = connection.transaction(storeName).objectStore(storeName).getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  function saveChanges(write) {
    if (apiEndpoint) {
      const form = new FormData();
      const records = [];
      const deletions = [];
      write({
        put(record) {
          const { file, ...metadata } = record;
          if (file) form.append(`files[${record.id}]`, file);
          records.push(metadata);
        },
        delete(id) { deletions.push(id); },
      });
      form.set('records', JSON.stringify(records));
      form.set('deletions', JSON.stringify(deletions));
      return requestShared('update', form).then(applySharedState);
    }
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, 'readwrite');
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error);
      write(transaction.objectStore(storeName));
    });
  }

  function remember(record) {
    if (record.leadTarget) {
      if (record.leadTarget.startsWith('frame:')) {
        chosenSlots.set(record.leadTarget, record);
      } else {
        chosenLeads.set(record.leadTarget, record.photoId);
      }
      return;
    }
    const { file, ...entry } = record;
    if (file) {
      entry.src = URL.createObjectURL(file);
      entry.thumb = entry.src;
    }
    changes.set(entry.id, entry);
  }

  function sourcePhotos(key) {
    const original = (photos[key] ?? []).filter(photo => !changes.has(photo.id));
    const added = [...changes.values()]
      .filter(photo => photo.key === key && photo.src)
      .sort((first, second) => first.order - second.order);
    return [...original, ...added];
  }

  function contentKey(photo) {
    return photo.fingerprint ? (bundledContent?.[photo.fingerprint] ?? photo.fingerprint) : photo.src;
  }

  function currentPhotos(key) {
    if (key !== momentsKey) return sourcePhotos(key);
    const moments = new Map();
    for (const source of sourceKeys) {
      for (const photo of sourcePhotos(source)) {
        const content = contentKey(photo);
        const link = { id: photo.id, key: source };
        const moment = moments.get(content);
        if (moment) {
          moment.sources.push(link);
          moment.latest = Math.max(moment.latest, photo.order ?? 0);
        } else {
          moments.set(content, { ...photo, sources: [link], latest: photo.order ?? 0 });
        }
      }
    }
    return [...moments.values()].sort((first, second) => second.latest - first.latest);
  }

  function renderChanged(keys) {
    for (const key of new Set([...keys, momentsKey])) {
      const gallery = galleries.get(key);
      if (gallery) renderGallery(gallery);
    }
  }

  function findMoment(entries, id, content) {
    return entries.find(photo => photo.sources.some(source => source.id === id))
      ?? entries.find(photo => contentKey(photo) === content);
  }

  function announceSlots(entries) {
    const selections = new Map();
    for (const [target, choice] of chosenSlots) {
      const photo = findMoment(entries, choice.photoId, choice.content);
      if (photo) selections.set(target, photo);
    }
    document.dispatchEvent(new CustomEvent('album:slots', { detail: { selections } }));
  }

  async function fingerprint(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    // Two byte-order hashes keep the same content key on file URLs and HTTP.
    let first = 0x811c9dc5;
    let second = 0x811c9dc5;
    for (let index = 0; index < bytes.length; index += 1) {
      first = Math.imul(first ^ bytes[index], 0x01000193);
      second = Math.imul(second ^ bytes[bytes.length - 1 - index], 0x01000193);
    }
    return `${bytes.length.toString(16)}-${(first >>> 0).toString(16)}-${(second >>> 0).toString(16)}`;
  }

  function photoImage(photo, useFullImage) {
    const image = new Image(photo.width, photo.height);
    image.alt = photo.alt;
    image.loading = 'lazy';
    image.decoding = 'async';
    image.src = useFullImage ? photo.src : (photo.thumb || photo.src);
    return image;
  }

  function photoButton(button, gallery, photo, index, useFullImage) {
    button.type = 'button';
    button.hidden = false;
    button.style.setProperty('--photo-ratio', `${photo.width} / ${photo.height}`);
    button.setAttribute('aria-label', `Открыть фото ${index + 1}. ${photo.alt}`);
    button.replaceChildren(photoImage(photo, useFullImage));
    button.onclick = () => openLightbox(gallery, index, button);
  }

  function removeButton(className, handler, label, visibleLabel = '') {
    const button = document.createElement('button');
    button.className = className;
    button.type = 'button';
    button.setAttribute('aria-label', label);
    button.innerHTML = icon('remove');
    button.append(visibleLabel);
    button.addEventListener('click', handler);
    return button;
  }

  function photoCard(gallery, photo, index) {
    const lead = (gallery.key === 'together' || gallery.key === momentsKey) && index === 0;
    const card = document.createElement('div');
    card.className = lead ? 'gallery-card gallery-card--lead' : 'gallery-card';
    card.style.setProperty('--photo-ratio', `${photo.width} / ${photo.height}`);
    const button = document.createElement('button');
    button.className = 'gallery-photo';
    photoButton(button, gallery, photo, index, lead);
    card.append(button);

    if (editing) {
      const remove = removeButton('gallery-remove', () => removePhoto(gallery, index), `Удалить фото ${index + 1}. ${photo.alt}`);
      card.append(remove);
    }
    return card;
  }

  function renderGallery(gallery, announceChange = true) {
    const { key, count, feature, grid } = gallery;
    const entries = currentPhotos(key);
    if (feature) {
      const chosenIndex = entries.findIndex(photo => photo.id === chosenLeads.get(key));
      if (chosenIndex > 0) {
        const [chosen] = entries.splice(chosenIndex, 1);
        entries.unshift(chosen);
      }
    }
    gallery.entries = entries;

    if (count) count.textContent = `${entries.length} ${photoNouns[photoCount.select(entries.length)]}`;
    if (feature) {
      if (entries.length) {
        photoButton(feature, gallery, entries[0], 0, true);
      } else {
        feature.hidden = true;
        feature.replaceChildren();
        feature.onclick = null;
      }
    }

    const offset = feature ? 1 : 0;
    grid.hidden = Boolean(entries.length && entries.length <= offset);
    grid.classList.toggle('gallery-grid--empty', !entries.length);
    if (entries.length) {
      grid.replaceChildren(...entries.slice(offset).map((photo, index) => photoCard(gallery, photo, index + offset)));
    } else {
      const empty = document.createElement('p');
      empty.className = 'gallery-empty';
      empty.textContent = 'Здесь пока нет фотографий.';
      grid.replaceChildren(empty);
    }

    syncTools(gallery);
    if (announceChange) {
      const coverPhoto = key === 'together' ? entries.find(photo => photo.id === chosenLeads.get('cover')) : undefined;
      document.dispatchEvent(new CustomEvent('album:changed', { detail: { key, photos: entries, coverPhoto } }));
      if (key === momentsKey) announceSlots(entries);
    }
  }

  function createGallery(section) {
    const key = section.dataset.gallery;
    const grid = section.querySelector('[data-gallery-grid]');
    if ((!Object.hasOwn(photos, key) && key !== momentsKey) || !grid) return;

    const gallery = {
      key,
      count: section.querySelector('[data-gallery-count]'),
      feature: section.querySelector('[data-gallery-feature]'),
      grid,
      tools: section.querySelector('[data-gallery-tools]'),
    };
    galleries.set(key, gallery);
    if (gallery.tools) buildTools(gallery);
    if (key === 'together' && coverTools) {
      gallery.coverButton = leadButton(gallery, 'cover', 'Изменить фото обложки');
      gallery.coverFeedback = document.createElement('p');
      gallery.coverFeedback.className = 'gallery-feedback';
      gallery.coverFeedback.setAttribute('role', 'status');
      coverTools.append(gallery.coverButton, gallery.coverFeedback);
    }
    renderGallery(gallery);
  }

  function leadButton(gallery, target, label) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'gallery-change-lead';
    button.innerHTML = icon('portrait');
    button.append(label);
    button.addEventListener('click', () => openPhotoPicker(gallery, target, button));
    return button;
  }

  function buildTools(gallery) {
    const input = document.createElement('input');
    input.className = 'gallery-file-input';
    input.type = 'file';
    input.accept = acceptedImages;
    input.multiple = true;
    input.hidden = true;
    input.addEventListener('change', () => {
      const files = [...input.files];
      input.value = '';
      if (files.length) void addPhotos(gallery, files);
    });

    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'gallery-add';
    add.innerHTML = `${icon('add')}Добавить фото`;
    add.addEventListener('click', () => input.click());

    const removeFeature = removeButton('gallery-remove-feature', () => removePhoto(gallery, 0), 'Удалить главное фото', 'Удалить главное фото');
    const feedback = document.createElement('p');
    feedback.className = 'gallery-feedback';
    feedback.setAttribute('role', 'status');
    gallery.tools.append(add, input);
    if (gallery.feature) {
      gallery.changeLead = leadButton(gallery, gallery.key, 'Изменить главное фото');
      gallery.tools.append(gallery.changeLead);
    }
    gallery.tools.append(removeFeature, feedback);
    Object.assign(gallery, { add, removeFeature, feedback });
  }

  function syncTools(gallery) {
    const { tools, add, changeLead, removeFeature, coverButton, grid, entries, feature } = gallery;
    const disabled = database === undefined || saving;
    if (coverButton) {
      coverTools.hidden = !editing;
      coverButton.disabled = disabled;
    }
    if (!tools) return;
    tools.hidden = !editing;
    add.disabled = disabled;
    if (changeLead) changeLead.disabled = disabled;
    removeFeature.hidden = !feature || !entries.length;
    removeFeature.disabled = disabled;
    grid.querySelectorAll('.gallery-remove').forEach(button => { button.disabled = disabled; });
  }

  function setSaving(value) {
    saving = value;
    galleries.forEach(syncTools);
  }

  function showFeedback(gallery, text, error = false) {
    const { feedback } = gallery;
    if (!feedback) return;
    feedback.textContent = text;
    feedback.classList.toggle('is-error', error);
  }

  function refreshEditStatus() {
    document.dispatchEvent(new CustomEvent('album:editing', { detail: { editing, ready: database !== undefined } }));
    if (!albumStatus) return;
    albumStatus.hidden = !editing;
    albumStatus.textContent = apiEndpoint ? 'Изменения видны всем посетителям альбома.' : database === null
      ? 'Хранилище недоступно. Изменения будут видны до перезагрузки страницы.'
      : 'Изменения сохраняются в этом браузере.';
  }

  function toggleEditing() {
    editing = !editing;
    document.body.classList.toggle('is-editing-album', editing);
    editButtons.forEach(button => {
      button.setAttribute('aria-pressed', String(editing));
      button.setAttribute('aria-label', editing ? 'Завершить редактирование альбома' : 'Редактировать альбом');
      const label = button.querySelector('[data-edit-label]');
      if (label) label.textContent = editing ? 'Готово' : (label.dataset.originalLabel || 'Редактировать');
    });
    refreshEditStatus();
    galleries.forEach(gallery => renderGallery(gallery, false));
  }

  async function inspectFile(file, key, order) {
    const unknownFormat = !file.type || file.type === 'application/octet-stream';
    if (!imageFormat.test(file.type) && !(unknownFormat && imageExtension.test(file.name))) return null;
    const url = URL.createObjectURL(file);
    const image = new Image();
    try {
      image.src = url;
      await image.decode();
      if (apiEndpoint && (/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name))) {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 2000 / Math.max(image.naturalWidth, image.naturalHeight));
        canvas.width = Math.round(image.naturalWidth * scale);
        canvas.height = Math.round(image.naturalHeight * scale);
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        const jpeg = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.88));
        if (!jpeg) return null;
        file = new File([jpeg], 'photo.jpg', { type: 'image/jpeg' });
      }
      return {
        id: `added-${crypto.getRandomValues(new Uint32Array(4)).join('-')}`,
        key,
        order,
        file,
        fingerprint: await fingerprint(file),
        width: image.naturalWidth,
        height: image.naturalHeight,
        alt: 'Добавленная фотография',
      };
    } catch {
      return null;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function addPhotos(gallery, files) {
    if (database === undefined || saving) return;
    setSaving(true);
    showFeedback(gallery, 'Добавляем фотографии…');
    try {
      const start = Date.now();
      const records = [];
      const seen = new Set(currentPhotos(gallery.key).map(contentKey));
      let duplicates = 0;
      for (const [index, file] of files.entries()) {
        const record = await inspectFile(file, gallery.key, start + index);
        if (!record) continue;
        const key = contentKey(record);
        if (seen.has(key)) {
          duplicates += 1;
          continue;
        }
        seen.add(key);
        records.push(record);
      }
      if (records.length) {
        if (apiEndpoint) {
          let batch = [];
          let bytes = 0;
          for (const record of records) {
            if (batch.length && (batch.length >= 8 || bytes + record.file.size > 24 * 1024 * 1024)) {
              await saveChanges(store => batch.forEach(item => store.put(item)));
              batch = [];
              bytes = 0;
            }
            batch.push(record);
            bytes += record.file.size;
          }
          if (batch.length) await saveChanges(store => batch.forEach(record => store.put(record)));
        } else {
          if (database) await saveChanges(store => records.forEach(record => store.put(record)));
          records.forEach(remember);
          renderChanged([gallery.key]);
        }
      }
      const skipped = files.length - records.length - duplicates;
      const addedCategory = photoCount.select(records.length);
      const verb = addedCategory === 'one' ? 'Добавлена' : 'Добавлено';
      const message = records.length ? `${verb} ${records.length} ${photoNouns[addedCategory]}.` : '';
      const failed = skipped ? `Не удалось открыть ${skipped} ${skipped === 1 ? 'файл' : 'из выбранных файлов'}.` : '';
      const repeated = duplicates ? 'Повторяющиеся снимки пропущены.' : '';
      showFeedback(gallery, [message, repeated, failed].filter(Boolean).join(' '), Boolean(skipped));
    } catch (error) {
      showFeedback(gallery, apiEndpoint ? error.message : 'Не удалось сохранить фотографии. Возможно, в браузере закончилось место.', true);
    } finally {
      setSaving(false);
    }
  }

  async function removePhoto(gallery, index) {
    const photo = gallery.entries[index];
    if (database === undefined || saving || !photo) return;
    const sources = photo.sources ?? [{ id: photo.id, key: gallery.key }];
    const sections = [...new Set(sources.map(({ key }) => sourceNames[key]))];
    const affected = sections.filter(name => name !== sourceNames[momentsKey]);
    const confirmation = gallery.key === momentsKey && affected.length
      ? `Удалить фотографию из «Наших моментов» и ${affected.length === 1 ? 'раздела' : 'разделов'} ${affected.map(name => `«${name}»`).join(', ')}?`
      : 'Удалить эту фотографию из альбома?';
    if (!window.confirm(confirmation)) return;
    setSaving(true);
    try {
      const removals = sources.map(source => ({ source, added: changes.get(source.id) }));
      if (database) {
        await saveChanges(store => {
          removals.forEach(({ source, added }) => {
            if (added) store.delete(source.id);
            else store.put(source);
          });
        });
      }
      if (!apiEndpoint) {
        for (const { source, added } of removals) {
          if (added) changes.delete(source.id);
          else remember(source);
        }
        renderChanged(sources.map(source => source.key));
        removals.forEach(({ added }) => {
          if (added) URL.revokeObjectURL(added.src);
        });
      }
      showFeedback(gallery, 'Фотография удалена.');
    } catch {
      showFeedback(gallery, 'Не удалось удалить фотографию. Попробуйте ещё раз.', true);
    } finally {
      setSaving(false);
      if (editing) gallery.add?.focus();
    }
  }

  const lightbox = document.createElement('dialog');
  lightbox.className = 'album-lightbox';
  lightbox.setAttribute('aria-label', 'Просмотр фотографии');
  lightbox.innerHTML = `
    <div class="lightbox-content">
      <img class="lightbox-image" alt="">
      <button class="lightbox-close" type="button" aria-label="Закрыть фотографию" autofocus>${icon('close')}</button>
      <button class="lightbox-prev" type="button" aria-label="Предыдущая фотография">${icon('previous')}</button>
      <button class="lightbox-next" type="button" aria-label="Следующая фотография">${icon('next')}</button>
      <p class="lightbox-counter" role="status"></p>
    </div>`;
  document.body.append(lightbox);

  const lightboxImage = lightbox.querySelector('.lightbox-image');
  const lightboxCounter = lightbox.querySelector('.lightbox-counter');
  const previous = lightbox.querySelector('.lightbox-prev');
  const next = lightbox.querySelector('.lightbox-next');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let activePhotos = [];
  let activeIndex = 0;
  let returnFocus;
  let touchStart;
  let photoTransition;

  function cancelPhotoTransition() {
    lightboxImage.onload = null;
    photoTransition?.cancel();
    photoTransition = undefined;
  }

  function animateIncomingPhoto(direction) {
    if (reducedMotion.matches || typeof lightboxImage.animate !== 'function') return;

    const show = () => {
      if (lightboxImage.currentSrc !== lightboxImage.src) return;
      lightboxImage.onload = null;
      if (!lightbox.open || !lightboxImage.naturalWidth || reducedMotion.matches) return;
      photoTransition = lightboxImage.animate([
        { opacity: 0.82, transform: `translateX(${direction * 10}px)` },
        { opacity: 1, transform: 'translateX(0)' },
      ], { duration: 185, easing: 'cubic-bezier(.18, .65, .3, 1)' });
    };

    if (lightboxImage.complete && lightboxImage.currentSrc === lightboxImage.src) {
      show();
    } else {
      lightboxImage.onload = show;
    }
  }

  function displayLightboxPhoto(direction = 0) {
    cancelPhotoTransition();
    const entry = activePhotos[activeIndex];
    lightboxImage.src = entry.src;
    lightboxImage.alt = entry.alt;
    lightboxCounter.textContent = `${activeIndex + 1} / ${activePhotos.length}`;
    previous.hidden = activePhotos.length < 2;
    next.hidden = previous.hidden;
    if (direction) animateIncomingPhoto(direction);
  }

  function openLightbox(gallery, index, trigger) {
    activePhotos = gallery.entries;
    activeIndex = index;
    returnFocus = trigger;
    displayLightboxPhoto();
    lightbox.showModal();
  }

  function stepPhoto(direction) {
    if (activePhotos.length < 2) return;
    activeIndex = (activeIndex + direction + activePhotos.length) % activePhotos.length;
    displayLightboxPhoto(direction);
  }

  lightbox.querySelector('.lightbox-close').addEventListener('click', () => lightbox.close());
  previous.addEventListener('click', () => stepPhoto(-1));
  next.addEventListener('click', () => stepPhoto(1));
  lightbox.addEventListener('click', event => {
    if (event.target === lightbox || event.target.classList.contains('lightbox-content')) lightbox.close();
  });
  lightbox.addEventListener('close', () => {
    if (lightbox.open) return;
    cancelPhotoTransition();
    lightboxImage.removeAttribute('src');
    if (returnFocus?.isConnected) returnFocus.focus();
    activePhotos = [];
  });
  lightbox.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      stepPhoto(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  lightboxImage.addEventListener('touchstart', event => {
    const [touch] = event.touches;
    touchStart = { x: touch.clientX, y: touch.clientY };
  }, { passive: true });
  lightboxImage.addEventListener('touchend', event => {
    if (!touchStart) return;
    const [touch] = event.changedTouches;
    const distance = touch.clientX - touchStart.x;
    const drift = touch.clientY - touchStart.y;
    if (Math.abs(distance) > 44 && Math.abs(distance) > Math.abs(drift)) stepPhoto(distance < 0 ? 1 : -1);
    touchStart = null;
  }, { passive: true });
  reducedMotion.addEventListener?.('change', () => {
    if (reducedMotion.matches) cancelPhotoTransition();
  });

  const picker = document.createElement('dialog');
  picker.className = 'album-photo-picker';
  picker.setAttribute('aria-labelledby', 'photo-picker-title');
  picker.innerHTML = `
    <div class="photo-picker-panel">
      <h2 class="photo-picker-heading" id="photo-picker-title"></h2>
      <button class="photo-picker-close" type="button" aria-label="Закрыть выбор фотографии" autofocus>${icon('close')}</button>
      <button class="photo-picker-upload" type="button">${icon('add')}Загрузить новое фото</button>
      <input class="gallery-file-input" type="file" hidden>
      <div class="photo-picker-grid"></div>
      <p class="photo-picker-feedback" role="status"></p>
    </div>`;
  document.body.append(picker);

  const pickerTitle = picker.querySelector('.photo-picker-heading');
  const pickerGrid = picker.querySelector('.photo-picker-grid');
  const pickerUpload = picker.querySelector('.photo-picker-upload');
  const pickerInput = picker.querySelector('input');
  const pickerFeedback = picker.querySelector('.photo-picker-feedback');
  let pickerState;

  function openPhotoPicker(gallery, target, trigger, title, currentId) {
    if (!editing || saving || picker.open || lightbox.open || trigger.disabled) return;
    pickerState = { gallery, target, trigger };
    pickerTitle.textContent = title || (target === 'cover' ? 'Фото обложки' : 'Главное фото');
    pickerFeedback.textContent = '';
    pickerUpload.disabled = false;
    pickerGrid.replaceChildren();
    const entries = currentPhotos(gallery.key);
    let current = gallery.entries[0];
    if (target.startsWith('frame:')) {
      const choice = chosenSlots.get(target);
      current = findMoment(entries, choice?.photoId, choice?.content) ?? findMoment(entries, currentId);
    } else if (target === 'cover') {
      current = entries.find(photo => photo.id === chosenLeads.get('cover')) || entries.find(photo => photo.id === heroPhoto.id) || current;
    }

    for (const photo of entries) {
      const button = document.createElement('button');
      button.className = 'photo-picker-choice';
      button.type = 'button';
      button.setAttribute('aria-pressed', String(photo.id === current?.id));
      button.setAttribute('aria-label', photo.alt);
      button.append(photoImage(photo, false));
      button.addEventListener('click', () => choosePhoto(photo.id));
      pickerGrid.append(button);
    }
    if (!entries.length) {
      const empty = document.createElement('p');
      empty.className = 'photo-picker-empty';
      empty.textContent = 'В разделе пока нет фотографий.';
      pickerGrid.append(empty);
    }
    picker.showModal();
  }

  function setPickerBusy(busy) {
    pickerUpload.disabled = busy;
    pickerGrid.querySelectorAll('button').forEach(button => { button.disabled = busy; });
  }

  async function choosePhoto(photoId, file) {
    const state = pickerState;
    if (!state || !picker.open || saving) return;
    const { gallery, target } = state;
    setSaving(true);
    setPickerBusy(true);
    pickerFeedback.textContent = 'Сохраняем фотографию…';

    try {
      const inspected = file ? await inspectFile(file, gallery.key, Date.now()) : null;
      if (file && !inspected) {
        if (pickerState === state) pickerFeedback.textContent = 'Не удалось открыть эту фотографию. Выберите другой файл.';
        return;
      }
      const entries = currentPhotos(gallery.key);
      const matching = inspected && entries.find(photo => contentKey(photo) === contentKey(inspected));
      const added = matching ? null : inspected;
      const selected = matching || added || entries.find(photo => photo.id === photoId);
      if (!selected) return;
      const choice = { id: `lead:${target}`, leadTarget: target, photoId: selected.id, content: contentKey(selected) };
      if (database) {
        await saveChanges(store => {
          if (added) store.put(added);
          store.put(choice);
        });
      }
      if (!apiEndpoint) {
        if (added) remember(added);
        remember(choice);
        if (added) renderChanged([gallery.key]);
        else renderGallery(gallery);
      }
      if (target === 'cover') gallery.coverFeedback.textContent = 'Фото обложки обновлено.';
      else showFeedback(gallery, 'Главное фото обновлено.');
      if (pickerState === state && picker.open) picker.close();
    } catch (error) {
      if (pickerState === state) pickerFeedback.textContent = apiEndpoint ? error.message : 'Не удалось сохранить фотографию. Попробуйте ещё раз.';
    } finally {
      setSaving(false);
      if (pickerState === state) setPickerBusy(false);
    }
  }

  pickerInput.accept = acceptedImages;
  pickerUpload.addEventListener('click', () => pickerInput.click());
  pickerInput.addEventListener('change', () => {
    const [file] = pickerInput.files;
    pickerInput.value = '';
    if (file) void choosePhoto(null, file);
  });
  picker.querySelector('.photo-picker-close').addEventListener('click', () => picker.close());
  picker.addEventListener('click', event => {
    if (event.target === picker) picker.close();
  });
  picker.addEventListener('close', () => {
    if (picker.open) return;
    pickerState?.trigger.focus();
    pickerState = undefined;
  });

  document.addEventListener('album:preview', event => {
    const { key, id, trigger } = event.detail ?? {};
    if (lightbox.open || picker.open || !(trigger instanceof HTMLElement) || !trigger.isConnected) return;
    const gallery = galleries.get(key);
    const index = gallery?.entries.findIndex(photo => photo.id === id) ?? -1;
    if (index >= 0) openLightbox(gallery, index, trigger);
  });

  document.addEventListener('album:pick', event => {
    const { target, trigger, title, currentId } = event.detail ?? {};
    const gallery = galleries.get(momentsKey);
    if (!gallery || database === undefined || !(trigger instanceof HTMLElement) || !trigger.isConnected) return;
    if (typeof target !== 'string' || !target.startsWith('frame:') || target.length === 6) return;
    openPhotoPicker(gallery, target, trigger, title, currentId);
  });

  const loginForm = loginDialog.querySelector('form');
  const loginError = loginDialog.querySelector('[data-login-error]');
  loginDialog.querySelector('[data-close-login]').addEventListener('click', () => loginDialog.close());
  loginDialog.addEventListener('close', () => loginForm.reset());
  loginForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (saving) return;
    const submit = loginForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    loginError.textContent = '';
    setSaving(true);
    try {
      const state = await requestShared('login', new FormData(loginForm));
      applySharedState(state);
      loginDialog.close();
      if (state.authenticated) toggleEditing();
    } catch (error) {
      loginError.textContent = error.message;
    } finally {
      setSaving(false);
      submit.disabled = false;
    }
  });
  account.querySelector('[data-album-logout]').addEventListener('click', async event => {
    if (saving) return;
    const button = event.currentTarget;
    button.disabled = true;
    setSaving(true);
    try {
      applySharedState(await requestShared('logout'));
    } catch (error) {
      albumStatus.hidden = false;
      albumStatus.textContent = error.message;
    } finally {
      setSaving(false);
      button.disabled = false;
    }
  });

  editButtons.forEach(button => {
    button.setAttribute('aria-pressed', 'false');
    const label = button.querySelector('[data-edit-label]');
    if (label) label.dataset.originalLabel = label.textContent;
    button.addEventListener('click', () => {
      if (saving) return;
      if (apiEndpoint && !sharedState?.authenticated) {
        loginError.textContent = '';
        loginDialog.showModal();
      } else {
        toggleEditing();
      }
    });
  });

  document.addEventListener('DOMContentLoaded', async () => {
    document.querySelectorAll('[data-gallery]').forEach(createGallery);
    if (apiEndpoint) {
      await refreshShared();
      window.addEventListener('focus', refreshShared);
      window.setInterval(() => { if (!document.hidden) void refreshShared(); }, 30000);
      return;
    }
    if (galleries.size) editButtons.forEach(button => { button.disabled = false; });
    refreshEditStatus();
    try {
      const connection = await openDatabase();
      for (const record of await readChanges(connection)) {
        if (record.file && !record.fingerprint) {
          record.fingerprint = await fingerprint(record.file).catch(() => undefined);
        }
        remember(record);
      }
      database = connection;
      galleries.forEach(gallery => renderGallery(gallery));
    } catch {
      database = null;
      galleries.forEach(syncTools);
    }
    refreshEditStatus();
  }, { once: true });
})();
