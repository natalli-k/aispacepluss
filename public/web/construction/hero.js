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
  gsap.matchMedia().add({
    motion: '(prefers-reduced-motion: no-preference)',
    tallViewport: '(min-height: 550px)'
  }, ({ conditions }) => {
    if (!conditions.motion) return;

    const planning = document.querySelector('#planning');
    const production = document.querySelector('#production');
    const marketing = document.querySelector('#marketing');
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

    if (conditions.tallViewport) {
      planning.classList.add('has-scroll-sequence');
      const render = planning.querySelector('.plan-render');
      const planningInset = () => parseFloat(getComputedStyle(planning).paddingTop) - header.offsetHeight;
      const planningTravel = () => parseFloat(getComputedStyle(planning, '::after').height);
      gsap.timeline({
        scrollTrigger: {
          id: 'planning-sequence',
          trigger: planning,
          start: () => `top+=${planningInset()} top`,
          end: () => '+=' + planningTravel(),
          scrub: true,
          invalidateOnRefresh: true
        }
      }).fromTo(render, { clipPath: 'inset(0% 100% 0% 0%)' }, {
        clipPath: 'inset(0% 0% 0% 0%)',
        duration: 1,
        ease: 'none'
      });
    }

    gsap.from(marketing.querySelector('.marketing-visual img'), {
      scale: 1.11,
      ease: 'none',
      scrollTrigger: { trigger: marketing, start: 'top bottom', end: 'top 20%', scrub: true }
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
      planning.classList.remove('has-scroll-sequence');
      hero.classList.remove('is-presentation');
      header.classList.remove('is-scrolled-away');
    };
  });
})();
