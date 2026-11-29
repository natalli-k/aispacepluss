(() => {
  const hero = document.querySelector('.hero');
  const controls = hero.querySelector('.scene-controls');
  const slides = [...hero.querySelectorAll('.hero-shot')];
  const choices = [...controls.querySelectorAll('[data-scene]')];
  const play = controls.querySelector('.scene-play');
  const credit = hero.querySelector('.hero-credit');
  const credits = [
    '문수로 비스타 더파크 단지 CG',
    '문수로 비스타 더파크 조경 이미지',
    '문수로 비스타 더파크 84A 견본주택'
  ];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let current = 0;
  let autoplay = !reducedMotion.matches;
  let visible = true;
  let timer;

  function select(index) {
    if (index === current) return;
    slides[current].classList.remove('is-current');
    choices[current].setAttribute('aria-pressed', 'false');
    current = index;
    slides[current].classList.add('is-current');
    choices[current].setAttribute('aria-pressed', 'true');
    credit.textContent = credits[current];
  }

  function schedule() {
    clearTimeout(timer);
    play.dataset.playing = String(autoplay);
    play.setAttribute('aria-label', autoplay ? '장면 자동 전환 정지' : '장면 자동 전환 시작');
    if (!autoplay || !visible || document.hidden) return;
    timer = setTimeout(() => {
      select((current + 1) % slides.length);
      schedule();
    }, 6200);
  }

  for (const button of choices) {
    button.addEventListener('click', () => {
      autoplay = false;
      select(Number(button.dataset.scene));
      schedule();
    });
  }
  play.addEventListener('click', () => {
    autoplay = !autoplay;
    schedule();
  });
  reducedMotion.addEventListener('change', () => {
    autoplay = !reducedMotion.matches;
    schedule();
  });
  document.addEventListener('visibilitychange', schedule);
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= .22;
      schedule();
    }, { threshold: .22 });
    observer.observe(hero);
  }
  controls.hidden = false;
  schedule();
})();
