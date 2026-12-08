import { localize } from './locale.js?v=3';

// Page behaviour: process demo state machine (View Transitions) and track deep links.
// Everything here is progressive: the HTML already shows the finished step of the
// first example, real links and final numbers.

// the page head sets html.motion (prefers-reduced-motion, or ?motion=on)
const reduce = { get matches() { return !document.documentElement.classList.contains('motion'); } };

/* ---------- process demo ---------- */

// Each example only shows a step that exists today. Names, numbers and dates are made up.
const EXAMPLES = {
  ax: {
    steps: ['서류 도착', '읽고 합계 대조', '담당자 확인', '대장에 추가'],
    inKind: '거래명세서 PDF',
    inTitle: '거래명세서',
    inBody: '공급자 가상정밀 · 품목 4건',
    aiWhere: '브라우저 안에서 읽기',
    fields: [
      ['거래일자', '2026-12-02'],
      ['공급자', '가상정밀'],
      ['문서번호', 'TS-1202-07'],
      ['금액', '1,240,000 + 124,000 = 1,364,000'],
    ],
    checkWho: '담당자',
    checkWait: '확인 전',
    checkOn: '합계가 다르거나 중복이면 멈춤',
    checkDone: '확인 후 추가',
    outWhere: '매입대장 엑셀',
    outWait: '확인 전에는 추가하지 않음',
    outRow: '12-02 · 가상정밀 · TS-1202-07 · 1,364,000원',
    note: '회사·번호·금액은 가상입니다. 데모는 확인이 필요한 값이 있으면 대장에 넣지 않고 멈춥니다.',
    link: ['/ax/#purchase-ledger', '매입대장 데모 실행', '↗'],
  },
  store: {
    steps: ['사진 도착', '글 초안 작성', '사장님 승인', '세 곳에 게시'],
    inKind: '사장님이 보낸 사진',
    inTitle: '사진 1장 · 메모 한 줄',
    inBody: '“오늘부터 겨울 메뉴 시작해요.”',
    aiWhere: '글 초안 쓰기',
    fields: [
      ['제목', '순위가 낮은 검색어를 넣어서'],
      ['본문', '사진 설명 · 메뉴 · 영업시간'],
      ['올릴 곳', '블로그 · 플레이스 소식 · 구글 지도'],
      ['올릴 때', '다음 날 아침'],
    ],
    checkWho: '사장님',
    checkWait: '승인 전',
    checkOn: '초안 확인',
    checkDone: '승인',
    outWhere: '블로그 · 플레이스 · 구글 지도',
    outWait: '승인 전에는 올리지 않음',
    outRow: '다음 날 아침 세 곳에 게시 · 못 올리면 그날 아침 알림',
    note: '식당 한 곳에서 매일 이렇게 올리고 있습니다. 사진과 메뉴는 예시입니다.',
    link: ['#store', '운영 기록 보기', ''],
  },
  forwarding: {
    steps: ['서류 도착', '읽고 ERP 입력', '담당자 검토·승인', 'ERP에 남음'],
    inKind: 'B/L · 인보이스 · 데빗노트',
    inTitle: 'B/L',
    inBody: '메일로 들어온 선적 서류',
    aiWhere: '선적 서류에서',
    fields: [
      ['B/L 번호', 'EXAMPLE-0001'],
      ['선적 → 도착', '부산 → 예시항'],
      ['ERP 입력', '쓰던 화면에 그대로'],
      ['다시 대조', '저장한 값 ↔ 원문'],
    ],
    checkWho: '담당자',
    checkWait: '검토 전',
    checkOn: '예외와 미확정 건 검토',
    checkDone: '승인',
    outWhere: '쓰던 ERP',
    outWait: '승인 전',
    outRow: 'B/L 한 건 입력 완료',
    note: '가상 선적 서류로 만든 처리 예시입니다.',
    link: ['#forwarding', '포워딩 서류 보기', ''],
  },
};
const ORDER = ['ax', 'store', 'forwarding'];
const STEP_MS = [2400, 3000, 3000, 3800];

function textsFor(ex, step) {
  const e = EXAMPLES[ex];
  return {
    s0: e.steps[0],
    s1: e.steps[1],
    s2: e.steps[2],
    s3: e.steps[3],
    inKind: e.inKind,
    inTitle: e.inTitle,
    inBody: e.inBody,
    aiWhere: e.aiWhere,
    checkWho: e.checkWho,
    checkState: step < 2 ? e.checkWait : step === 2 ? e.checkOn : e.checkDone,
    outWhere: e.outWhere,
    outRow: step < 3 ? e.outWait : e.outRow,
    note: e.note,
  };
}

const stage = document.querySelector('[data-stage]');
const demo = stage ? initDemo(stage) : null;

