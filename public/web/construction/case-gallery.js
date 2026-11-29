(() => {
  const gallery = document.querySelector('.case-gallery');
  const controls = gallery.querySelector('.case-controls');
  const tabList = gallery.querySelector('.case-tabs');
  const share = gallery.querySelector('.case-share');
  const shareStatus = gallery.querySelector('.case-share-status');
  const stage = gallery.querySelector('.case-stage');
  const tabs = [...tabList.querySelectorAll('[role="tab"]')];
  const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
  const videos = panels.map(panel => panel.querySelector('video.case-media'));
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const stackedExhibits = matchMedia('(max-width: 860px)');
  const speed = () => reducedMotion.matches ? 0 : 300;
  const linkedPanelIndex = () => panels.findIndex(panel => location.hash === '#' + panel.id);
  const initialPanelIndex = Math.max(0, linkedPanelIndex());
  let carousel;

  function setupFilmPreview() {
    const banner = gallery.querySelector('.case-preview');
    if (!banner || !('IntersectionObserver' in window)) return () => {};

    const film = videos[0];
    const preview = banner.querySelector('video');
    const toggle = banner.querySelector('.case-preview-toggle');
    let visible = false;
    let selected = initialPanelIndex === 0;
    let pausedByViewer = false;
    let failed = false;

    function reflectPlayback() {
      const playing = !preview.paused;
      toggle.dataset.playing = String(playing);
      toggle.setAttribute('aria-label', playing ? '미리보기 일시정지' : '미리보기 재생');
    }

    function syncPlayback() {
      const allowed = !failed && !reducedMotion.matches && !navigator.connection?.saveData;
      toggle.hidden = !allowed;
      if (!allowed || banner.hidden || !visible || !selected || pausedByViewer || document.hidden) {
        preview.pause();
        return;
      }
      if (!preview.hasAttribute('src')) preview.src = preview.dataset.src;
      if (preview.paused) preview.play().catch(reflectPlayback);
    }

    banner.hidden = false;
    film.inert = true;
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= .45;
      syncPlayback();
    }, { threshold: [.45] });
    observer.observe(banner);

    preview.addEventListener('play', reflectPlayback);
    preview.addEventListener('pause', reflectPlayback);
    preview.addEventListener('playing', () => banner.classList.add('has-frame'));
    preview.addEventListener('error', () => {
      failed = true;
      banner.classList.remove('has-frame');
      syncPlayback();
    });
    toggle.addEventListener('click', () => {
      pausedByViewer = !preview.paused;
      syncPlayback();
    });
    document.addEventListener('visibilitychange', syncPlayback);
    reducedMotion.addEventListener('change', syncPlayback);

    banner.querySelector('.case-film-play').addEventListener('click', () => {
      banner.hidden = true;
      banner.classList.remove('has-frame');
      observer.disconnect();
      document.removeEventListener('visibilitychange', syncPlayback);
      reducedMotion.removeEventListener('change', syncPlayback);
      preview.pause();
      if (preview.hasAttribute('src')) {
        preview.removeAttribute('src');
        preview.load();
      }
      film.inert = false;
      film.focus({ preventScroll: true });
      film.play().catch(() => {});
    });

    return index => {
      selected = index === 0;
      syncPlayback();
    };
  }

  const selectFilmPreview = setupFilmPreview();
  const selectSitePreview = setupSitePreview();

  function setupSitePreview() {
    const panel = gallery.querySelector('.case-web');
    const preview = panel.querySelector('.case-site-preview');
    const frame = preview.querySelector('.case-site-frame');
    const choices = panel.querySelector('.case-device-choices');
    const devices = { desktop: [1280, 800], mobile: [390, 844] };

    function fit() {
      const [width, height] = devices[preview.dataset.device];
      const bounds = preview.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const margin = Math.min(24, bounds.width * .045);
      const scale = Math.min((bounds.width - 2 * margin) / width, (bounds.height - 2 * margin) / height);
      preview.style.setProperty('--device-width', width + 'px');
      preview.style.setProperty('--device-height', height + 'px');
      preview.style.setProperty('--preview-width', width * scale + 'px');
      preview.style.setProperty('--preview-height', height * scale + 'px');
      preview.style.setProperty('--preview-scale', scale);
    }

    function showDevice(device) {
      preview.dataset.device = device;
      for (const button of choices.querySelectorAll('button')) {
        button.setAttribute('aria-pressed', String(button.dataset.siteDevice === device));
      }
      fit();
      carousel?.updateAutoHeight(0);
      refreshScroll();
    }

    showDevice(matchMedia('(max-width: 640px)').matches ? 'mobile' : 'desktop');
    choices.addEventListener('click', event => {
      const button = event.target.closest('[data-site-device]');
      if (button) showDevice(button.dataset.siteDevice);
    });
    choices.hidden = false;
    frame.addEventListener('load', () => {
      if (frame.contentDocument?.querySelector('#hero-title')) preview.classList.add('is-preview-ready');
    });
    if ('ResizeObserver' in window) new ResizeObserver(fit).observe(preview);
    else window.addEventListener('resize', fit, { passive: true });
    return selectedPanel => {
      if (selectedPanel !== panel) return;
      fit();
      if (!frame.hasAttribute('src')) frame.src = frame.dataset.src;
    };
  }

  function refreshScroll() {
    requestAnimationFrame(() => window.ScrollTrigger?.refresh());
  }

  function reflectSelection(index) {
    share.hash = panels[index].id;
    shareStatus.textContent = '';
    for (const [position, tab] of tabs.entries()) {
      const selected = position === index;
      const panel = panels[position];
      if (!selected) videos[position]?.pause();
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      panel.tabIndex = selected ? 0 : -1;
      if (carousel) {
        panel.inert = !selected;
        panel.setAttribute('aria-hidden', String(!selected));
      } else {
        panel.hidden = !selected;
      }
    }
    selectFilmPreview(index);
    selectSitePreview(panels[index]);
  }

  function showPanel(index) {
    if (carousel) {
      if (stage.scrollLeft) stage.scrollLeft = 0;
      carousel.slideTo(index, speed());
      return;
    }
    reflectSelection(index);
    refreshScroll();
  }

  for (const [index, tab] of tabs.entries()) {
    const panel = panels[index];
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    tab.addEventListener('click', () => showPanel(index));
  }
  function setTabOrientation() {
    tabList.setAttribute('aria-orientation', stackedExhibits.matches ? 'horizontal' : 'vertical');
  }

  setTabOrientation();
  stackedExhibits.addEventListener('change', setTabOrientation);
  tabList.addEventListener('keydown', event => {
    const index = tabs.indexOf(event.target);
    if (index === -1) return;
    const last = tabs.length - 1;
    const previousKey = stackedExhibits.matches ? 'ArrowLeft' : 'ArrowUp';
    const nextKey = stackedExhibits.matches ? 'ArrowRight' : 'ArrowDown';
    const next = {
      [previousKey]: index === 0 ? last : index - 1,
      [nextKey]: index === last ? 0 : index + 1,
      Home: 0,
      End: last
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    showPanel(next);
    tabs[next].focus();
  });
  controls.hidden = false;
  gallery.classList.add('is-interactive');
  if (window.Swiper) {
    carousel = new window.Swiper(stage, {
      initialSlide: initialPanelIndex,
      speed: speed(),
      slidesPerView: 1,
      threshold: 8,
      autoHeight: true,
      grabCursor: true,
      noSwipingSelector: 'video, a, button',
      a11y: { enabled: false }
    });
    carousel.on('slideChange', () => reflectSelection(carousel.activeIndex));
    carousel.on('slideChangeTransitionEnd', refreshScroll);
    reducedMotion.addEventListener('change', () => { carousel.params.speed = speed(); });
  }
  reflectSelection(initialPanelIndex);
  share.addEventListener('click', event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!navigator.clipboard?.writeText) {
      shareStatus.textContent = '주소창에서 링크를 복사할 수 있습니다.';
      return;
    }
    event.preventDefault();
    const url = new URL(location.pathname, location.origin);
    url.hash = share.hash;
    navigator.clipboard.writeText(url.href).then(() => {
      shareStatus.textContent = '링크를 복사했습니다.';
    }, () => {
      location.hash = url.hash;
      shareStatus.textContent = '주소창에서 링크를 복사할 수 있습니다.';
    });
  });
  window.addEventListener('hashchange', () => {
    const index = linkedPanelIndex();
    if (index < 0) return;
    showPanel(index);
    if (document.activeElement === document.body || document.activeElement.closest('.hero-exhibits')) {
      panels[index].focus({ preventScroll: true });
    }
  });

  const showroom = document.querySelector('.showroom-dialog');
  const showroomLink = gallery.querySelector('[data-showroom]');
  const tours = window.project?.tours;
  if (typeof showroom?.showModal !== 'function' || !tours?.['84A'] || !tours?.['84B']) return;

  const showroomFrame = showroom.querySelector('iframe');
  const externalTour = showroom.querySelector('.showroom-external');
  const tourChoices = [...showroom.querySelectorAll('[data-showroom-type]')];

  function selectTour(type) {
    showroomFrame.title = `문수로 ${type} 360° 견본주택`;
    if (showroomFrame.getAttribute('src') !== tours[type]) showroomFrame.src = tours[type];
    externalTour.href = tours[type];
    for (const choice of tourChoices) {
      choice.setAttribute('aria-pressed', String(choice.dataset.showroomType === type));
    }
  }

  showroomLink.addEventListener('click', event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    showroom.showModal();
    selectTour('84A');
  });
  for (const choice of tourChoices) {
    choice.addEventListener('click', () => selectTour(choice.dataset.showroomType));
  }
  showroom.addEventListener('close', () => {
    showroomFrame.removeAttribute('src');
    showroomLink.focus({ preventScroll: true });
    refreshScroll();
  });
})();
