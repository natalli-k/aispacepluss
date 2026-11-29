(() => {
  const gallery = document.querySelector('.case-gallery');
  const tabList = gallery.querySelector('.case-tabs');
  const stage = gallery.querySelector('.case-stage');
  const tabs = [...tabList.querySelectorAll('[role="tab"]')];
  const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
  const film = gallery.querySelector('video');
  const filmPanel = film.closest('figure');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const speed = () => reducedMotion.matches ? 0 : 300;
  let carousel;

  function reflectSelection(index) {
    if (panels[index] !== filmPanel) film.pause();
    for (const [position, tab] of tabs.entries()) {
      const selected = position === index;
      const panel = panels[position];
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
  }

  function showPanel(index) {
    if (carousel) carousel.slideTo(index, speed());
    reflectSelection(index);
  }

  for (const [index, tab] of tabs.entries()) {
    const panel = panels[index];
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    tab.addEventListener('click', () => showPanel(index));
  }
  tabList.addEventListener('keydown', event => {
    const index = tabs.indexOf(event.target);
    if (index === -1) return;
    const last = tabs.length - 1;
    const next = {
      ArrowLeft: index === 0 ? last : index - 1,
      ArrowRight: index === last ? 0 : index + 1,
      Home: 0,
      End: last
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    showPanel(next);
    tabs[next].focus();
  });
  if (window.Swiper) {
    carousel = new window.Swiper(stage, {
      speed: speed(),
      slidesPerView: 1,
      threshold: 8,
      autoHeight: true,
      grabCursor: true,
      noSwipingSelector: 'video, a',
      a11y: { enabled: false }
    });
    carousel.on('slideChange', () => reflectSelection(carousel.activeIndex));
    reducedMotion.addEventListener('change', () => { carousel.params.speed = speed(); });
  }
  reflectSelection(0);
  tabList.hidden = false;
  gallery.classList.add('is-interactive');
})();