function initDemo(stage) {
  const slots = {};
  stage.querySelectorAll('[data-text]').forEach((el) => {
    (slots[el.dataset.text] ||= []).push(el);
  });
  const fieldsEl = stage.querySelector('[data-fields]');
  const linkEl = stage.querySelector('[data-demo-link]');
  const live = stage.querySelector('[data-live]');
  const tabs = [...stage.querySelectorAll('[data-example-btn]')];
  const gotos = [...stage.querySelectorAll('[data-goto]')];
  const playBtn = stage.querySelector('[data-play]');
  const playLabel = stage.querySelector('[data-play-label]');

  // reveal JS-only controls
  stage.querySelectorAll('[data-js-only]').forEach((el) => { el.hidden = false; });
  gotos.forEach((b) => { b.disabled = false; });

  let example = stage.dataset.example || 'ax';
  let step = Number(stage.dataset.step || 3);
  let drawnFields = example;
  let userPaused = reduce.matches;
  let inView = false;
  let timer = 0;

  function drawFields(ex) {
    if (!fieldsEl || drawnFields === ex) return;
    drawnFields = ex;
    const frag = document.createDocumentFragment();
    EXAMPLES[ex].fields.forEach(([k, v], i) => {
      const row = document.createElement('div');
      row.style.setProperty('--f', String(i));
      const dt = document.createElement('dt');
      dt.textContent = localize(k);
      const dd = document.createElement('dd');
      dd.textContent = localize(v);
      row.append(dt, dd);
      frag.append(row);
    });
    fieldsEl.replaceChildren(frag);
  }

  function apply(nextExample, nextStep) {
    example = nextExample;
    step = nextStep;
    stage.dataset.example = example;
    stage.dataset.step = String(step);
    stage.style.setProperty('--step-dur', `${STEP_MS[step]}ms`);
    const t = textsFor(example, step);
    for (const key in slots) {
      if (key in t) slots[key].forEach((el) => { el.textContent = localize(t[key]); });
    }
    drawFields(example);
    if (linkEl) {
      const [href, label, arrow] = EXAMPLES[example].link;
      linkEl.href = href;
      linkEl.textContent = localize(label) + (arrow ? ' ' : '');
      const a = document.createElement('span');
      a.setAttribute('aria-hidden', 'true');
      a.textContent = arrow;
      linkEl.append(a);
    }
    tabs.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.exampleBtn === example)));
    gotos.forEach((b) => {
      if (Number(b.dataset.goto) === step) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
    });
  }

  function render(nextExample, nextStep, announce) {
    const same = nextExample === example && nextStep === step;
    const update = () => apply(nextExample, nextStep);
    if (!same && document.startViewTransition && !reduce.matches && inView && !document.hidden) {
      try {
        const vt = document.startViewTransition(update);
        // a newer step can skip this one; that is expected, not an error
        vt.ready.catch(() => {});
        vt.finished.catch(() => {});
        vt.updateCallbackDone.catch(() => {});
      } catch (_) { update(); }
    } else {
      update();
    }
    if (announce && live) {
      const t = textsFor(nextExample, nextStep);
      const number = nextStep + 1;
      const stepLabel = document.documentElement.lang === 'ko' ? number + '단계' : localize('단계') + ' ' + number;
      live.textContent = [stepLabel, localize(t['s' + nextStep]), localize(t.checkWho) + ' ' + localize(t.checkState)].join('. ') + '.';
    }
  }

  // without motion, autoplay starts paused but the play button still works
  function playing() { return !userPaused && inView && !document.hidden; }

  function schedule() {
    clearTimeout(timer);
    stage.dataset.playing = String(playing());
    if (!playing()) return;
    timer = setTimeout(() => {
      if (step < 3) {
        render(example, step + 1, false);
      } else {
        const next = ORDER[(ORDER.indexOf(example) + 1) % ORDER.length];
        render(next, 0, false);
      }
      schedule();
    }, STEP_MS[step]);
  }

  function setPaused(p) {
    userPaused = p;
    if (playBtn) {
      playBtn.setAttribute('aria-pressed', String(!p));
      if (playLabel) playLabel.textContent = localize(p ? '자동 재생' : '일시정지');
    }
    schedule();
  }

  tabs.forEach((b) => b.addEventListener('click', () => {
    render(b.dataset.exampleBtn, reduce.matches ? 3 : 0, true);
    schedule();
  }));
  gotos.forEach((b) => b.addEventListener('click', () => {
    render(example, Number(b.dataset.goto), true);
    setPaused(true);
  }));
  if (playBtn) playBtn.addEventListener('click', () => setPaused(!userPaused));

  apply(example, step);
  setPaused(userPaused);

  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      const was = inView;
      inView = entries[0].isIntersecting;
      if (inView && !was && !userPaused && !reduce.matches) {
        // start each viewing from the document arriving
        apply(example, 0);
      }
      schedule();
    }, { threshold: 0.35 }).observe(stage);
  }
  document.addEventListener('visibilitychange', schedule);

  // used by track cards and deep links: show one example from its first step
  return {
    select(ex, fromStart) {
      if (!EXAMPLES[ex]) return;
      apply(ex, fromStart && !reduce.matches ? 0 : 3);
      schedule();
    },
  };
}

/* ---------- track deep links ---------- */

// A member can send /web/comeup/#ax after a meeting: the page opens on that card,
// and the process demo above already shows the matching example.
function syncFromHash() {
  const id = location.hash.slice(1);
  if (demo && EXAMPLES[id]) demo.select(id, false);
  const target = document.getElementById(id);
  const disclosure = target?.closest('[data-landing-detail]');
  if (disclosure && !disclosure.open) {
    disclosure.open = true;
    requestAnimationFrame(() => target.scrollIntoView());
  }
}
syncFromHash();
addEventListener('hashchange', syncFromHash);

document.querySelectorAll('[data-demo]').forEach((a) => {
  a.addEventListener('click', () => {
    if (demo) demo.select(a.dataset.demo, true);
  });
});
