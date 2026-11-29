(() => {
  const hero = document.querySelector('.hero');
  const stage = hero.querySelector('.hero-stage');
  const controls = hero.querySelector('.scene-controls');
  const slides = [...hero.querySelectorAll('.hero-shot')];
  const choices = [...controls.querySelectorAll('[data-scene]')];
  const credit = hero.querySelector('.hero-credit');
  const credits = [
    '문수로 비스타 더파크 단지 CG',
    '문수로 비스타 더파크 조경 이미지',
    '문수로 비스타 더파크 84A 견본주택'
  ];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let current = 0;
  let frame = 0;
  let previousProgress = -1;
  const clamp = value => Math.min(1, Math.max(0, value));
  const fade = value => {
    const progress = clamp(value);
    return progress * progress * (3 - 2 * progress);
  };

  function select(index) {
    if (index === current) return;
    slides[current].classList.remove('is-current');
    choices[current].setAttribute('aria-pressed', 'false');
    current = index;
    slides[current].classList.add('is-current');
    choices[current].setAttribute('aria-pressed', 'true');
    credit.textContent = credits[current];
  }

  function scrollDistance() {
    return hero.offsetHeight - stage.offsetHeight;
  }

  function renderScroll() {
    frame = 0;
    if (reducedMotion.matches) return;
    const distance = scrollDistance();
    if (distance <= 0) return;
    const progress = clamp(-hero.getBoundingClientRect().top / distance);
    if (progress === previousProgress) return;
    previousProgress = progress;
    stage.style.setProperty('--story-progress', progress.toFixed(4));
    stage.style.setProperty('--story-position', (progress * 100).toFixed(2) + '%');
    slides[1].style.setProperty('--shot-opacity', fade(progress / .48).toFixed(4));
    slides[2].style.setProperty('--shot-opacity', fade((progress - .5) / .48).toFixed(4));
    select(Math.round(progress * (slides.length - 1)));
  }

  function queueRender() {
    if (!frame && !reducedMotion.matches) frame = requestAnimationFrame(renderScroll);
  }

  function applyMotionPreference() {
    hero.classList.toggle('has-scroll-story', !reducedMotion.matches);
    previousProgress = -1;
    queueRender();
  }

  for (const button of choices) {
    button.addEventListener('click', () => {
      const index = Number(button.dataset.scene);
      if (reducedMotion.matches) {
        select(index);
        return;
      }
      const start = window.scrollY + hero.getBoundingClientRect().top;
      window.scrollTo({
        top: start + scrollDistance() * index / (slides.length - 1),
        behavior: 'instant'
      });
      queueRender();
    });
  }
  window.addEventListener('scroll', queueRender, { passive: true });
  window.addEventListener('resize', queueRender, { passive: true });
  reducedMotion.addEventListener('change', applyMotionPreference);
  controls.hidden = false;
  applyMotionPreference();
})();
