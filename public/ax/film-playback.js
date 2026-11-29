for (const film of document.querySelectorAll('.ax-film')) {
  const video = film.querySelector('video');
  const button = film.querySelector('button[aria-controls]');
  const playingWithSound = () => !video.paused && !video.ended && !video.muted && video.volume > 0;
  const updateButton = () => {
    button.textContent = playingWithSound() ? '일시정지' : '소리 켜고 재생';
  };

  for (const event of ['play', 'pause', 'ended', 'volumechange']) {
    video.addEventListener(event, updateButton);
  }
  button.addEventListener('click', async () => {
    if (playingWithSound()) {
      video.pause();
      return;
    }
    video.muted = false;
    if (video.volume === 0) video.volume = 1;
    try {
      await video.play();
    } catch {
      updateButton();
    }
  });
  button.hidden = false;
}
