(() => {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const compact = matchMedia('(max-width: 640px)');
  const menu = document.querySelector('.service-menu');
  const showroom = document.querySelector('.showroom-dialog');
  const scenes = [...document.querySelectorAll('[data-scene-media]')].map(element => ({
    element,
    video: element.querySelector('video'),
    button: element.querySelector('.scene-toggle'),
    visible: false,
    preference: undefined,
    failedSource: undefined
  }));
  const [opening, reel] = scenes;
  let openingCutoff;
  let reelApproaching = false;

  function sourceFor(video) {
    return (compact.matches && video.dataset.compact) || video.dataset.src;
  }

  function continueOpening(handoff) {
    const { video, element } = opening;
    if (handoff.source !== new URL(sourceFor(video), location.href).href) return;

    const media = element.querySelector('.hero-scenes');
    const { top, bottom, frame } = handoff;
    const expand = () => {
      if (reducedMotion.matches || !Number.isFinite(top) || !Number.isFinite(bottom) || top < 0 || bottom < 0 || top + bottom >= 1) return;
      media.animate?.([
        { clipPath: `inset(${top * 100}% 0 ${bottom * 100}% 0)` },
        { clipPath: 'inset(0)' }
      ], { duration: 460, easing: 'cubic-bezier(.22, .68, .28, 1)' });
    };

    video.addEventListener('loadedmetadata', () => {
      if (video.currentSrc !== handoff.source) return;
      video.currentTime = Math.min(handoff.time, Math.max(0, video.duration - .15));
    }, { once: true });

    if (typeof frame !== 'string' || frame.length > 160000 || !frame.startsWith('data:image/jpeg;base64,')) {
      video.addEventListener('playing', expand, { once: true });
      return;
    }

    const still = new Image();
    still.alt = '';
    still.className = 'film-handoff-frame';
    const listeners = new AbortController();
    const options = { once: true, signal: listeners.signal };
    const timeout = setTimeout(removeStill, 3000);
    function removeStill() {
      clearTimeout(timeout);
      listeners.abort();
      still.remove();
    }
    still.addEventListener('load', expand, options);
    still.addEventListener('error', removeStill, options);
    video.addEventListener('error', removeStill, options);
    reducedMotion.addEventListener('change', removeStill, options);
    video.addEventListener('playing', () => {
      if (video.currentSrc !== handoff.source) return removeStill();
      const fade = still.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: 'forwards' });
      if (fade) fade.finished.then(removeStill, removeStill);
      else removeStill();
    }, options);
    media.append(still);
    still.src = frame;
  }

  try {
    const savedPosition = sessionStorage.getItem('construction-film-handoff');
    sessionStorage.removeItem('construction-film-handoff');
    const handoff = JSON.parse(savedPosition);
    const age = Date.now() - handoff?.savedAt;
    if (!reducedMotion.matches && !navigator.connection?.saveData && !location.hash && age >= 0 && age < 15000 && Number.isFinite(handoff.time) && handoff.time > 0) continueOpening(handoff);
  } catch {
    // A direct visit can use the opening without a stored position.
  }

  const posterObserver = new IntersectionObserver((entries, observer) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      target.poster = target.dataset.poster;
      observer.unobserve(target);
    }
  }, { rootMargin: '200px 0px' });
  for (const video of document.querySelectorAll('.case-media[data-poster]')) posterObserver.observe(video);

  function reflectPlayback({ video, button }) {
    const playing = !video.paused;
    button.dataset.playing = String(playing);
    button.setAttribute('aria-label', button.dataset.videoName + (playing ? ' 일시정지' : ' 재생'));
  }

  function prepareSource(scene, preload = 'none') {
    const { element, video } = scene;
    const source = sourceFor(video);
    if (scene.failedSource === source) {
      if (preload === 'auto' || video.preload !== 'auto') return false;
      scene.failedSource = undefined;
      video.removeAttribute('src');
    }
    if (video.getAttribute('src') !== source) {
      element.classList.remove('is-video-ready');
      video.preload = preload;
      video.src = source;
    }
    return true;
  }

  function syncPlayback() {
    const active = opening.visible ? opening : reel.visible ? reel : null;
    const canAutoplay = !reducedMotion.matches && !navigator.connection?.saveData;
    const canUseMedia = !document.hidden && !menu.open && !showroom.open;
    if (canUseMedia && canAutoplay && active === opening && reelApproaching && reel.preference !== false &&
        opening.element.classList.contains('is-video-ready')) {
      prepareSource(reel, 'auto');
    }
    for (const scene of scenes) {
      const { video, preference } = scene;
      if (scene !== active || !(preference ?? canAutoplay) || !canUseMedia) {
        video.pause();
        continue;
      }
      if (prepareSource(scene) && video.paused) video.play().catch(() => reflectPlayback(scene));
    }
  }

  function syncOpeningVisibility() {
    const visible = window.scrollY < openingCutoff;
    if (visible === opening.visible) return;
    opening.visible = visible;
    syncPlayback();
  }

  function measureOpening() {
    openingCutoff = opening.element.offsetHeight * .57;
    syncOpeningVisibility();
  }

  for (const scene of scenes) {
    const { element, video, button } = scene;
    button.hidden = false;
    button.addEventListener('click', () => {
      scene.preference = video.paused;
      if (scene.failedSource) {
        scene.failedSource = undefined;
        video.removeAttribute('src');
      }
      syncPlayback();
    });
    video.addEventListener('play', () => reflectPlayback(scene));
    video.addEventListener('pause', () => reflectPlayback(scene));
    video.addEventListener('playing', () => {
      element.classList.add('is-video-ready');
      if (scene === opening) syncPlayback();
    });
    video.addEventListener('error', () => {
      element.classList.remove('is-video-ready');
      scene.failedSource = video.getAttribute('src');
      reflectPlayback(scene);
    });
    reflectPlayback(scene);
  }

  const reelPoster = reel.element.querySelector('.reel-poster');
  const reelPosterSource = reelPoster.querySelector('source');
  const reelPosterImage = reelPoster.querySelector('img');
  let reelPosterRequested = false;
  reelPosterImage.addEventListener('load', () => reelPoster.classList.add('is-loaded'));
  reelPosterImage.addEventListener('error', () => reelPoster.classList.remove('is-loaded'));

  function loadReelPoster() {
    if (reelPosterRequested) return;
    reelPosterRequested = true;
    reelPosterSource.srcset = reelPosterSource.dataset.srcset;
    reelPosterImage.src = reelPosterImage.dataset.src;
  }

  function loadLinkedReelPoster() {
    if (location.hash === '#project-preview') loadReelPoster();
  }

  const observer = new IntersectionObserver(([entry]) => {
    if (entry.intersectionRatio >= .005) loadReelPoster();
    reelApproaching = entry.isIntersecting && entry.intersectionRatio >= .12;
    reel.visible = entry.isIntersecting && entry.intersectionRatio >= .28;
    syncPlayback();
  }, { threshold: [.005, .12, .28] });
  observer.observe(reel.element);
  window.addEventListener('scroll', syncOpeningVisibility, { passive: true });
  window.addEventListener('resize', measureOpening, { passive: true });
  compact.addEventListener('change', syncPlayback);
  reducedMotion.addEventListener('change', () => {
    for (const scene of scenes) scene.preference = undefined;
    syncPlayback();
  });
  document.addEventListener('visibilitychange', syncPlayback);
  window.addEventListener('hashchange', loadLinkedReelPoster);
  const dialogObserver = new MutationObserver(syncPlayback);
  for (const dialog of [menu, showroom]) {
    dialogObserver.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }
  measureOpening();
  loadLinkedReelPoster();
})();
