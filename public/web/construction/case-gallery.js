(() => {
  const gallery = document.querySelector('.case-gallery');
  const tabList = gallery.querySelector('.case-tabs');
  const tabs = [...tabList.querySelectorAll('[role="tab"]')];
  const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
  const film = gallery.querySelector('video');

  function showPanel(index) {
    if (panels[index] !== film.closest('figure')) film.pause();
    for (const [position, tab] of tabs.entries()) {
      const selected = position === index;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      panels[position].hidden = !selected;
    }
  }

  for (const [index, tab] of tabs.entries()) {
    const panel = panels[index];
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    panel.tabIndex = 0;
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
  showPanel(0);
  tabList.hidden = false;
  gallery.classList.add('is-interactive');
})();
