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

  try {
    const savedPosition = sessionStorage.getItem('construction-film-handoff');
    sessionStorage.removeItem('construction-film-handoff');
    const handoff = JSON.parse(savedPosition);
    const age = Date.now() - handoff?.savedAt;
    if (!reducedMotion.matches && !location.hash && age >= 0 && age < 15000 && Number.isFinite(handoff.time) && handoff.time > 0) {
      opening.video.addEventListener('loadedmetadata', () => {
        if (opening.video.currentSrc !== handoff.source) return;
        opening.video.currentTime = Math.min(handoff.time, Math.max(0, opening.video.duration - .15));
      }, { once: true });
      const { top, bottom } = handoff;
      if (Number.isFinite(top) && Number.isFinite(bottom) && top >= 0 && bottom >= 0 && top + bottom < 1) {
        opening.video.addEventListener('playing', () => {
          if (opening.video.currentSrc !== handoff.source || reducedMotion.matches) return;
          opening.element.querySelector('.hero-scenes').animate?.([
            { clipPath: `inset(${top * 100}% 0 ${bottom * 100}% 0)` },
            { clipPath: 'inset(0)' }
          ], { duration: 460, easing: 'cubic-bezier(.22, .68, .28, 1)' });
        }, { once: true });
      }
    }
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

  function syncPlayback() {
    const active = opening.visible ? opening : reel.visible ? reel : null;
    const canAutoplay = !reducedMotion.matches && !navigator.connection?.saveData;
    for (const scene of scenes) {
      const { element, video, preference } = scene;
      if (scene !== active || !(preference ?? canAutoplay) || document.hidden || menu.open || showroom.open) {
        video.pause();
        continue;
      }

      const source = (compact.matches && video.dataset.compact) || video.dataset.src;
      if (scene.failedSource === source) continue;
      if (video.getAttribute('src') !== source) {
        element.classList.remove('is-video-ready');
        video.src = source;
      }
      if (video.paused) video.play().catch(() => reflectPlayback(scene));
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
    video.addEventListener('playing', () => element.classList.add('is-video-ready'));
    video.addEventListener('error', () => {
      element.classList.remove('is-video-ready');
      scene.failedSource = video.getAttribute('src');
      reflectPlayback(scene);
    });
    reflectPlayback(scene);
  }

  function loadReelPoster() {
    if (!reel.video.hasAttribute('poster')) reel.video.poster = reel.video.dataset.poster;
  }

  function loadLinkedReelPoster() {
    if (location.hash === '#project-preview') loadReelPoster();
  }

  const observer = new IntersectionObserver(([entry]) => {
    if (entry.intersectionRatio >= .04) loadReelPoster();
    reel.visible = entry.isIntersecting && entry.intersectionRatio >= .28;
    syncPlayback();
  }, { threshold: [.04, .28] });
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
