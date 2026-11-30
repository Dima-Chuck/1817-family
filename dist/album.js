(() => {
  const { heroPhoto } = window.familyAlbumPhotos;

  const cover = document.querySelector('[data-cover-art]');
  const coverImage = document.querySelector('[data-cover-photo]');

  function setImage(frame, image, photo) {
    frame.hidden = !photo;
    if (!photo) {
      image.removeAttribute('src');
      image.alt = '';
      return;
    }
    image.alt = photo.alt;
    image.width = photo.width;
    image.height = photo.height;
    if (image.getAttribute('src') !== photo.src) image.src = photo.src;
  }

  document.addEventListener('album:changed', ({ detail }) => {
    if (detail.key !== 'together') return;
    const find = ({ id }) => detail.photos.find(photo => photo.id === id);
    const hero = detail.coverPhoto || find(heroPhoto) || detail.photos[0];
    setImage(cover, coverImage, hero);
  });

  const song = document.querySelector('#album-song');
  const sound = document.querySelector('[data-sound]');
  const muteKey = 'album-1817-muted';
  const startAfter = Math.max(0, 2000 - performance.now());
  let passedDelay = false;
  let playRequest;
  let muted = false;

  try {
    muted = localStorage.getItem(muteKey) === 'true';
  } catch {
    // Playback stays available when the browser blocks storage.
  }

  song.volume = .42;
  song.muted = muted;

  function reflectSound() {
    const audible = !song.muted && !song.paused;
    sound.dataset.state = audible ? 'playing' : (muted ? 'muted' : 'waiting');
    const action = audible ? 'Заглушить музыку' : 'Включить музыку';
    sound.setAttribute('aria-label', action);
    sound.title = action;
  }

  function startSong(manual = false) {
    if ((!passedDelay && !manual) || muted || !song.paused || playRequest || song.error) return;
    playRequest = song.play()
      .catch(() => {
        // Some browsers require a user gesture before they allow playback with sound.
      })
      .finally(() => {
        playRequest = null;
        reflectSound();
      });
  }

  sound.addEventListener('click', () => {
    if (song.paused && !playRequest) {
      muted = false;
    } else {
      muted = !muted;
    }
    song.muted = muted;
    try {
      localStorage.setItem(muteKey, String(muted));
    } catch {
      // The in-page setting still works.
    }
    if (!muted) startSong(true);
    reflectSound();
  });

  function startAfterInteraction(event) {
    if (event.target instanceof Element && event.target.closest('[data-sound]')) return;
    startSong();
  }

  document.addEventListener('click', startAfterInteraction, { capture: true });
  for (const name of ['playing', 'pause', 'volumechange']) song.addEventListener(name, reflectSound);
  reflectSound();
  window.setTimeout(() => {
    passedDelay = true;
    startSong();
  }, startAfter);
})();
