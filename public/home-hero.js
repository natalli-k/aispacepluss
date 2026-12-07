// 메인 첫 화면: 그림 세 장을 번갈아 보여 주고, 가능하면 공개 뮤직비디오를 소리 없이 튼다.
(() => {
  const hero = document.querySelector('[data-hero]');
  if (!hero) return;
  const stills = [...hero.querySelectorAll('.hero-still')];
  const toggle = hero.querySelector('[data-hero-toggle]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const saveData = navigator.connection && navigator.connection.saveData;
  let index = 0;
  let timer;
  let player;
  let stopped = false;

  function nextStill() {
    stills[index].classList.remove('is-on');
    index = (index + 1) % stills.length;
    stills[index].classList.add('is-on');
  }
  function startStills() {
    if (reduced || stills.length < 2 || timer) return;
    timer = setInterval(nextStill, 5200);
  }
  function stopStills() {
    clearInterval(timer);
    timer = undefined;
  }
  function reflect() {
    if (!toggle) return;
    toggle.textContent = stopped ? '영상 재생' : '영상 멈춤';
    toggle.setAttribute('aria-pressed', String(stopped));
  }

  if (toggle && !reduced) {
    toggle.hidden = false;
    toggle.addEventListener('click', () => {
      stopped = !stopped;
      if (stopped) {
        stopStills();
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

  const videoId = hero.dataset.youtube;
  const mount = hero.querySelector('[data-hero-player]');
  if (!videoId || !mount || reduced || saveData) return;

  function createPlayer() {
    player = new YT.Player(mount, {
      videoId,
      host: 'https://www.youtube-nocookie.com',
      playerVars: { autoplay: 1, mute: 1, controls: 0, loop: 1, playlist: videoId, playsinline: 1, rel: 0, disablekb: 1, fs: 0, iv_load_policy: 3, modestbranding: 1 },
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
            hero.classList.add('is-playing');
            stopStills();
          } else if (event.data === 2 || event.data === 0) {
            hero.classList.remove('is-playing');
          }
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
