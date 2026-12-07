// 메인 첫 화면: 공개 뮤직비디오 몇 편을 소리 없이 차례로 튼다. 영상을 못 틀면 같은 장면 그림을 번갈아 보여 준다.
(() => {
  const hero = document.querySelector('[data-hero]');
  if (!hero) return;
  const stills = [...hero.querySelectorAll('.hero-still')];
  const clips = stills.map((still) => ({ id: still.dataset.video, start: Number(still.dataset.start) || 0, title: still.dataset.title }));
  const toggle = hero.querySelector('[data-hero-toggle]');
  const credit = hero.querySelector('[data-hero-credit]');
  const mount = hero.querySelector('[data-hero-player]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const saveData = navigator.connection && navigator.connection.saveData;
  const CLIP_MS = 9000;
  let index = 0;
  let playing = 0;
  let stillTimer;
  let clipTimer;
  let player;
  let stopped = false;

  function show(next) {
    stills[index].classList.remove('is-on');
    index = next % stills.length;
    stills[index].classList.add('is-on');
    const clip = clips[index];
    if (credit && clip.id && clip.title) {
      credit.textContent = `화면 영상 · ${clip.title}`;
      credit.href = `https://www.youtube.com/watch?v=${clip.id}`;
    }
  }
  function startStills() {
    if (reduced || stills.length < 2 || stillTimer) return;
    stillTimer = setInterval(() => show(index + 1), 5200);
  }
  function stopStills() {
    clearInterval(stillTimer);
    stillTimer = undefined;
  }
  function reflect() {
    if (!toggle) return;
    toggle.textContent = stopped ? '영상 재생' : '영상 멈춤';
    toggle.setAttribute('aria-pressed', String(stopped));
  }
  // 다음 영상으로: 먼저 그 영상의 그림으로 바꾸고, 영상이 가려진 뒤에 불러온다.
  function nextClip() {
    clearTimeout(clipTimer);
    if (stopped || !player || clips.length < 2) return;
    hero.classList.remove('is-playing');
    show(index + 1);
    playing = index;
    const clip = clips[index];
    setTimeout(() => {
      if (!stopped) player.loadVideoById({ videoId: clip.id, startSeconds: clip.start });
    }, 900);
  }

  if (toggle && !reduced) {
    toggle.hidden = false;
    toggle.addEventListener('click', () => {
      stopped = !stopped;
      if (stopped) {
        stopStills();
        clearTimeout(clipTimer);
        if (player && player.pauseVideo) player.pauseVideo();
      } else if (player && player.playVideo) {
        player.playVideo();
      } else {
        startStills();
      }
      reflect();
    });
  }
  startStills();

  if (!clips[0] || !clips[0].id || !mount || reduced || saveData) return;

  function createPlayer() {
    playing = index;
    player = new YT.Player(mount, {
      videoId: clips[index].id,
      host: 'https://www.youtube-nocookie.com',
      playerVars: { autoplay: 1, mute: 1, controls: 0, start: clips[index].start, playsinline: 1, rel: 0, disablekb: 1, fs: 0, iv_load_policy: 3, modestbranding: 1 },
      events: {
        onReady: (event) => {
          event.target.mute();
          if (!stopped) event.target.playVideo();
          const frame = event.target.getIframe();
          frame.setAttribute('tabindex', '-1');
          frame.setAttribute('title', '');
        },
        onStateChange: (event) => {
          if (event.data === 1) {
            stopStills();
            if (index !== playing) show(playing);
            hero.classList.add('is-playing');
            clearTimeout(clipTimer);
            clipTimer = setTimeout(nextClip, CLIP_MS);
          } else if (event.data === 0) {
            if (clips.length < 2) player.seekTo(clips[index].start);
            else nextClip();
          } else if (event.data === 2) {
            clearTimeout(clipTimer);
            hero.classList.remove('is-playing');
          }
        },
        onError: () => {
          if (clips.length > 1) nextClip();
          else startStills();
        },
      },
    });
  }

  function loadApi() {
    if (window.YT && window.YT.Player) return createPlayer();
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (previous) previous();
      createPlayer();
    };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    document.head.append(script);
  }

  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1200));
  if (document.readyState === 'complete') idle(loadApi);
  else addEventListener('load', () => idle(loadApi), { once: true });
})();
