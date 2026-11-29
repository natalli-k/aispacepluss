
(() => {
  const menu = document.querySelector('.menu-button');
  const panel = document.querySelector('.site-menu');
  const hero = document.querySelector('.hero');
  const stage = hero.querySelector('.hero-stage');
  const video = hero.querySelector('.hero-video');
  const play = hero.querySelector('.hero-playback');
  const timeline = hero.querySelector('.hero-timeline');
  const film = document.querySelector('#film-dialog');
  const topbar = document.querySelector('.topbar');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const compact = matchMedia('(max-width: 700px)');
  const previewMotion = new URLSearchParams(location.search).get('motion') === 'on';
  const pageMotion = () => previewMotion || !reduce.matches;
  let manualPlayback;
  let heroVisible = true;
  let frame = 0;

  function reflectVideoState() {
    const playing = !video.paused;
    const label = playing ? '배경 영상 일시정지' : '배경 영상 재생';
    play.setAttribute('aria-label', label);
    play.title = label;
    play.dataset.playing = String(playing);
  }
  function syncVideo() {
    const allowVideo = manualPlayback ?? (pageMotion() && !navigator.connection?.saveData);
    if (!allowVideo || !heroVisible || document.hidden || film.open || panel.open) {
      video.pause();
      return;
    }
    if (!video.getAttribute('src')) video.src = compact.matches ? video.dataset.compact : video.dataset.wide;
    video.play().catch(reflectVideoState);
  }
  function openMenu() {
    panel.showModal();
    menu.setAttribute('aria-expanded', 'true');
    syncVideo();
  }
  menu.addEventListener('click', openMenu);
  panel.querySelector('.menu-close').addEventListener('click', () => panel.close());
  panel.querySelectorAll('a').forEach(link => link.addEventListener('click', () => panel.close()));
  panel.addEventListener('close', () => {
    menu.setAttribute('aria-expanded', 'false');
    syncVideo();
  });
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || !location.search || event.defaultPrevented || event.button !== 0 ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    location.hash = link.hash;
  });
  play.hidden = false;
  play.addEventListener('click', () => {
    manualPlayback = video.paused;
    syncVideo();
    reflectVideoState();
  });
  ['play', 'pause'].forEach(name => video.addEventListener(name, reflectVideoState));
  video.addEventListener('playing', () => { stage.dataset.video = 'ready'; });
  video.addEventListener('timeupdate', () => {
    if (Number.isFinite(video.duration) && video.duration > 0) {
      timeline.style.setProperty('--film-progress', String(video.currentTime / video.duration));
    }
  });
  video.addEventListener('error', () => {
    delete stage.dataset.video;
    video.removeAttribute('src');
    manualPlayback = false;
    reflectVideoState();
  });
  document.addEventListener('visibilitychange', syncVideo);
  hero.querySelector('[data-open-film]').addEventListener('click', syncVideo);
  film.addEventListener('close', syncVideo);

  function updateFrame() {
    frame = 0;
    if (!pageMotion()) return;
    const track = hero.offsetHeight - stage.offsetHeight;
    if (track < 1) return;
    const t = Math.max(0, Math.min(1, (topbar.offsetHeight - hero.getBoundingClientRect().top) / track));
    stage.style.setProperty('--opening-progress', (t * t * (3 - 2 * t)).toFixed(4));
  }
  function queueFrame() {
    if (!frame) frame = requestAnimationFrame(updateFrame);
  }
  function resizeStage() {
    document.documentElement.style.setProperty('--nav-height', topbar.offsetHeight + 'px');
    queueFrame();
  }
  function setMotion() {
    document.documentElement.classList.toggle('vista-motion', pageMotion());
    if (!pageMotion()) {
      manualPlayback = undefined;
      stage.style.removeProperty('--opening-progress');
    }
    syncVideo();
    resizeStage();
  }
  window.addEventListener('scroll', queueFrame, { passive: true });
  window.addEventListener('resize', resizeStage, { passive: true });
  compact.addEventListener('change', () => {
    if (!video.getAttribute('src')) return;
    delete stage.dataset.video;
    video.removeAttribute('src');
    video.load();
    syncVideo();
  });
  reduce.addEventListener('change', setMotion);
  if ('IntersectionObserver' in window) {
    const movieObserver = new IntersectionObserver(([entry]) => {
      heroVisible = entry.isIntersecting && entry.intersectionRatio >= .10;
      syncVideo();
    }, { threshold: [.10] });
    movieObserver.observe(stage);

    const reveals = document.querySelectorAll('.complex .section-heading, .hero-figure, .garden-photo, .residence-heading, .place-heading');
    const revealObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('in-view');
        revealObserver.unobserve(entry.target);
      }
    }, { threshold: .13 });
    reveals.forEach(node => {
      if (node.getBoundingClientRect().top > window.innerHeight) node.classList.add('vista-enter');
      revealObserver.observe(node);
    });
  }
  reflectVideoState();
  setMotion();
})();
