// 관리자 화면 그리기. 바깥에서 온 글자(주소, 들어온 곳)는 모두 esc 를 거친다.
import { RANGES } from './data.mjs';

export const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (v) => Number(v).toLocaleString('ko-KR');

const CSS = `
@font-face{font-family:"Admin Figures";src:url("/web/comeup/display.woff") format("woff");font-weight:200 900;font-display:swap;unicode-range:U+25,U+2C,U+30-39}
:root{--bg:#f6f6f1;--fg:#151a26;--fg2:rgb(21 26 38/.76);--fg3:rgb(21 26 38/.64);--line:rgb(21 26 38/.12);--act:#2346b8;--good:#1f7a45;--bad:#b3261e}
*{box-sizing:border-box;margin:0}
body{background:var(--bg);color:var(--fg);font:400 15px/1.55 "Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",sans-serif;word-break:keep-all;overflow-wrap:anywhere}
header,main{max-width:480px;margin:0 auto}
header{display:flex;justify-content:space-between;align-items:center;min-height:56px;padding:0 24px;border-bottom:1px solid var(--line)}
header button{background:none;border:0;color:var(--fg2);font:inherit;font-size:14px;min-height:44px;padding:0 0 0 16px;cursor:pointer}
main{padding:0 24px 40px}
section{padding:28px 0;border-bottom:1px solid var(--line)}section:last-child{border:0}
h1{font-size:15px;font-weight:600}h2{font-size:17px;font-weight:600}
.sub,.note{color:var(--fg2);font-size:14px;margin-top:4px}.sub{color:var(--fg3)}.rows+.tail,details+.tail{margin-top:16px}
a{color:var(--act)}a:focus-visible,button:focus-visible,input:focus-visible,summary:focus-visible{outline:2px solid var(--act);outline-offset:2px}
.seg{display:grid;grid-template-columns:repeat(3,1fr);border:1px solid var(--line);border-radius:10px;padding:4px;margin-top:24px}
.seg a{text-align:center;height:44px;line-height:44px;font-size:14px;font-weight:500;border-radius:6px;color:var(--fg);text-decoration:none}
.seg a:hover{background:rgb(21 26 38/.06)}.seg a[aria-current]{background:var(--fg);color:var(--bg)}
.fig{font-family:"Admin Figures","Apple SD Gothic Neo",serif;font-weight:400}.fig small{font-family:"Apple SD Gothic Neo","Noto Sans KR",sans-serif;font-size:.42em;margin-left:3px;font-weight:500}
.big{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 12px;margin:4px 0 12px}.big .fig{font-size:56px;line-height:1.1}
.chg{font-size:13px;color:var(--fg2)}.chg em{font-style:normal;font-weight:600}.bad{color:var(--bad)}.good{color:var(--good)}
.two{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-top:24px}.two .fig{display:block;font-size:34px;line-height:1.3}
svg{display:block;width:100%;height:auto;margin-top:8px}.b{fill:var(--act)}.now{fill:rgb(35 70 184/.45)}.hit{fill:transparent}.ax{stroke:rgb(21 26 38/.3)}
text{text-anchor:middle;font:500 13px "Apple SD Gothic Neo","Noto Sans KR",sans-serif;fill:var(--fg)}text.d{fill:var(--fg3);font-weight:400}
.rows{list-style:none;padding:0}.rows li{display:grid;grid-template-columns:1fr auto;gap:0 12px;padding-top:14px}.rows b{font-weight:600;font-variant-numeric:tabular-nums}
.rows i{grid-column:1/-1;height:6px;border-radius:0 4px 4px 0;background:var(--act);margin-top:6px;min-width:3px}
details{margin-top:8px}summary{color:var(--act);font-size:14px;font-weight:600;min-height:44px;line-height:44px;cursor:pointer}
.links{list-style:none;padding:0;margin-top:4px}.links a{display:flex;align-items:center;min-height:44px;font-weight:600;font-size:14px}
.alert{border-left:3px solid var(--bad);padding:4px 0 4px 14px;margin-top:24px}
form.login{padding-top:15vh}form.login h1{font-size:24px;margin-bottom:24px}label{display:block;font-weight:600;margin-bottom:8px}
input{width:100%;height:52px;border:1px solid rgb(21 26 38/.5);border-radius:10px;background:#fff;color:var(--fg);font-size:17px;padding:0 14px}
form.login button{width:100%;height:52px;margin-top:12px;border:0;border-radius:10px;background:var(--fg);color:var(--bg);font:600 16px "Apple SD Gothic Neo","Noto Sans KR",sans-serif;cursor:pointer}
form.login p{margin-top:12px;font-size:14px}`;

