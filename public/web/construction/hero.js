(() => {
  const hero = document.querySelector('.hero');
  const { gsap, ScrollTrigger } = window;
  const menu = document.querySelector('.service-menu');
  const menuToggle = document.querySelector('.menu-toggle');
  const header = document.querySelector('.header');
  const main = document.querySelector('main');
  const chapters = [...document.querySelectorAll('#planning, #production, #marketing, #contact')].reverse();
  const projectReveal = document.querySelector('.project-reveal');
  const marketing = document.querySelector('#marketing');
  const chapterLinks = [...header.querySelectorAll('a[href^="#"]'), ...menu.querySelectorAll('a[href^="#"]')];
  let currentChapter;
  let headerFrame = 0;

  function syncHeader() {
    headerFrame = 0;
    const y = window.scrollY;
    const headerHeight = header.offsetHeight;
    const scrollRange = document.scrollingElement.scrollHeight - window.innerHeight;
    const isOverHero = projectReveal.getBoundingClientRect().bottom > headerHeight + 1;
    const isOverOutro = marketing.getBoundingClientRect().top <= headerHeight + 1;
    const readingLine = headerHeight + Math.min(window.innerHeight * .18, 100);
    const chapter = scrollRange - y <= 4
      ? chapters[0]
      : chapters.find(section => section.getBoundingClientRect().top <= readingLine);

    header.style.setProperty('--read-progress', scrollRange > 0 ? Math.min(1, Math.max(0, y / scrollRange)) : 0);
    header.classList.toggle('is-over-hero', isOverHero);
    header.classList.toggle('is-over-outro', isOverOutro);
    if (chapter === currentChapter) return;
    currentChapter = chapter;
    for (const link of chapterLinks) {
      if (chapter && link.hash === '#' + chapter.id) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }

  function scheduleHeader() {
    if (!headerFrame) headerFrame = requestAnimationFrame(syncHeader);
  }

  window.addEventListener('scroll', scheduleHeader, { passive: true });
  window.addEventListener('resize', scheduleHeader, { passive: true });
  window.addEventListener('pageshow', scheduleHeader);
  if ('ResizeObserver' in window) new ResizeObserver(scheduleHeader).observe(main);
  syncHeader();

  if (typeof menu.showModal === 'function') {
    header.classList.add('has-service-menu');
    menuToggle.hidden = false;
    menuToggle.addEventListener('click', () => {
      menu.showModal();
      menuToggle.setAttribute('aria-expanded', 'true');
    });
    menu.addEventListener('close', () => {
      menuToggle.setAttribute('aria-expanded', 'false');
    });
    menu.addEventListener('click', event => {
      if (event.target.closest('a') && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) menu.close();
    });
  }

  const contactServices = document.querySelector('.contact-services');
  const composeMail = document.querySelector('#contact .email');
  const recipient = composeMail.href.split('?')[0];
  const defaultSubject = new URL(composeMail.href).searchParams.get('subject');

  function prepareInquiry() {
    const services = [...contactServices.querySelectorAll('input:checked')].map(input => input.value);
    const subject = services.length ? `${defaultSubject} · ${services.join(' · ')}` : defaultSubject;
    const body = `현장명\r\n\r\n일정\r\n\r\n필요한 작업\r\n${services.join('\r\n')}`;
    composeMail.href = `${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  contactServices.hidden = false;
  contactServices.addEventListener('change', prepareInquiry);
  marketing.querySelector('.campaign-contact').addEventListener('click', event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    contactServices.querySelector('#contact-marketing').checked = true;
    prepareInquiry();
  });
  window.addEventListener('pageshow', prepareInquiry);
  prepareInquiry();

  if (!gsap || !ScrollTrigger) return;

  function enablePlanSequence(planning) {
    const video = planning.querySelector('.plan-scroll-video');
    const events = new AbortController();
    const { signal } = events;
    const player = window.createPlanFramePlayer(video, () => {
      dispose();
      requestAnimationFrame(() => ScrollTrigger.refresh());
    });

    planning.classList.add('has-scroll-sequence');
    const sequence = ScrollTrigger.create({
      id: 'planning-sequence',
      trigger: planning,
      start: () => `top+=${parseFloat(getComputedStyle(planning).paddingTop) - header.offsetHeight} top`,
      end: () => '+=' + parseFloat(getComputedStyle(planning, '::after').height),
      onUpdate({ progress }) {
        planning.style.setProperty('--plan-progress', progress);
        player.seek(progress);
      }
    });

    const nearPlan = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      player.load();
      nearPlan.disconnect();
    }, { rootMargin: '380px 0px' });
    nearPlan.observe(planning);
    function loadLinkedPlan() {
      if (location.hash === '#planning') player.load();
    }

    function dispose() {
      events.abort();
      nearPlan.disconnect();
      sequence.kill();
      planning.classList.remove('has-scroll-sequence');
      planning.style.removeProperty('--plan-progress');
      player.dispose();
    }

    window.addEventListener('hashchange', loadLinkedPlan, { signal });
    loadLinkedPlan();
    return dispose;
  }

  gsap.registerPlugin(ScrollTrigger);
  gsap.matchMedia().add({
    motion: '(prefers-reduced-motion: no-preference)',
    tallViewport: '(min-height: 550px)'
  }, ({ conditions }) => {
    if (!conditions.motion) return;

    const planning = document.querySelector('#planning');
    const flow = document.querySelector('.flow-graphic');
    hero.classList.add('is-presentation');
    const opening = gsap.timeline({
      scrollTrigger: {
        id: 'construction-opening',
        trigger: hero,
        start: 0,
        end: () => hero.offsetHeight,
        scrub: true,
        invalidateOnRefresh: true
      }
    })
      .to('.hero-scenes', { scale: 1.05, opacity: .78, duration: 1, ease: 'none' }, 0)
      .to('.hero-inner', { yPercent: -6, opacity: .26, duration: 1, ease: 'none' }, 0);

    if (conditions.tallViewport && CSS.supports('mask-image', 'linear-gradient(transparent, black)')) {
      main.classList.add('has-plan-transition');
      projectReveal.classList.add('has-scene-transition');
      opening.fromTo(projectReveal, { '--scene-feather': '17%' }, {
        '--scene-feather': '0%', duration: .28, ease: 'none'
      }, .6);
    }

    const disposePlan = conditions.tallViewport && !navigator.connection?.saveData && window.createPlanFramePlayer
      ? enablePlanSequence(planning) : undefined;

    gsap.from(marketing.querySelector('.marketing-visual img'), {
      scale: 1.11,
      ease: 'none',
      scrollTrigger: { trigger: marketing, start: 'top bottom', end: 'top 20%', scrub: true }
    });

    gsap.fromTo(flow, { '--flow-progress': 0 }, {
      '--flow-progress': 1,
      ease: 'none',
      scrollTrigger: { id: 'marketing-flow', trigger: flow.querySelector('.flow-track'), start: 'top 85%', end: 'bottom 53%', scrub: true }
    });

    return () => {
      disposePlan?.();
      main.classList.remove('has-plan-transition');
      projectReveal.classList.remove('has-scene-transition');
      hero.classList.remove('is-presentation');
    };
  });
})();
