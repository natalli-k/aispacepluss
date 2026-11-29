(() => {
  const { plans, sources, tours } = window.project;
  document.querySelectorAll('[data-source]').forEach(link => {
    link.href = sources[link.dataset.source];
  });

  const navigation = document.querySelector('.nav');
  const menu = document.querySelector('.menu-button');
  function closeMenu() {
    delete navigation.dataset.open;
    menu.setAttribute('aria-expanded', 'false');
  }
  menu.addEventListener('click', () => {
    if (menu.getAttribute('aria-expanded') === 'true') {
      closeMenu();
      return;
    }
    navigation.dataset.open = '';
    menu.setAttribute('aria-expanded', 'true');
  });
  navigation.querySelectorAll('a').forEach(link => link.addEventListener('click', closeMenu));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
      closeMenu();
      menu.focus();
    }
  });

  const tabs = document.querySelector('.plan-tabs');
  const panel = document.querySelector('#plan-panel');
  const planImage = document.querySelector('#plan-image');
  const planCaption = document.querySelector('#plan-caption');
  const planViews = document.querySelector('.plan-views');
  const planOptions = document.querySelector('.plan-options');
  const planSheet = document.querySelector('#plan-sheet');
  const planTour = document.querySelector('.plan-tour');
  const optionLabels = ['확장 기본형', '확장 옵션형 1', '확장 옵션형 2'];
  let selectedPlan;
  let preferredView = 'iso';
  let optionIndex = 0;

  function renderPlanImage() {
    const hasPlan = Boolean(selectedPlan.asset);
    const isFlat = hasPlan && preferredView === 'flat';
    planImage.hidden = !hasPlan;
    planViews.hidden = !hasPlan;
    planOptions.hidden = !isFlat;
    planSheet.hidden = !hasPlan;
    panel.querySelector('.plan-figure').classList.toggle('plan-unavailable', !hasPlan);
    for (const button of planViews.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.view === preferredView));
    }
    if (!hasPlan) {
      planCaption.textContent = '68B 동·호별 평면은 공급공고와 견본주택에서 확인해 주세요.';
      return;
    }

    const label = selectedPlan.id === '68a' ? '68㎡ 공통 대표형' : selectedPlan.name;
    planSheet.href = 'assets/plan-' + selectedPlan.optionStem + '-sheet.webp';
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
    preferredView = button.dataset.view;
    renderPlanImage();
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
    button.addEventListener('click', () => selectPlan(plan.id));
    tabs.append(button);
  });

  function selectPlan(id) {
    const plan = plans.find(item => item.id === id);
    selectedPlan = plan;
    planTour.hidden = !tours[plan.name];
    planTour.dataset.tour = plan.name;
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
    selectPlan(plans[next].id);
    buttons[next].focus();
  });
  selectPlan('84a');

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
  galleryRooms.forEach(([type, room, file], index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = type + ' ' + room;
    button.setAttribute('aria-pressed', String(index === 0));
    button.addEventListener('click', () => {
      galleryChoices.querySelectorAll('button').forEach(item => {
        item.setAttribute('aria-pressed', String(item === button));
      });
      galleryImage.src = 'assets/' + file;
      galleryImage.alt = type + ' 견본주택 ' + room;
      galleryCaption.textContent = type + ' 견본주택 ' + room + ' · 전시 연출 및 선택품목 포함';
    });
    galleryChoices.append(button);
  });

  const availability = document.querySelector('#availability-list');
  plans.forEach(plan => {
    const row = document.createElement('a');
    row.href = '#residences';
    row.className = 'availability-row';
    row.setAttribute('aria-label', plan.name + ' 평면 정보');
    for (const label of [plan.name, '전용 ' + plan.exclusive + '㎡', '최초 ' + plan.homes + '세대', '평면 보기']) {
      const span = document.createElement('span');
      span.textContent = label;
      row.append(span);
    }
    row.addEventListener('click', () => {
      selectPlan(plan.id);
      document.getElementById('tab-' + plan.id).focus({ preventScroll: true });
    });
    availability.append(row);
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
    const trigger = document.querySelector('[data-open-' + name + ']');
    trigger.addEventListener('click', () => {
      dialog.showModal();
      if (video) {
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
