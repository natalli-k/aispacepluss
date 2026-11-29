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
  const { gsap, ScrollTrigger } = window;
  const menu = document.querySelector('.mobile-menu');
  const header = document.querySelector('.header');
  let current = 0;
  let rotation;
  let motionEnabled = false;
  let playing = true;
  let heroVisible = true;

  function syncHeaderTone() {
    header.classList.toggle('is-over-hero', window.scrollY < hero.offsetHeight - header.offsetHeight);
  }
  window.addEventListener('scroll', syncHeaderTone, { passive: true });
  window.addEventListener('resize', syncHeaderTone, { passive: true });
  syncHeaderTone();

  menu.addEventListener('click', event => {
    if (event.target.closest('a')) menu.open = false;
  });
  menu.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !menu.open) return;
    menu.open = false;
    menu.querySelector('summary').focus();
  });

  function select(index, animate) {
    if (index === current) return;
    const previous = slides[current];
    const next = slides[index];
    previous.classList.remove('is-current');
    choices[current].setAttribute('aria-pressed', 'false');
    current = index;
    next.classList.add('is-current');
    choices[current].setAttribute('aria-pressed', 'true');
    credit.textContent = credits[current];

    if (!animate) return;
    gsap.killTweensOf(slides);
    gsap.set(slides, { opacity: 0, zIndex: 0 });
    gsap.set(previous, { opacity: 1, zIndex: 1 });
    gsap.set(next, { zIndex: 2 });
    gsap.to(next, {
      opacity: 1,
      duration: .85,
      ease: 'power2.inOut',
      onComplete: () => gsap.set(previous, { opacity: 0 })
    });
  }

  function syncRotation() {
    rotation?.kill();
    play.dataset.playing = String(playing);
    play.setAttribute('aria-label', playing ? '장면 자동 전환 정지' : '장면 자동 전환 시작');
    if (!motionEnabled || !playing || !heroVisible || document.hidden) return;
    rotation = gsap.delayedCall(5.6, () => {
      select((current + 1) % slides.length, true);
      syncRotation();
    });
  }

  for (const [index, choice] of choices.entries()) {
    choice.addEventListener('click', () => {
      playing = false;
      select(index, motionEnabled);
      syncRotation();
    });
  }
  play.addEventListener('click', () => {
    playing = !playing;
    syncRotation();
  });
  controls.hidden = false;
  if (!gsap || !ScrollTrigger) return;

  gsap.registerPlugin(ScrollTrigger);
  document.addEventListener('visibilitychange', syncRotation);
  gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
    const planning = document.querySelector('.planning-media');
    const production = document.querySelector('#production');
    const flow = document.querySelector('.flow-graphic');
    hero.classList.add('is-presentation');
    motionEnabled = true;
    play.hidden = false;
    heroVisible = window.scrollY < hero.offsetHeight * .86;
    syncRotation();
    gsap.timeline({
      scrollTrigger: {
        id: 'construction-opening',
        trigger: hero,
        start: 0,
        end: () => hero.offsetHeight,
        scrub: true,
        invalidateOnRefresh: true,
        onUpdate: ({ progress }) => {
          const visible = progress < .86;
          if (visible === heroVisible) return;
          heroVisible = visible;
          syncRotation();
        }
      }
    })
      .to('.hero-scenes', { scale: 1.05, opacity: .78, ease: 'none' }, 0)
      .to('.hero-inner', { yPercent: -6, opacity: .26, ease: 'none' }, 0);

    gsap.from(planning, {
      y: 24,
      opacity: .76,
      ease: 'none',
      scrollTrigger: { trigger: planning, start: 'top 96%', end: 'top 54%', scrub: true }
    });

    gsap.timeline({
      scrollTrigger: { id: 'marketing-flow', trigger: flow, start: 'top 90%', end: 'top 55%', scrub: true }
    })
      .from(flow.querySelector('.flow-track span'), { scaleX: 0, duration: 1, ease: 'none' }, 0)
      .from([...flow.querySelectorAll('.flow-node')].slice(1), {
        opacity: .4,
        scale: .8,
        duration: .12,
        stagger: .45,
        ease: 'power1.out'
      }, .43);

    ScrollTrigger.create({
      start: 0,
      end: 'max',
      onUpdate: trigger => {
        header.classList.toggle('is-scrolled-away', trigger.direction > 0 && window.scrollY >= production.offsetTop);
      }
    });

    return () => {
      motionEnabled = false;
      play.hidden = true;
      syncRotation();
      gsap.killTweensOf(slides);
      gsap.set(slides, { clearProps: 'opacity,zIndex' });
      hero.classList.remove('is-presentation');
      header.classList.remove('is-scrolled-away');
    };
  });
})();
