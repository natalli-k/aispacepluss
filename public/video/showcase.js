const showcase = document.querySelector('#showcase');
const player = document.querySelector('.showcase-dialog');

if (showcase && typeof player?.showModal === 'function') {
  const frame = player.querySelector('iframe');
  const title = player.querySelector('h2');
  const watchOnYouTube = player.querySelector('.showcase-youtube');
  let lastVideo;

  showcase.addEventListener('click', (event) => {
    const link = event.target.closest('[data-showcase-video]');
    if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;

    const id = new URL(link.href).searchParams.get('v');
    if (!/^[\w-]{11}$/.test(id ?? '')) return;

    event.preventDefault();
    lastVideo = link;
    title.textContent = link.querySelector('h3').textContent;
    frame.title = `DIZITAL KIDZ · ${title.textContent}`;
    watchOnYouTube.href = link.href;
    player.showModal();
    frame.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`;
  });

  player.addEventListener('close', () => {
    frame.removeAttribute('src');
    lastVideo?.focus();
  });
}
