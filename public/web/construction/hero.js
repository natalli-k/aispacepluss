(() => {
  const hero = document.querySelector('.hero');
  const { gsap, ScrollTrigger } = window;
  const menu = document.querySelector('.mobile-menu');
  const header = document.querySelector('.header');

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

  if (!gsap || !ScrollTrigger) return;

  gsap.registerPlugin(ScrollTrigger);
  gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
    const planning = document.querySelector('.planning-media');
    const production = document.querySelector('#production');
    const flow = document.querySelector('.flow-graphic');
    hero.classList.add('is-presentation');
    gsap.timeline({
      scrollTrigger: {
        id: 'construction-opening',
        trigger: hero,
        start: 0,
        end: () => hero.offsetHeight,
        scrub: true,
        invalidateOnRefresh: true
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
      hero.classList.remove('is-presentation');
      header.classList.remove('is-scrolled-away');
    };
  });
})();