const page = (title, body) => `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>${title}</title><link rel="icon" href="/favicon.svg"><style>${CSS}</style></head><body>${body}</body></html>`;

export const loginPage = (message = '') => page('관리자 로그인 | 공간더하기', `<main><form class="login" method="post" action="/admin"><h1>공간더하기 관리자</h1><label for="pw">비밀번호</label><input id="pw" name="password" type="password" autocomplete="current-password" required autofocus${message ? ' aria-describedby="msg"' : ''}><button>들어가기</button>${message ? `<p id="msg" class="bad" role="alert">${esc(message)}</p>` : ''}</form></main>`);

const header = `<header><h1>공간더하기 관리자</h1><form method="post" action="/admin"><button name="logout" value="1">나가기</button></form></header>`;

const PERIOD = { 7: '그 앞 7일', 30: '그 앞 30일', 90: '그 앞 90일' };
const delta = (value, before) => (value === null ? '<span class="chg">비교할 기록 없음</span>'
  : value === 0 ? `<span class="chg">${before}과 같음</span>`
  : `<span class="chg"><em class="${value > 0 ? 'good' : 'bad'}">${value > 0 ? '▲' : '▼'} ${num(Math.abs(value))}%</em> ${before}보다</span>`);

const dayLabel = (ms) => { const d = new Date(ms); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`; };

function chart(list, days) {
  const W = 342; const H = 120; const top = 22; const step = W / list.length; const bw = Math.min(24, step - 2);
  const max = Math.max(1, ...list.map((x) => x.value));
  const every = list.length <= 7 ? 1 : list.length <= 13 ? 3 : 7;
  const peak = list.findIndex((x) => x.value === max);
  const marks = list.map((x, i) => {
    const h = (x.value / max) * (H - top); const cx = i * step + step / 2; const r = Math.min(4, bw / 2, h);
    const l = cx - bw / 2; const y = H - h;
    const name = days > 31 ? `${dayLabel(x.start)}부터 한 주` : dayLabel(x.start);
    const showValue = list.length <= 7 || i === peak;
    const showDay = x.last || (list.length - 1 - i) % every === 0;
    return `<g><title>${name}: ${num(x.value)}명</title>${h > 0 ? `<path class="${x.last ? 'now' : 'b'}" d="M${l.toFixed(1)} ${H}V${(y + r).toFixed(1)}q0 ${-r} ${r} ${-r}h${(bw - 2 * r).toFixed(1)}q${r} 0 ${r} ${r}V${H}z"/>` : ''}${showValue ? `<text x="${cx.toFixed(1)}" y="${(y - 7).toFixed(1)}">${num(x.value)}</text>` : ''}${showDay ? `<text class="d" x="${Math.min(W - 16, Math.max(14, cx)).toFixed(1)}" y="${H + 20}">${x.last ? (days > 31 ? '이번' : '오늘') : dayLabel(x.start)}</text>` : ''}<rect class="hit" x="${(i * step).toFixed(1)}" width="${step.toFixed(1)}" height="${H}"/></g>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H + 28}" role="img" aria-label="방문자: ${esc(list.map((x) => `${dayLabel(x.start)} ${x.value}명`).join(', '))}">${marks}<line class="ax" x2="${W}" y1="${H}" y2="${H}"/></svg>`;
}

