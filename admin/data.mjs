// 관리자 화면 숫자. Vercel Web Analytics API 에서 읽는다.
// https://vercel.com/docs/analytics/web-analytics-api
// 열쇠는 Vercel 환경 변수 ADMIN_VERCEL_TOKEN(이 프로젝트 전용 토큰). 서버에서만 쓰고 화면으로 보내지 않는다.
import { CONTACT_EVENT, DEEPER_EVENT } from '../scripts/analytics.mjs';

const BASE = 'https://api.vercel.com/v1/query/web-analytics';
const DAY = 86_400_000;
export const RANGES = [7, 30, 90];
// 방문 기록이 처음부터 다 있는 첫날(기록은 2026-12-10 에 켰다). 그 전이 섞인 기간과는 비교하지 않는다.
const RECORD_FROM = Date.parse('2026-12-11T00:00:00Z');

export class DataError extends Error {
  constructor(kind) { super(kind); this.kind = kind; }
}

const iso = (ms) => new Date(ms).toISOString();

// Vercel 은 하루를 세계 표준시(한국 오전 9시)로 끊는다. 오늘을 포함해 days 일.
// 지난 기간은 같은 길이만큼 앞으로 옮긴다. 오늘이 덜 지났으면 지난 기간도 같은 시각까지만 센다.
export function periods(days, now = Date.now()) {
  const from = Math.floor(now / DAY) * DAY - (days - 1) * DAY;
  return { from, to: now, prevFrom: from - days * DAY, prevTo: now - days * DAY };
}

export function client({ token, project, fetchImpl = fetch }) {
  return async (path, params) => {
    const url = new URL(`${BASE}/${path}`);
    url.searchParams.set('projectId', project);
    for (const [key, value] of Object.entries(params)) if (value !== undefined) url.searchParams.set(key, String(value));
    let res;
    try {
      res = await fetchImpl(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) });
    } catch {
      throw new DataError('network');
    }
    if (res.status === 401 || res.status === 403) throw new DataError('auth');
    if (!res.ok) throw new DataError(`http-${res.status}`);
    return (await res.json()).data;
  };
}

const change = (now, before) => (before > 0 ? Math.round(((now - before) / before) * 100) : null);

const PAGES = {
  '/': '첫 화면', '/ax': '제조 AX', '/ax/ledger': '매입대장', '/video': '영상 제작', '/advertising': '광고',
  '/web/construction': '건설·분양', '/munsuro-vista': '문수로 비스타', '/web/tindica': '틴디카', '/local': '매장 마케팅',
  '/store': '매장 운영', '/web/comeup': '컴업', '/ai': 'AI 업무 자동화', '/content': '디지털 콘텐츠', '/web': '웹·분양',
};
export function pageName(path) {
  const clean = String(path ?? '').split('?')[0].replace(/\/index\.html$/, '/').replace(/\/+$/, '') || '/';
  return PAGES[clean] ?? clean;
}
export function sourceName(host) {
  const h = String(host ?? '').toLowerCase().replace(/^www\./, '');
  if (!h) return null;
  if (/(^|\.)naver\.com$/.test(h)) return '네이버';
  if (/(^|\.)google\./.test(h)) return '구글';
  if (/(^|\.)daum\.net$/.test(h)) return '다음';
  if (/(^|\.)bing\.com$/.test(h)) return '빙';
  if (/(^|\.)(chatgpt|openai)\.com$/.test(h)) return '챗GPT';
  if (/(^|\.)perplexity\.ai$/.test(h)) return '퍼플렉시티';
  if (/(^|\.)instagram\.com$/.test(h)) return '인스타그램';
  if (/(^|\.)kakao\.com$/.test(h)) return '카카오';
  if (/(^|\.)worksmobile\.com$/.test(h)) return '네이버웍스 메일';
  return h;
}
const regions = new Intl.DisplayNames(['ko'], { type: 'region' });
export function countryName(code) {
  try { return regions.of(code); } catch { return code || '알 수 없음'; }
}

