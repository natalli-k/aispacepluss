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