function rows(list, unit, max, shown = 5) {
  const li = (x) => `<li><span>${esc(x.label)}</span><b>${num(x.value)}${unit}</b><i style="width:${Math.min(100, (x.value / max) * 100).toFixed(1)}%"></i></li>`;
  const rest = list.slice(shown);
  return `<ul class="rows">${list.slice(0, shown).map(li).join('')}</ul>${rest.length ? `<details><summary>더 보기 ${rest.length}개</summary><ul class="rows">${rest.map(li).join('')}</ul></details>` : ''}`;
}

const DASH = 'https://vercel.com/234-f90f/aispacepluss';
const vercelLinks = `<section><h2>AI 로봇·막은 접속</h2><p class="note">Vercel에서 봅니다.</p><ul class="links"><li><a href="${DASH}/observability/ai-traffic?period=30d" target="_blank" rel="noopener noreferrer">AI가 읽어 간 횟수</a></li><li><a href="${DASH}/firewall/traffic" target="_blank" rel="noopener noreferrer">막은 접속</a></li></ul></section>`;

const tabs = (days) => `<nav class="seg" aria-label="기간">${RANGES.map((d) => `<a href="/admin?d=${d}"${d === days ? ' aria-current="page"' : ''}>${d}일</a>`).join('')}</nav>`;

export function dashboardPage(d) {
  const before = PERIOD[d.days];
  const countryTotal = d.countries.reduce((a, x) => a + x.value, 0) || 1;
  const countries = d.countries.map((x) => ({ label: x.label, value: Math.round((x.value / countryTotal) * 100) }));
  const bounce = d.bounce
    ? `<span class="fig">${d.bounce.rate}%</span><span class="chg">한 화면만 봄${d.bounce.since ? `, ${dayLabel(d.bounce.since)}부터` : ''}</span>`
    : '<p class="note">모으는 중</p>';
  return page('관리자 | 공간더하기', `${header}<main>${tabs(d.days)}
<section><h2>문의</h2><p class="note">문의 버튼을 <b>${num(d.contacts)}번</b> 눌렀어요. 내용은 메일로 와요.</p></section>
<section><h2>방문자</h2><div class="big"><span class="fig">${num(d.visitors)}<small>명</small></span>${delta(d.visitorsChange, before)}</div>${chart(d.chart, d.days)}<p class="sub">하루는 오전 9시부터 셉니다</p>
<div class="two"><div><h2>본 화면 수</h2><span class="fig">${num(d.pageviews)}<small>번</small></span>${delta(d.pageviewsChange, before)}</div><div><h2>바로 나감</h2>${bounce}</div></div></section>
<section><h2>어디서 왔나</h2>${d.sources.length ? rows(d.sources, '명', d.sources[0].value) : '<p class="note">들어온 곳이 남은 방문이 없어요.</p>'}<p class="note tail">주소를 직접 치거나 링크로 오면 안 남아요.</p></section>
<section><h2>많이 본 화면</h2>${d.pages.length ? rows(d.pages, '명', d.pages[0].value) : '<p class="note">아직 없어요.</p>'}</section>
<section><h2>나라</h2>${countries.length ? rows(countries, '%', 100, 3) : '<p class="note">아직 없어요.</p>'}</section>
${vercelLinks}</main>`);
}

const REASON = {
  'no-token': 'Vercel 열쇠를 아직 안 넣었어요.',
  auth: 'Vercel 열쇠가 맞지 않거나 기간이 끝났어요.',
  network: 'Vercel이 답하지 않아요. 잠시 뒤 다시 열어 주세요.',
};
export const errorPage = (kind, days) => page('관리자 | 공간더하기', `${header}<main>${tabs(days)}<div class="alert" role="alert"><h2>숫자를 못 가져왔어요</h2><p class="note">${REASON[kind] ?? `Vercel 오류 (${esc(kind)})`}</p></div>${vercelLinks}</main>`);
