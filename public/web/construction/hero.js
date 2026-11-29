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

  const inquiry = document.querySelector('#contact');
  const contactEditor = inquiry.querySelector('.contact-editor');
  const contactServices = inquiry.querySelector('.contact-services');
  const composeMail = inquiry.querySelector('.email');
  const copyInquiry = inquiry.querySelector('.contact-copy');
  const copyFallback = inquiry.querySelector('.contact-text-copy');
  const draft = inquiry.querySelector('#contact-draft');
  const feedback = inquiry.querySelector('.contact-feedback');
  const [siteField, scheduleField, noteField] = contactEditor.querySelectorAll('.contact-field :is(input, textarea)');
  const recipient = composeMail.href.split('?')[0];
  const defaultSubject = new URL(composeMail.href).searchParams.get('subject');

  function prepareInquiry() {
    const services = [...contactServices.querySelectorAll('input:checked')].map(input => input.value);
    const subject = services.length ? `${defaultSubject} · ${services.join(' · ')}` : defaultSubject;
    const site = siteField.value.trim();
    const schedule = scheduleField.value.trim();
    const note = noteField.value.trim().replace(/\r?\n/g, '\r\n');
    const body = [
      site ? '현장명\r\n' + site : '현장명',
      schedule ? '일정\r\n' + schedule : '일정',
      '필요한 작업\r\n' + services.join('\r\n'),
      ...(note ? ['요청 사항\r\n' + note] : [])
    ].join('\r\n\r\n');
    const query = new URLSearchParams({ subject, body }).toString().replaceAll('+', '%20');
    composeMail.href = recipient + '?' + query;
    draft.value = body;
    feedback.textContent = '';
    return body;
  }

  if (new URLSearchParams(location.search).get('inquiry') === 'production') {
    contactServices.querySelector('#contact-production').checked = true;
  }
  contactEditor.hidden = false;
  copyInquiry.hidden = false;
  for (const field of [siteField, scheduleField, noteField]) field.addEventListener('input', prepareInquiry);
  contactServices.addEventListener('change', prepareInquiry);
  composeMail.addEventListener('click', prepareInquiry);
  copyInquiry.addEventListener('click', async () => {
    const body = prepareInquiry();
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(body);
        copyFallback.hidden = true;
        feedback.textContent = '문의 내용을 복사했습니다.';
        return;
      } catch {
        // Select the draft so the visitor can copy it with their browser.
      }
    }
    copyFallback.hidden = false;
    draft.focus();
    draft.select();
    feedback.textContent = '선택된 내용을 복사해 메일 본문에 붙여넣어 주세요.';
  });
  const booking = document.querySelector('#booking-demo');
  const openBooking = marketing.querySelector('.flow-booking');
  const isPlainClick = event => event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
  if (typeof booking.showModal === 'function') {
    openBooking.setAttribute('aria-haspopup', 'dialog');
    openBooking.setAttribute('aria-controls', booking.id);
    openBooking.addEventListener('click', event => {
      if (!isPlainClick(event)) return;
      event.preventDefault();
      booking.showModal();
    });
    const bookingStatus = booking.querySelector('.booking-status');
    booking.querySelector('.booking-slots').addEventListener('change', event => {
      bookingStatus.textContent = `예시 시간 ${event.target.value}을 선택했습니다.`;
    });
  }
  for (const link of document.querySelectorAll('[data-campaign-contact]')) {
    link.addEventListener('click', event => {
      if (!isPlainClick(event)) return;
      if (booking.open) booking.close();
      contactServices.querySelector('#contact-marketing').checked = true;
      prepareInquiry();
    });
  }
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
