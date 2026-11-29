(() => {
  const menu = document.querySelector('.menu-button');
  const panel = document.querySelector('.site-menu');
  const chapterLinks = [...panel.querySelectorAll('.chapter-nav a')];
  const hero = document.querySelector('.hero');
  const openingSequence = hero.closest('.opening-sequence');
  const stage = hero.querySelector('.hero-stage');
  const complex = document.querySelector('.complex-scene');
  const garden = document.querySelector('.garden-scene');
  const production = document.querySelector('#production');
  const photoChapters = [[complex, 'aerial'], [garden, 'garden'], [production, 'production']];
  const topbar = document.querySelector('.topbar');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const compact = matchMedia('(max-width: 700px) and (orientation: portrait)');
  const params = new URLSearchParams(location.search);
  const embeddedPreview = window.parent !== window && params.get('preview') === 'gallery';
  const previewMotion = params.get('motion') === 'on';
  const motionEnabled = () => !embeddedPreview && (previewMotion || !reduce.matches);
  if (embeddedPreview) document.documentElement.classList.add('vista-preview-frame');
  const scenes = [...document.querySelectorAll('.film-scene')].flatMap(scene => {
    const video = scene.querySelector('video');
    if (!video) return [];
    return [{
      scene,
      video,
      button: scene.querySelector('.film-playback'),
      name: scene === stage ? '배경 영상' : '거실 영상',
      visible: scene === stage && (!location.hash || location.hash === '#top'),
      preference: undefined
    }];
  });
  const openingMedia = scenes.find(item => item.scene === stage);
  const linkedSection = document.getElementById(location.hash.slice(1));
  let waitingForLinkedSection = Boolean(linkedSection && !hero.contains(linkedSection) &&
    (hero.compareDocumentPosition(linkedSection) & Node.DOCUMENT_POSITION_FOLLOWING));
  let frame = 0;
  let scrollEngineRequested = false;
  let scrollContext;
  let scrollResize;

  async function requestScrollEngine() {
    if (scrollEngineRequested || !motionEnabled() || navigator.connection?.saveData) return;
    scrollEngineRequested = true;
    try {
      await Promise.all(['gsap.min.js', 'ScrollTrigger.min.js'].map(file => new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = '/web/construction/vendor/' + file;
        script.onload = resolve;
        script.onerror = reject;
        document.head.append(script);
      })));
    } catch {
      return;
    }
    syncScrollEngine();
  }

  function syncScrollEngine() {
    if (!motionEnabled()) {
      scrollContext?.revert();
      scrollContext = undefined;
      scrollResize?.disconnect();
      return;
    }
    const { gsap, ScrollTrigger } = window;
    if (scrollContext || !gsap || !ScrollTrigger || navigator.connection?.saveData) return;
    gsap.registerPlugin(ScrollTrigger);
    scrollContext = gsap.context(() => {
      gsap.fromTo(openingSequence, { '--opening-progress': 0 }, {
        '--opening-progress': 1,
        ease: 'none',
        scrollTrigger: {
          id: 'vista-opening', trigger: openingSequence, start: 'top top', end: () => '+=' + stage.offsetHeight, scrub: true
        }
      });
      for (const [chapter, id] of photoChapters) {
        gsap.fromTo(chapter, { '--scene-progress': 0 }, {
          '--scene-progress': 1,
          ease: 'none',
          scrollTrigger: { id: 'vista-' + id, trigger: chapter, start: 'top bottom', end: 'bottom top', scrub: true }
        });
      }
    });
    ScrollTrigger.refresh();
    if ('ResizeObserver' in window) {
      scrollResize = new ResizeObserver(() => ScrollTrigger.refresh(true));
      scrollResize.observe(document.querySelector('main'));
    }
  }

  function reflectPlayback({ video, button, name }) {
    const playing = !video.paused;
    const label = name + (playing ? ' 일시정지' : ' 재생');
    button.setAttribute('aria-label', label);
    button.title = label;
    button.dataset.playing = String(playing);
  }

  function syncPlayback(item) {
    const { video, visible, preference } = item;
    const allowPlayback = preference ?? (motionEnabled() && !navigator.connection?.saveData);
    if (!allowPlayback || !visible || document.hidden || document.querySelector('dialog[open]')) {
      video.pause();
      return;
    }
    if (!video.getAttribute('src')) video.src = compact.matches ? video.dataset.compact : video.dataset.wide;
    if (video.paused) video.play().catch(() => reflectPlayback(item));
  }

  const syncScenes = () => scenes.forEach(syncPlayback);
  for (const item of scenes) {
    const { scene, video, button } = item;
    button.hidden = false;
    button.addEventListener('click', () => {
      item.preference = video.paused;
      syncPlayback(item);
    });
    for (const event of ['play', 'pause']) {
      video.addEventListener(event, () => reflectPlayback(item));
    }
    video.addEventListener('loadedmetadata', () => {
      if (!item.resumeAt) return;
      video.currentTime = Math.min(item.resumeAt, Math.max(0, video.duration - .05));
      item.resumeAt = undefined;
    });
    video.addEventListener('playing', () => {
      scene.dataset.video = 'ready';
      if (scene !== stage) return;
      if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(requestScrollEngine);
      else requestScrollEngine();
    });
    const showPoster = () => {
      delete scene.dataset.video;
      video.removeAttribute('src');
      video.preload = 'none';
      item.preference = false;
      reflectPlayback(item);
    };
    video.addEventListener('error', showPoster);
    if (video.error) showPoster();
    else reflectPlayback(item);
  }

  menu.addEventListener('click', () => {
    const readingLine = topbar.offsetHeight + Math.min(innerHeight * .2, 110);
    let currentLink;
    let currentTop = -Infinity;
    for (const link of chapterLinks) {
      const top = document.getElementById(link.hash.slice(1))?.getBoundingClientRect().top ?? Infinity;
      if (top <= readingLine && top > currentTop) {
        currentLink = link;
        currentTop = top;
      }
    }
    for (const link of chapterLinks) {
      if (link === currentLink) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
    panel.showModal();
    menu.setAttribute('aria-expanded', 'true');
  });
  panel.querySelector('.menu-close').addEventListener('click', () => panel.close());
  panel.querySelector('.chapter-nav').addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (event.target.closest('a')) panel.close();
  });
  panel.addEventListener('close', () => menu.setAttribute('aria-expanded', 'false'));
  const dialogObserver = new MutationObserver(syncScenes);
  document.querySelectorAll('dialog').forEach(dialog => {
    dialogObserver.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  });

  // Fragment navigation should retain a URL's selected plan.
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || !location.search || event.defaultPrevented || event.button !== 0 ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    location.hash = link.hash;
  });

  function updateFrame() {
    frame = 0;
    const opening = stage.getBoundingClientRect();
    const bounds = complex.getBoundingClientRect();
    const gardenBounds = garden.getBoundingClientRect();
    const navHeight = topbar.offsetHeight;
    const visibleHeight = Math.min(opening.bottom, bounds.top, innerHeight) - Math.max(0, opening.top);
    const visible = visibleHeight >= Math.min(opening.height, innerHeight) * .34;
    topbar.classList.toggle('is-over-opening', opening.bottom > navHeight && bounds.top > navHeight);
    topbar.classList.toggle('is-over-aerial', bounds.top <= navHeight && gardenBounds.bottom > navHeight);
    if (!visible) waitingForLinkedSection = false;
    const useOpening = visible && !waitingForLinkedSection;
    if (useOpening !== openingMedia.visible) {
      openingMedia.visible = useOpening;
      syncPlayback(openingMedia);
    }
    if (!motionEnabled() || scrollContext) return;
    if (!useOpening) requestScrollEngine();
    const progress = Math.max(0, Math.min(1, 1 - bounds.top / opening.height));
    openingSequence.style.setProperty('--opening-progress', progress.toFixed(4));
    setSceneProgress(complex, bounds);
    setSceneProgress(garden, gardenBounds);
    setSceneProgress(production, production.getBoundingClientRect());
  }
  function setSceneProgress(scene, bounds) {
    if (bounds.top >= innerHeight || bounds.bottom <= 0) return;
    const progress = (innerHeight - bounds.top) / (innerHeight + bounds.height);
    scene.style.setProperty('--scene-progress', progress.toFixed(4));
  }
  function queueFrame() {
    if (!frame) frame = requestAnimationFrame(updateFrame);
  }
  function resizeStage() {
    document.documentElement.style.setProperty('--nav-height', topbar.offsetHeight + 'px');
    queueFrame();
  }
  function setMotion() {
    document.documentElement.classList.toggle('vista-motion', motionEnabled());
    syncScrollEngine();
    if (!motionEnabled()) {
      for (const item of scenes) item.preference = undefined;
      openingSequence.style.removeProperty('--opening-progress');
      for (const [chapter] of photoChapters) chapter.style.removeProperty('--scene-progress');
    }
    syncScenes();
    resizeStage();
  }

  window.addEventListener('scroll', queueFrame, { passive: true });
  window.addEventListener('resize', resizeStage, { passive: true });
  document.addEventListener('visibilitychange', syncScenes);
  navigator.connection?.addEventListener('change', syncScenes);
  compact.addEventListener('change', () => {
    for (const item of scenes) {
      const { scene, video } = item;
      if (!video.getAttribute('src')) continue;
      if (video.currentTime > 0) item.resumeAt = video.currentTime;
      delete scene.dataset.video;
      video.removeAttribute('src');
      video.load();
    }
    syncScenes();
  });
  reduce.addEventListener('change', setMotion);

  if ('IntersectionObserver' in window) {
    const mediaByScene = new Map(scenes.map(item => [item.scene, item]));
    const mediaObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const item = mediaByScene.get(entry.target);
        item.visible = entry.isIntersecting && entry.intersectionRatio >= .15;
        syncPlayback(item);
      }
    }, { threshold: .15 });
    scenes.filter(item => item !== openingMedia).forEach(({ scene }) => mediaObserver.observe(scene));

    const reveals = document.querySelectorAll('.residence-heading, .place-heading');
    const revealObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('in-view');
        revealObserver.unobserve(entry.target);
      }
    }, { threshold: .13 });
    for (const node of reveals) {
      if (node.getBoundingClientRect().top > innerHeight) node.classList.add('vista-enter');
      revealObserver.observe(node);
    }
  } else {
    for (const item of scenes) item.visible = true;
  }
  setMotion();
})();
