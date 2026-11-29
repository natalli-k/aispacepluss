// 카테고리 폴더(public/<slug>/)의 category.json 을 읽어 메인 화면 "하는 일" 카드를 엮는 공용 코드.
// build.mjs(배포용)와 preview.mjs(미리보기)가 같이 쓴다.
import fs from 'node:fs';
import path from 'node:path';

export const START_MARK = '<!--CATEGORIES-START-->';
export const END_MARK = '<!--CATEGORIES-END-->';
export const FEATURED_MARK = '<!--FEATURED-->';
export const NAV_MARK = '<!--NAV-FEATURED-->';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// team/members.json : 카테고리(slug)와 담당자(GitHub 아이디)를 잇는 표
export function readMembersConfig() {
  return JSON.parse(fs.readFileSync(path.join('team', 'members.json'), 'utf8'));
}

// 카테고리마다 category.json 을 읽는다. 형식이 틀리면 error 에 담는다.
export function readCategories() {
  return readMembersConfig().members
    .map((m, i) => {
      const dir = path.join('public', m.slug);
      try {
        const data = JSON.parse(fs.readFileSync(path.join(dir, 'category.json'), 'utf8'));
        return { order: i + 1, ...data, dir: m.slug, owner: m.github };
      } catch (error) {
        return { slug: m.slug, dir: m.slug, order: i + 1, error: String(error.message || error) };
      }
    })
    .sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
}

// 안전한 링크만 통과: 사이트 안 주소(/…)나 https 주소
const safeUrl = (u) => (/^\/[^/]/.test(String(u)) || /^https:\/\//.test(String(u)) ? String(u) : null);

function card(c, home) {
  const points = home ? [] : (c.points ?? []).filter(Boolean).slice(0, 4);
  const cases = home ? [] : (c.cases ?? []).filter((x) => x?.label && safeUrl(x.url)).slice(0, 3);
  const url = safeUrl(home?.url) ?? (c.published === true ? `/${c.dir}/` : null);
  return [
    '<article class="service">',
    `<div class="symbol" aria-hidden="true">${esc(c.symbol || '✳')}</div>`,
    `<h3>${esc(home?.title ?? c.title)}</h3>`,
    `<p>${esc(home?.tagline ?? c.tagline)}</p>`,
    points.length ? `<ul>${points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : '',
    ...cases.map((x) => `<p><a class="more" href="${esc(safeUrl(x.url))}">${esc(x.label)} →</a></p>`),
    url ? `<p><a class="more" href="${esc(url)}">${esc(home?.label ?? '자세히 보기')} →</a></p>` : '',
    '</article>',
  ].join('');
}

// 카테고리가 메인에 크게 내보이는 작업(category.json 의 featured). 그림 + 제목 + 글 + 버튼.
export function featuredList() {
  return readCategories().filter((c) => !c.error).flatMap((c) => (c.featured ?? []).filter((f) => f?.id && f?.title && safeUrl(f.url)).slice(0, 2));
}

function feature(f) {
  const url = esc(safeUrl(f.url));
  const image = safeUrl(f.image);
  const video = image && safeUrl(f.video?.src);
  const copy = `<div${video ? ' class="feature-film__copy"' : ''}><p class="eyebrow">${esc(f.label || '')}</p><h3>${esc(f.title)}</h3><p>${esc(f.text || '')}</p><a class="cta" href="${url}">${esc(f.cta || '자세히 보기')}</a></div>`;
  const poster = image ? `<img src="${esc(image)}" alt="${esc(f.alt || '')}" loading="lazy" decoding="async">` : '';
  if (!video) {
    const linkedImage = poster ? `<a href="${url}" tabindex="-1" aria-hidden="true">${poster}</a>` : '';
    return `<div class="feature" id="${esc(f.id)}">${linkedImage}${copy}</div>`;
  }

  const mobileImage = safeUrl(f.video.mobileImage);
  const mobileVideo = safeUrl(f.video.mobile);
  const mobileSource = mobileImage ? `<source media="(max-width: 640px)" srcset="${esc(mobileImage)}">` : '';
  const mobileData = mobileVideo ? ` data-mobile="${esc(mobileVideo)}"` : '';
  return `<div class="feature feature--film" id="${esc(f.id)}" data-feature-film>
    <a class="feature-film__media" href="${url}" tabindex="-1" aria-hidden="true">
      <picture>${mobileSource}${poster}</picture>
      <video muted playsinline loop preload="none" data-src="${esc(video)}"${mobileData}></video>
    </a>
    ${copy}
    <button class="feature-film__toggle" type="button" aria-label="미리보기 영상 재생" hidden></button>
  </div>`;
}

// 메인 화면: 표시 사이의 카드들을 카테고리 자료로 바꿔 끼운다.
export function renderHome(html) {
  const start = html.indexOf(START_MARK);
  const end = html.indexOf(END_MARK);
  if (start < 0 || end < start) return html;
  const categories = readCategories().filter((c) => !c.error);
  const selection = readMembersConfig().homeCategories;
  const cards = selection
    ? selection.map((entry) => card(categories.find((c) => c.dir === entry.slug), entry)).join('')
    : categories.map((c) => card(c)).join('');
  const list = featuredList();
  const nav = (html.match(/<nav[\s\S]*?<\/nav>/) || [''])[0];
  const page = (html.slice(0, start) + cards + html.slice(end + END_MARK.length))
    .replace(FEATURED_MARK, list.map(feature).join(''))
    // 메뉴에 이미 같은 곳으로 가는 링크가 있으면 또 넣지 않는다.
    .replace(NAV_MARK, list.filter((f) => !nav.includes(`href="${safeUrl(f.url)}"`)).map((f) => `<a href="#${esc(f.id)}">${esc(f.label || f.title)}</a>`).join(''));
  return list.some(f => safeUrl(f.image) && safeUrl(f.video?.src))
    ? page.replace('</head>', '<link rel="stylesheet" href="/featured-film.css"><script defer src="/featured-film.js"></script></head>')
    : page;
}