// 같은 이름끼리 더하고 많은 순서로. 이름이 없는 줄(null)은 뺀다.
export function ranked(rows, key, name) {
  const sum = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const label = row[key] === 'Others' ? '그 밖' : name(row[key]);
    if (label === null) continue;
    sum.set(label, (sum.get(label) ?? 0) + (row.visitors ?? 0));
  }
  return [...sum].map(([label, value]) => ({ label, value })).filter((x) => x.value > 0).sort((a, b) => b.value - a.value);
}

// 막대: 7일·30일은 하루 하나, 90일은 7일씩 묶는다. 묶은 값은 하루 방문자를 더한 것이다.
export function bars(rows, days, { from }) {
  const byDay = new Map((Array.isArray(rows) ? rows : []).map((r) => [Math.floor(Date.parse(r.timestamp) / DAY), r.visitors ?? 0]));
  const first = Math.floor(from / DAY);
  const list = Array.from({ length: days }, (_, i) => ({ start: (first + i) * DAY, value: byDay.get(first + i) ?? 0, last: i === days - 1 }));
  if (days <= 31) return list;
  const out = [];
  for (let end = list.length; end > 0; end -= 7) {
    const part = list.slice(Math.max(0, end - 7), end);
    out.unshift({ start: part[0].start, value: part.reduce((a, x) => a + x.value, 0), last: end === list.length });
  }
  return out;
}

export async function loadDashboard(query, days, now = Date.now()) {
  const p = periods(days, now);
  const range = { since: iso(p.from), until: iso(p.to) };
  const before = { since: iso(p.prevFrom), until: iso(p.prevTo) };
  const event = (name) => `eventName eq '${name}'`;

  const [total, prev, daily, pages, sources, countries, contact, deeperDays] = await Promise.all([
    query('visits/count', range),
    query('visits/count', before),
    query('visits/aggregate', { ...range, by: 'day', limit: 100 }),
    query('visits/aggregate', { ...range, by: 'requestPath', limit: 30 }),
    query('visits/aggregate', { ...range, by: 'referrerHostname', limit: 30 }),
    query('visits/aggregate', { ...range, by: 'country', limit: 10 }),
    query('events/count', { ...range, filter: event(CONTACT_EVENT) }),
    query('events/aggregate', { ...range, by: 'day', limit: 100, filter: event(DEEPER_EVENT) }),
  ]);

  // 바로 나감: Vercel API 가 주지 않아서 '두 화면째' 이벤트로 직접 센다.
  // 기록이 시작된 다음 날부터만 센다(시작한 날은 하루가 덜 찼다).
  let bounce = null;
  const firstEvent = Math.min(...(Array.isArray(deeperDays) ? deeperDays : []).filter((r) => r.count > 0).map((r) => Date.parse(r.timestamp)));
  if (Number.isFinite(firstEvent)) {
    const start = firstEvent <= p.from ? p.from : firstEvent + DAY;
    if (start < p.to) {
      const part = { since: iso(start), until: iso(p.to) };
      const [all, deeper] = await Promise.all([
        query('visits/count', part),
        query('events/count', { ...part, filter: event(DEEPER_EVENT) }),
      ]);
      if (all.visitors > 0) bounce = { rate: Math.round((1 - Math.min(deeper.visitors, all.visitors) / all.visitors) * 100), since: start > p.from ? start : null };
    }
  }

  const comparable = p.prevFrom >= RECORD_FROM;
  return {
    days,
    visitors: total.visitors, visitorsChange: comparable ? change(total.visitors, prev.visitors) : null,
    pageviews: total.pageviews, pageviewsChange: comparable ? change(total.pageviews, prev.pageviews) : null,
    bounce,
    contacts: contact.count,
    chart: bars(daily, days, p),
    pages: ranked(pages, 'requestPath', pageName),
    sources: ranked(sources, 'referrerHostname', sourceName),
    countries: ranked(countries, 'country', countryName),
  };
}
