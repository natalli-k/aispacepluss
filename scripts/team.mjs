// 팀원 폴더(public/team/<slug>/)를 읽어 메인 화면 카드와 /team/ 목록을 만드는 공용 코드.
// build.mjs(배포용)와 preview.mjs(미리보기)가 같이 쓴다.
import fs from 'node:fs';
import path from 'node:path';

export const TEAM_DIR = path.join('public', 'team');
export const HOME_MARK = '<!--TEAM-->';
export const NAV_MARK = '<!--TEAM-NAV-->';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function readMembersConfig() {
  return JSON.parse(fs.readFileSync(path.join('team', 'members.json'), 'utf8'));
}

// 팀원 폴더의 profile.json 을 모두 읽는다. 형식이 틀린 파일은 error 에 담는다.
export function readProfiles() {
  if (!fs.existsSync(TEAM_DIR)) return [];
  return fs.readdirSync(TEAM_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => {
      const file = path.join(TEAM_DIR, d.name, 'profile.json');
      try {
        return { slug: d.name, ...JSON.parse(fs.readFileSync(file, 'utf8')), dir: d.name };
      } catch (error) {
        return { slug: d.name, dir: d.name, error: String(error.message || error) };
      }
    })
    .sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.dir.localeCompare(b.dir));
}

export const publishedProfiles = () => readProfiles().filter((p) => !p.error && p.published === true);

function cards(list) {
  return list.map((p) => `<article class="service"><h3><a href="/team/${esc(p.dir)}/">${esc(p.name)}</a></h3><p><strong>${esc(p.role)}</strong></p><p>${esc(p.summary)}</p></article>`).join('');
}

// 메인 화면: 공개(published)한 팀원이 있을 때만 "함께 만드는 사람들" 구역과 메뉴를 넣는다.
export function renderHome(html) {
  const list = publishedProfiles();
  const section = list.length
    ? `<section class="section" id="team"><p class="eyebrow">WHO WE ARE</p><h2>함께 만드는 사람들</h2><div class="services">${cards(list)}</div></section>`
    : '';
  const nav = list.length ? '<a href="#team">팀</a>' : '';
  return html.replace(HOME_MARK, section).replace(NAV_MARK, nav);
}

// /team/ 목록 화면. 전체 조율 전이라 검색에는 안 나가게(noindex) 둔다.
export function renderTeamIndex() {
  const list = publishedProfiles();
  const body = list.length ? `<div class="services">${cards(list)}</div>` : '<p class="lead">팀원 소개를 준비하고 있습니다.</p>';
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>팀 | AI SPACE PLUSS</title><link rel="icon" href="/favicon.svg"><style>*{box-sizing:border-box}body{margin:0;color:#122e2b;background:#f5f8f7;font:17px/1.7 -apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Noto Sans KR',sans-serif}a{color:inherit;text-decoration:none}header{max-width:1280px;margin:auto;padding:26px 5%}.brand{font-size:19px;font-weight:850;letter-spacing:-.5px}.brand span{color:#288477}.section{max-width:1280px;margin:auto;padding:50px 5% 90px}.eyebrow{font-size:14px;letter-spacing:2px;font-weight:750;color:#288477}h1{font-size:clamp(30px,3.5vw,46px);line-height:1.35;letter-spacing:-1.5px;margin:15px 0 25px}.lead{color:#60746e}.services{display:grid;grid-template-columns:repeat(3,1fr);gap:30px;margin-top:40px}.service{padding-top:25px;border-top:2px solid #c1d6cb}h3{font-size:23px;margin:12px 0}.service p{color:#60746e;font-size:16px}a:focus-visible{outline:3px solid #2e8c77;outline-offset:5px}@media(max-width:750px){.services{grid-template-columns:1fr}}</style></head><body><header><a class="brand" href="/" aria-label="AI SPACE PLUSS 홈">AI SPACE <span>PLUSS</span></a></header><main class="section"><p class="eyebrow">WHO WE ARE</p><h1>함께 만드는 사람들</h1>${body}</main></body></html>`;
}
