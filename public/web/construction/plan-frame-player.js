window.createPlanFramePlayer = function createPlanFramePlayer(video, onError) {
  const events = new AbortController();
  const { signal } = events;
  const frameInterval = 1 / 24;
  let progress = 0;

  function renderFrame() {
    if (video.readyState < 2 || video.seeking) return;
    const time = Math.max(0, video.duration - frameInterval) * progress;
    if (Math.abs(video.currentTime - time) >= frameInterval) video.currentTime = time;
    else video.classList.add('is-frame-ready');
  }

  video.addEventListener('loadeddata', renderFrame, { signal });
  video.addEventListener('seeked', renderFrame, { signal });
  video.addEventListener('error', () => {
    video.classList.remove('is-frame-ready');
    onError?.();
  }, { signal });

  return {
    load() {
      if (video.hasAttribute('src') && !video.error) return;
      video.preload = 'auto';
      video.src = video.dataset.src;
    },
    seek(nextProgress) {
      progress = nextProgress;
      renderFrame();
    },
    dispose() {
      events.abort();
      video.classList.remove('is-frame-ready');
      if (!video.hasAttribute('src')) return;
      video.removeAttribute('src');
      video.preload = 'none';
      video.load();
    }
  };
};
