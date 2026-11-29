(() => {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const compact = matchMedia('(max-width: 640px)');
  const visibilityThreshold = .48;
  for (const feature of document.querySelectorAll('[data-feature-film]')) {
    const video = feature.querySelector('video');
    const toggle = feature.querySelector('.feature-film__toggle');
    let visible = false;
    let preference;

    function reflectPlayback() {
      const playing = !video.paused;
      toggle.dataset.playing = String(playing);
      toggle.setAttribute('aria-label', playing ? '미리보기 영상 일시정지' : '미리보기 영상 재생');
    }

    function syncPlayback() {
      const automatic = !reducedMotion.matches && !navigator.connection?.saveData;
      if (!visible || document.hidden || !(preference ?? automatic)) {
        video.pause();
        return;
      }
      const source = (compact.matches && video.dataset.mobile) || video.dataset.src;
      if (source !== video.getAttribute('src')) {
        feature.classList.remove('has-video-frame');
        video.src = source;
      }
      if (video.paused) video.play().catch(reflectPlayback);
    }

    toggle.hidden = false;
    toggle.addEventListener('click', () => {
      preference = video.paused;
      if (video.error) video.removeAttribute('src');
      syncPlayback();
    });
    feature.addEventListener('click', event => {
      const link = event.target.closest('a[href]');
      if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
          (link.target && link.target !== '_self') ||
          link.origin !== location.origin || link.pathname !== '/web/construction/' || link.hash || reducedMotion.matches) return;

      if (video.paused || video.readyState < 2 || video.currentTime <= 0) return;
      const bounds = feature.getBoundingClientRect();
      const viewport = window.innerHeight;
      try {
        sessionStorage.setItem('construction-film-handoff', JSON.stringify({
          source: video.currentSrc,
          time: video.currentTime,
          savedAt: Date.now(),
          top: Math.max(0, bounds.top / viewport),
          bottom: Math.max(0, 1 - bounds.bottom / viewport)
        }));
      } catch {
        // The native link remains available when storage is restricted.
      }
    });
    video.addEventListener('play', reflectPlayback);
    video.addEventListener('pause', reflectPlayback);
    video.addEventListener('playing', () => feature.classList.add('has-video-frame'));
    video.addEventListener('error', () => {
      feature.classList.remove('has-video-frame');
      reflectPlayback();
    });
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= visibilityThreshold;
      syncPlayback();
    }, { threshold: [visibilityThreshold] });
    observer.observe(feature);
    document.addEventListener('visibilitychange', syncPlayback);
    compact.addEventListener('change', syncPlayback);
    reducedMotion.addEventListener('change', () => {
      preference = undefined;
      if (reducedMotion.matches) feature.classList.remove('has-video-frame');
      syncPlayback();
    });
  }
})();
