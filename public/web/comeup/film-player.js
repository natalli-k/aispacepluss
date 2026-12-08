import { localize } from './locale.js?v=4';

export const filmDialog = document.querySelector('[data-film-dialog]');

if (typeof filmDialog?.showModal === 'function') {
  const title = filmDialog.querySelector('[data-film-title]');
  const media = filmDialog.querySelector('[data-film-media]');
  const original = filmDialog.querySelector('[data-film-original]');
  let opener;

  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[data-film]');
    if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;

    const url = new URL(link.href);
    const youtubeId = url.hostname === 'www.youtube.com' ? url.searchParams.get('v') : null;
    const isYouTube = /^[\w-]{11}$/.test(youtubeId ?? '');
    const isVideo = (url.origin === location.origin || url.protocol === 'https:') && url.pathname.endsWith('.mp4');
    if (!isYouTube && !isVideo) return;

    event.preventDefault();
    opener = link;
    title.textContent = link.dataset.film || link.textContent.trim();
    original.href = url.href;
    filmDialog.toggleAttribute('data-portrait', isVideo && link.hasAttribute('data-film-portrait'));
    filmDialog.showModal();
    filmDialog.dispatchEvent(new Event('filmopen'));

    if (isYouTube) {
      const frame = document.createElement('iframe');
      frame.title = title.textContent;
      frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      frame.allowFullscreen = true;
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      frame.src = 'https://www.youtube-nocookie.com/embed/' + youtubeId + '?autoplay=1&mute=1&playsinline=1&rel=0';
      media.replaceChildren(frame);
      return;
    }

    const video = document.createElement('video');
    video.controls = true;
    video.playsInline = true;
    video.setAttribute('aria-label', title.textContent);
    if (link.dataset.filmCaptions) {
      const track = document.createElement('track');
      track.kind = 'captions';
      track.srclang = 'ko';
      track.label = localize('한국어');
      track.src = link.dataset.filmCaptions;
      video.append(track);
    }
    video.src = url.href;
    media.replaceChildren(video);
    video.play().catch(() => {});
  });

  filmDialog.addEventListener('click', (event) => {
    if (event.target === filmDialog) {
      const bounds = filmDialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) filmDialog.close();
    }
  });

  filmDialog.addEventListener('close', () => {
    if (filmDialog.open) return;
    media.querySelector('video')?.pause();
    media.replaceChildren();
    opener?.focus({ preventScroll: true });
  });
}
