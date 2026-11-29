(() => {
  const reel = document.querySelector('.project-reel');
  const video = reel.querySelector('video');
  const button = reel.querySelector('.reel-toggle');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false;
  let preference;

  function reflectPlayback() {
    const playing = !video.paused;
    button.dataset.playing = String(playing);
    button.setAttribute('aria-label', playing ? '거실 영상 일시정지' : '거실 영상 재생');
  }

  function syncPlayback() {
    const allowed = preference ?? (!reducedMotion.matches && !navigator.connection?.saveData);
    if (!allowed || !visible || document.hidden) {
      video.pause();
      return;
    }
    if (!video.getAttribute('src')) video.src = video.dataset.src;
    video.play().catch(reflectPlayback);
  }

  button.hidden = false;
  button.addEventListener('click', () => {
    preference = video.paused;
    if (preference) visible = true;
    syncPlayback();
  });
  video.addEventListener('play', reflectPlayback);
  video.addEventListener('pause', reflectPlayback);
  video.addEventListener('error', () => {
    preference = false;
    reflectPlayback();
  });
  reducedMotion.addEventListener('change', () => {
    preference = undefined;
    syncPlayback();
  });
  document.addEventListener('visibilitychange', syncPlayback);

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= .28;
      syncPlayback();
    }, { threshold: .28 });
    observer.observe(video);
  }
})();
