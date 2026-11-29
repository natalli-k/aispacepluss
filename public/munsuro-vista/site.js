(() => {
  const { plans, sources, tours } = window.project;
  document.querySelectorAll('[data-source]').forEach(link => {
    link.href = sources[link.dataset.source];
  });

  function openLinkedFinishes() {
    if (location.hash === '#options-title') document.getElementById('options-title').open = true;
  }
  openLinkedFinishes();
  window.addEventListener('hashchange', openLinkedFinishes);

  const locationMap = document.querySelector('.place-map');
  const mapFilters = locationMap.querySelector('.map-filters');
  const mapSummary = locationMap.querySelector('.map-summary');
  const mapHighlights = locationMap.querySelector('.map-marks');
  const mapChoices = [...mapFilters.querySelectorAll('[data-map-view]')];
  const mapMarkers = [...mapHighlights.querySelectorAll('[data-map-mark]')];

  function showMapView(choice) {
    locationMap.dataset.focus = choice.dataset.mapView;
    for (const button of mapChoices) button.setAttribute('aria-pressed', String(button === choice));
    for (const marker of mapMarkers) marker.hidden = marker.dataset.mapMark !== choice.dataset.mapView;
    mapSummary.textContent = choice.dataset.mapLabel;
  }

  mapFilters.addEventListener('click', event => {
    const choice = event.target.closest('[data-map-view]');
    if (choice) showMapView(choice);
  });
  showMapView(mapChoices[0]);
  mapFilters.hidden = false;
  mapSummary.hidden = false;
  mapHighlights.hidden = false;

  const tabs = document.querySelector('.plan-tabs');
  const panel = document.querySelector('#plan-panel');
  const planImage = document.querySelector('#plan-image');
  const planFigure = planImage.closest('figure');
  const planCaption = document.querySelector('#plan-caption');
  const planViews = document.querySelector('.plan-views');
  const buildChoice = planViews.querySelector('[data-view="build"]');
  const planBuild = document.querySelector('.plan-build');
  const buildArt = planBuild.querySelector('.plan-build-art');
  const buildHint = buildArt.querySelector('.plan-build-hint');
  const buildRange = planBuild.querySelector('.plan-build-range');
  const buildPlayer = window.createPlanFramePlayer?.(planBuild.querySelector('video'), showStaticPlan);
  const planOptions = document.querySelector('.plan-options');
  const planSheet = document.querySelector('#plan-sheet');
  const planTour = document.querySelector('.plan-tour');
  const planRoomPicker = document.querySelector('[data-plan-room-picker]');
  const roomPicker = document.querySelector('#room-picker');
  const roomMaps = [...roomPicker.querySelectorAll('[data-room-map]')];
  const optionLabels = ['확장 기본형', '확장 옵션형 1', '확장 옵션형 2'];
  let selectedPlan;
  let preferredView = 'iso';
  let optionIndex = 0;
  const initialParams = new URLSearchParams(location.search);
  const buildMotion = matchMedia('(prefers-reduced-motion: no-preference) and (min-height: 550px)');
  const buildScrollEvents = new AbortController();
  let buildFollowsScroll = Boolean(buildPlayer && 'IntersectionObserver' in window && buildMotion.matches &&
    !navigator.connection?.saveData && initialParams.get('preview') !== 'gallery' &&
    !initialParams.has('plan') && !initialParams.has('view') &&
    ['', '#top', '#residences'].includes(location.hash));
  let buildObserver;
  let buildScrollFrame = 0;

  function stopBuildPreview() {
    if (!buildFollowsScroll) return;
    buildFollowsScroll = false;
    buildObserver?.disconnect();
    buildScrollEvents.abort();
    cancelAnimationFrame(buildScrollFrame);
    buildHint.textContent = '좌우로 조절 ↔';
  }

  function showStaticPlan() {
    if (!buildFollowsScroll) return;
    stopBuildPreview();
    preferredView = 'iso';
    renderPlanImage();
  }

  function takeOverBuild() {
    if (!buildFollowsScroll) return;
    stopBuildPreview();
    buildPlayer.load();
  }

  function updateBuildFrame() {
    const amount = Number(buildRange.value);
    buildPlayer?.seek(amount / 100);
    const valueText = amount === 0 ? '평면' : amount === 100 ? '입체' : `입체 전환 ${amount}%`;
    buildRange.setAttribute('aria-valuetext', valueText);
  }

  function renderPlanImage() {
    const hasPlan = Boolean(selectedPlan.asset);
    const isFlat = hasPlan && preferredView === 'flat';
    const hasBuild = Boolean(buildPlayer && selectedPlan.id === '84a');
    const isBuild = hasBuild && preferredView === 'build';
    planImage.hidden = !hasPlan;
    planFigure.hidden = isBuild;
    planBuild.hidden = !isBuild;
    buildChoice.hidden = !hasBuild;
    planViews.hidden = !hasPlan;
    planOptions.hidden = !isFlat;
    planSheet.hidden = !hasPlan;
    planFigure.classList.toggle('plan-unavailable', !hasPlan);
    for (const button of planViews.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.view === preferredView));
    }
    if (!hasPlan) {
      planCaption.textContent = '68B 동·호별 평면은 공급공고와 견본주택에서 확인해 주세요.';
      return;
    }

    const label = selectedPlan.id === '68a' ? '68㎡ 공통 대표형' : selectedPlan.name;
    planSheet.href = 'assets/plan-' + selectedPlan.optionStem + '-sheet.webp';
    if (isBuild) {
      updateBuildFrame();
      if (!buildFollowsScroll) buildPlayer.load();
      return;
    }
    if (isFlat) {
      planImage.src = 'assets/plan-' + selectedPlan.optionStem + '-option-' + optionIndex + '.webp';
      planImage.alt = label + ' ' + optionLabels[optionIndex] + ' 평면도';
      planCaption.textContent = label + ' · ' + optionLabels[optionIndex];
      return;
    }
    planImage.src = 'assets/' + selectedPlan.asset;
    planImage.alt = label + ' 확장형 입체도';
    planCaption.textContent = label + ' · 확장형 참고 이미지';
  }

  planViews.addEventListener('click', event => {
    const button = event.target.closest('button[data-view]');
    if (!button) return;
    stopBuildPreview();
    preferredView = button.dataset.view;
    if (preferredView === 'build' || new URLSearchParams(location.search).get('view') === 'build') {
      history.replaceState(history.state, '', planUrl(selectedPlan.id));
    }
    renderPlanImage();
  });
  buildRange.addEventListener('focus', takeOverBuild);
  buildRange.addEventListener('input', () => {
    takeOverBuild();
    updateBuildFrame();
  });

  let buildGesture;
  function seekBuildAt(clientX) {
    const { left, width } = buildArt.getBoundingClientRect();
    const position = Math.min(1, Math.max(0, (clientX - left) / width));
    const value = String(Math.round(position * 100));
    if (buildRange.value === value) return;
    buildRange.value = value;
    updateBuildFrame();
  }

  buildArt.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    takeOverBuild();
    buildGesture = { id: event.pointerId, x: event.clientX, y: event.clientY, moving: event.pointerType === 'mouse' };
    buildArt.setPointerCapture(event.pointerId);
    if (buildGesture.moving) seekBuildAt(event.clientX);
  });
  buildArt.addEventListener('pointermove', event => {
    if (event.pointerId !== buildGesture?.id) return;
    const horizontal = Math.abs(event.clientX - buildGesture.x);
    const vertical = Math.abs(event.clientY - buildGesture.y);
    if (horizontal > 6 && horizontal > vertical) buildGesture.moving = true;
    if (buildGesture.moving) seekBuildAt(event.clientX);
  });
  buildArt.addEventListener('pointerup', event => {
    if (event.pointerId !== buildGesture?.id) return;
    const tap = Math.hypot(event.clientX - buildGesture.x, event.clientY - buildGesture.y) <= 6;
    if (buildGesture.moving || tap) seekBuildAt(event.clientX);
    buildGesture = undefined;
  });
  buildArt.addEventListener('lostpointercapture', event => {
    if (event.pointerId === buildGesture?.id) buildGesture = undefined;
  });

  document.querySelector('[data-open-plan-build]').addEventListener('click', event => {
    if (!buildPlayer || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    preferredView = 'build';
    selectPlan('84a', { updateUrl: true });
    location.hash = 'floor-plans';
    buildRange.focus({ preventScroll: true });
  });

  function resetPlanOptions() {
    planOptions.replaceChildren();
    ['기본형', '옵션형 1', '옵션형 2'].slice(0, selectedPlan.optionCount).forEach((label, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.setAttribute('aria-pressed', String(index === 0));
      button.addEventListener('click', () => {
        optionIndex = index;
        planOptions.querySelectorAll('button').forEach((item, position) => {
          item.setAttribute('aria-pressed', String(position === index));
        });
        renderPlanImage();
      });
      planOptions.append(button);
    });
  }

  plans.forEach(plan => {
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'tab-' + plan.id;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-controls', panel.id);
    button.textContent = plan.name;
    button.addEventListener('click', () => selectPlan(plan.id, { updateUrl: true }));
    tabs.append(button);
  });

  function planUrl(id) {
    const url = new URL(window.location.href);
    url.searchParams.set('plan', id);
    if (id === '84a' && preferredView === 'build') url.searchParams.set('view', 'build');
    else if (url.searchParams.get('view') === 'build') url.searchParams.delete('view');
    return url;
  }

  function selectPlan(id, { updateUrl = false } = {}) {
    if (updateUrl) stopBuildPreview();
    const plan = plans.find(item => item.id === id) ?? plans.find(item => item.id === '84a');
    id = plan.id;
    if (preferredView === 'build' && (id !== '84a' || !buildPlayer)) preferredView = 'iso';
    if (updateUrl) history.replaceState(history.state, '', planUrl(id));
    selectedPlan = plan;
    planTour.hidden = !tours[plan.name];
    planTour.dataset.tour = plan.name;
    planRoomPicker.hidden = !roomMaps.some(map => map.dataset.roomMap === plan.name);
    optionIndex = 0;
    tabs.querySelectorAll('button').forEach(button => {
      const selected = button.id === 'tab-' + id;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
    });
    panel.setAttribute('aria-labelledby', 'tab-' + id);
    resetPlanOptions();
    renderPlanImage();
    document.querySelector('#plan-type').textContent = plan.name;
    document.querySelector('#plan-heading').textContent = plan.layout;
    document.querySelector('#plan-description').textContent = plan.note;
    document.querySelector('#plan-exclusive').textContent = plan.exclusive + '㎡';
    document.querySelector('#plan-supply').textContent = plan.supply + '㎡';
    document.querySelector('#plan-homes').textContent = plan.homes + '세대';
  }

  tabs.addEventListener('keydown', event => {
    const buttons = [...tabs.querySelectorAll('button')];
    const active = buttons.indexOf(document.activeElement);
    if (active === -1) return;
    const next = {
      ArrowRight: (active + 1) % buttons.length,
      ArrowLeft: (active + buttons.length - 1) % buttons.length,
      Home: 0,
      End: buttons.length - 1
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    selectPlan(plans[next].id, { updateUrl: true });
    buttons[next].focus();
  });
  function selectPlanFromLocation() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('view') === 'build' || (buildFollowsScroll && !params.has('plan'))) preferredView = 'build';
    else if (preferredView === 'build') preferredView = 'iso';
    selectPlan(params.get('plan'));
  }
  selectPlanFromLocation();
  window.addEventListener('popstate', selectPlanFromLocation);

  if (buildFollowsScroll) {
    buildHint.textContent = '스크롤로 평면 펼치기 ↓';
    const { signal } = buildScrollEvents;
    const queueBuildFrame = () => {
      if (buildScrollFrame) return;
      buildScrollFrame = requestAnimationFrame(() => {
        buildScrollFrame = 0;
        if (planBuild.hidden) return;
        const top = buildArt.getBoundingClientRect().top;
        const progress = Math.min(1, Math.max(0, (.79 * innerHeight - top) / (.55 * innerHeight)));
        const value = String(Math.round(progress * 100));
        if (buildRange.value === value) return;
        buildRange.value = value;
        updateBuildFrame();
      });
    };
    buildObserver = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || !buildFollowsScroll) return;
      buildObserver.disconnect();
      buildPlayer.load();
      window.addEventListener('scroll', queueBuildFrame, { passive: true, signal });
      window.addEventListener('resize', queueBuildFrame, { passive: true, signal });
      queueBuildFrame();
    }, { rootMargin: '140px 0px' });
    buildObserver.observe(buildArt);
    buildMotion.addEventListener('change', event => { if (!event.matches) showStaticPlan(); }, { signal });
    navigator.connection?.addEventListener('change', () => { if (navigator.connection.saveData) showStaticPlan(); }, { signal });
  }

  const galleryChoices = document.querySelector('.gallery-picks');
  const galleryImage = document.querySelector('#gallery-image');
  const galleryCaption = document.querySelector('#gallery-caption');
  const galleryRooms = [
    ['84A', '거실', 'living.webp'],
    ['84A', '주방', 'kitchen-84a.webp'],
    ['84A', '안방', 'bedroom.webp'],
    ['84B', '거실', 'living-84b.webp'],
    ['84B', '주방', 'kitchen.webp']
  ];
  let galleryRequest = 0;
  let galleryTarget = 0;
  let galleryCurrent = 0;
  let galleryOverlay;

  const galleryButtons = galleryRooms.map(([type, room, file], index) => {
    const button = document.createElement('button');
    const preview = document.createElement('img');
    const title = document.createElement('span');
    button.type = 'button';
    preview.src = 'assets/showroom-thumb-' + file;
    preview.width = 320;
    preview.height = 180;
    preview.loading = 'lazy';
    preview.decoding = 'async';
    preview.alt = '';
    title.textContent = type + ' ' + room;
    button.append(preview, title);
    button.setAttribute('aria-pressed', String(index === 0));
    button.addEventListener('click', () => showGalleryRoom(index));
    galleryChoices.append(button);
    return button;
  });

  async function showGalleryRoom(index) {
    galleryTarget = index;
    const request = ++galleryRequest;
    if (index === galleryCurrent) return true;

    const [type, room, file] = galleryRooms[index];
    const nextImage = new Image();
    nextImage.src = 'assets/' + file;
    try {
      await nextImage.decode();
    } catch {
      if (request === galleryRequest) galleryTarget = galleryCurrent;
      return false;
    }
    if (request !== galleryRequest) return false;

    galleryOverlay?.remove();
    if (document.documentElement.classList.contains('vista-motion') && galleryImage.complete && galleryImage.naturalWidth) {
      const overlay = galleryImage.cloneNode(false);
      overlay.removeAttribute('id');
      overlay.alt = '';
      overlay.setAttribute('aria-hidden', 'true');
      overlay.classList.add('gallery-outgoing');
      galleryImage.after(overlay);
      galleryOverlay = overlay;
      const animation = overlay.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 580, easing: 'cubic-bezier(.22, .74, .26, 1)',
      });
      animation.finished.catch(() => {}).finally(() => {
        overlay.remove();
        if (galleryOverlay === overlay) galleryOverlay = undefined;
      });
    }

    galleryCurrent = index;
    galleryButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    galleryImage.src = nextImage.src;
    galleryImage.alt = type + ' 견본주택 ' + room;
    galleryCaption.textContent = type + ' 견본주택 ' + room + ' · 전시 연출 및 선택품목 포함';
    const tile = galleryButtons[index].getBoundingClientRect();
    const rail = galleryChoices.getBoundingClientRect();
    if (tile.left < rail.left || tile.right > rail.right) {
      galleryChoices.scrollBy({ left: tile.left - rail.left, behavior: 'instant' });
    }
    return true;
  }

  function stepGallery(step) {
    const next = (galleryTarget + step + galleryRooms.length) % galleryRooms.length;
    showGalleryRoom(next);
  }
  document.querySelectorAll('[data-gallery-step]').forEach(button => {
    button.addEventListener('click', () => stepGallery(Number(button.dataset.galleryStep)));
  });
  const galleryStage = galleryImage.closest('.gallery-stage');
  galleryStage.addEventListener('keydown', event => {
    if (event.target !== galleryStage || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    stepGallery(event.key === 'ArrowRight' ? 1 : -1);
  });
  let touchStart;
  galleryStage.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch' && event.isPrimary) touchStart = [event.clientX, event.clientY];
  });
  galleryStage.addEventListener('pointerup', event => {
    if (!touchStart || event.pointerType !== 'touch' || !event.isPrimary) return;
    const x = event.clientX - touchStart[0];
    const y = event.clientY - touchStart[1];
    touchStart = undefined;
    if (Math.abs(x) > 48 && Math.abs(x) > Math.abs(y) * 1.35) stepGallery(x < 0 ? 1 : -1);
  });
  galleryStage.addEventListener('pointercancel', () => { touchStart = undefined; });

  const galleryRoomPicker = document.querySelector('[data-gallery-room-picker]');
  const roomTypes = [...roomPicker.querySelectorAll('[data-room-type]')];
  const roomPins = [...roomPicker.querySelectorAll('[data-room-file]')];
  const roomMessage = roomPicker.querySelector('.room-message');
  let roomTrigger;
  let roomSelection = 0;

  function showRoomMap(type) {
    for (const button of roomTypes) button.setAttribute('aria-pressed', String(button.dataset.roomType === type));
    for (const map of roomMaps) {
      map.hidden = map.dataset.roomMap !== type;
      if (!map.hidden) {
        const drawing = map.querySelector('img');
        if (!drawing.hasAttribute('src')) drawing.src = drawing.dataset.src;
      }
    }
    for (const pin of roomPins) pin.setAttribute('aria-current', String(pin.dataset.roomFile === galleryRooms[galleryCurrent][2]));
    roomMessage.hidden = true;
  }

  function openRoomPicker(type, trigger) {
    roomTrigger = trigger;
    showRoomMap(type);
    roomPicker.showModal();
  }

  planRoomPicker.addEventListener('click', () => openRoomPicker(selectedPlan.name, planRoomPicker));
  galleryRoomPicker.addEventListener('click', () => openRoomPicker(galleryRooms[galleryCurrent][0], galleryRoomPicker));
  galleryRoomPicker.hidden = false;
  for (const button of roomTypes) button.addEventListener('click', () => {
    if (roomPicker.hasAttribute('aria-busy')) return;
    showRoomMap(button.dataset.roomType);
  });
  for (const pin of roomPins) pin.addEventListener('click', async () => {
    if (roomPicker.hasAttribute('aria-busy')) return;
    const index = galleryRooms.findIndex(([, , file]) => file === pin.dataset.roomFile);
    if (index < 0) return;
    const selection = ++roomSelection;
    roomPicker.setAttribute('aria-busy', 'true');
    roomMessage.hidden = true;
    const selected = await showGalleryRoom(index);
    if (selection !== roomSelection || !roomPicker.open) return;
    roomPicker.removeAttribute('aria-busy');
    if (!selected) {
      roomMessage.textContent = '사진을 불러오지 못했습니다. 다시 선택해 주세요.';
      roomMessage.hidden = false;
      return;
    }
    roomPicker.close('room');
    if (roomTrigger === planRoomPicker && location.hash !== '#showroom') location.hash = 'showroom';
    else galleryStage.scrollIntoView({ block: 'start' });
    galleryStage.focus({ preventScroll: true });
  });
  function cancelRoomSelection() {
    if (!roomPicker.hasAttribute('aria-busy')) return;
    ++roomSelection;
    ++galleryRequest;
    galleryTarget = galleryCurrent;
    roomPicker.removeAttribute('aria-busy');
  }
  function closeRoomPicker() {
    cancelRoomSelection();
    roomPicker.close();
  }
  roomPicker.querySelector('[data-room-close]').addEventListener('click', closeRoomPicker);
  roomPicker.addEventListener('click', event => {
    if (event.target === roomPicker) closeRoomPicker();
  });
  roomPicker.addEventListener('cancel', cancelRoomSelection);

  const availability = document.querySelector('#availability-list');
  const availabilityFilters = document.querySelector('.availability-filters');
  plans.forEach(plan => {
    const row = document.createElement('a');
    const url = planUrl(plan.id);
    url.hash = 'residences';
    row.href = url.href;
    row.className = 'availability-row';
    row.dataset.size = plan.id.slice(0, 2);
    row.setAttribute('aria-label', plan.name + ' 평면 정보');
    for (const label of [plan.name, '전용 ' + plan.exclusive + '㎡', '최초 ' + plan.homes + '세대', '평면 보기']) {
      const span = document.createElement('span');
      span.textContent = label;
      row.append(span);
    }
    row.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      history.pushState(null, '', url);
      selectPlan(plan.id);
      document.querySelector('#residences').scrollIntoView();
      document.getElementById('tab-' + plan.id).focus({ preventScroll: true });
    });
    availability.append(row);
  });

  availabilityFilters.addEventListener('click', event => {
    const button = event.target.closest('[data-availability-size]');
    if (!button) return;
    const { availabilitySize: size } = button.dataset;
    availabilityFilters.querySelectorAll('button').forEach(item => {
      item.setAttribute('aria-pressed', String(item === button));
    });
    availability.querySelectorAll('.availability-row').forEach(row => {
      row.hidden = size !== 'all' && row.dataset.size !== size;
    });
  });

  const tourDialog = document.querySelector('#tour-dialog');
  const tourFrame = tourDialog.querySelector('iframe');
  const tourTitle = tourDialog.querySelector('#tour-title');
  const tourLink = tourDialog.querySelector('a');
  let tourTrigger;
  document.addEventListener('click', event => {
    const button = event.target.closest('button[data-tour]');
    const type = button?.dataset.tour;
    if (!type || !tours[type]) return;
    tourTrigger = button;
    tourTitle.textContent = type + ' 공식 E-모델하우스';
    tourFrame.title = tourTitle.textContent;
    tourFrame.src = tours[type];
    tourLink.href = tours[type];
    tourDialog.showModal();
  });
  tourDialog.querySelector('[data-close]').addEventListener('click', () => tourDialog.close());
  tourDialog.addEventListener('click', event => {
    if (event.target === tourDialog) tourDialog.close();
  });
  tourDialog.addEventListener('close', () => {
    tourFrame.removeAttribute('src');
    tourTrigger?.focus({ preventScroll: true });
  });

  for (const name of ['film', 'layout']) {
    const dialog = document.querySelector('#' + name + '-dialog');
    const video = dialog.querySelector('video');
    const image = dialog.querySelector('img');
    const trigger = document.querySelector('[data-open-' + name + ']');
    trigger.addEventListener('click', () => {
      if (image) image.loading = 'eager';
      dialog.showModal();
      if (video) {
        if (video.dataset.poster && !video.poster) video.poster = video.dataset.poster;
        if (video.readyState === 0) {
          video.preload = 'auto';
          video.load();
        }
        video.play().catch(() => {});
      }
    });
    dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener('close', () => {
      if (video) video.pause();
      trigger.focus({ preventScroll: true });
    });
  }
})();
