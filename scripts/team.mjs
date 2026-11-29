// 카테고리 폴더(public/<slug>/)의 category.json 을 읽어 메인 화면 "하는 일" 카드를 엮는 공용 코드.
// build.mjs(배포용)와 preview.mjs(미리보기)가 같이 쓴다.
import fs from 'node:fs';
import path from 'node:path';

export const START_MARK = '<!--CATEGORIES-START-->';
export const END_MARK = '<!--CATEGORIES-END-->';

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

function card(c) {
  const points = (c.points ?? []).filter(Boolean).slice(0, 4);
  const cases = (c.cases ?? []).filter((x) => x?.label && safeUrl(x.url)).slice(0, 3);
  return [
    '<article class="service">',
    `<div class="symbol" aria-hidden="true">${esc(c.symbol || '✳')}</div>`,
    `<h3>${esc(c.title)}</h3>`,
    `<p>${esc(c.tagline)}</p>`,
    points.length ? `<ul>${points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : '',
    ...cases.map((x) => `<p><a href="${esc(safeUrl(x.url))}"><strong>${esc(x.label)}</strong></a></p>`),
    c.published === true ? `<p><a class="more" href="/${esc(c.dir)}/">자세히 보기 →</a></p>` : '',
    '</article>',
  ].join('');
}

// 메인 화면: 표시 사이의 카드들을 카테고리 자료로 바꿔 끼운다.
export function renderHome(html) {
  const start = html.indexOf(START_MARK);
  const end = html.indexOf(END_MARK);
  if (start < 0 || end < start) return html;
  const cards = readCategories().filter((c) => !c.error).map(card).join('');
  return html.slice(0, start) + cards + html.slice(end + END_MARK.length);
}
