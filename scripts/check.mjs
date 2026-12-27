import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { GET as adminGet, POST as adminPost } from '../api/admin.mjs';
import { isSignedIn, sessionCookie } from '../admin/auth.mjs';
import { periods, bars, ranked, pageName, loadDashboard } from '../admin/data.mjs';
import { dashboardPage } from '../admin/view.mjs';
import { START_MARK, END_MARK, FEATURED_MARK, NAV_MARK, readMembersConfig, readCategories } from './team.mjs';
import { MARK as ANALYTICS_MARK, CONTACT_EVENT, SEARCH_EVENT, DEEPER_EVENT, analyticsScriptSrc, analyticsSnippet, addAnalytics } from './analytics.mjs';

// 1) 메인 화면과 검색용 파일
const html = fs.readFileSync('public/index.html', 'utf8');
assert.ok(html.includes('<html lang="ko">'));
assert.ok(html.includes('https://aispacepluss.com/'));
assert.ok(html.includes('name="description"'));
assert.ok(html.includes('google-site-verification'), '구글 소유 확인 태그가 빠졌습니다.');
assert.ok(html.includes('naver-site-verification'), '네이버 소유 확인 태그가 빠졌습니다.');
assert.ok(html.indexOf(START_MARK) >= 0 && html.indexOf(END_MARK) > html.indexOf(START_MARK), `메인 화면에 카테고리 카드 자리(${START_MARK} … ${END_MARK})가 빠졌습니다.`);
assert.ok(html.includes(FEATURED_MARK) && html.includes(NAV_MARK), '메인 화면에 크게 보여 줄 작업 자리 표시가 빠졌습니다.');
for (const file of ['favicon.svg', 'robots.txt', 'sitemap.xml']) assert.ok(fs.existsSync('public/' + file));
assert.ok(!html.includes('oai-authenticated-user'));

// 2) 카테고리 표
const config = readMembersConfig();
const slugs = config.members.map((m) => m.slug);
assert.equal(new Set(slugs).size, slugs.length, 'team/members.json: slug 가 겹칩니다.');
for (const m of config.members) {
  assert.match(m.slug, /^[a-z0-9-]+$/, `team/members.json: slug 형식 오류 (${m.slug})`);
  for (const p of m.paths ?? []) {
    assert.ok(/^public\/[A-Za-z0-9._-]+\/([A-Za-z0-9._-]+\/)*$/.test(p), `team/members.json: paths 는 public/<폴더>/ 꼴이어야 합니다 (${p})`);
    assert.ok(!slugs.some((s) => p.startsWith(`public/${s}/`)), `team/members.json: paths 가 카테고리 폴더와 겹칩니다 (${p})`);
  }
}

// 3) 카테고리 폴더
const MAX_FILE = 25 * 1024 * 1024; // 파일 하나 25MB까지
const SECRET = [/sk-[A-Za-z0-9_-]{20,}/, /gh[pousr]_[A-Za-z0-9]{30,}/, /AKIA[0-9A-Z]{16}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /xox[baprs]-[A-Za-z0-9-]{10,}/];
const TEXT = new Set(['.html', '.css', '.js', '.mjs', '.json', '.txt', '.md', '.svg', '.xml', '.vtt']);
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]));
const filled = (v) => typeof v === 'string' && v.trim().length > 0;

if (config.homeCategories !== undefined) {
  assert.ok(Array.isArray(config.homeCategories) && config.homeCategories.length > 0, 'homeCategories 는 비어 있지 않은 배열이어야 합니다.');
  const homeSlugs = config.homeCategories.map((entry) => entry.slug);
  assert.equal(new Set(homeSlugs).size, homeSlugs.length, '홈 카테고리 slug 가 겹칩니다.');
  const categories = new Map(readCategories().map((c) => [c.dir, c]));
  for (const entry of config.homeCategories) {
    const category = categories.get(entry.slug);
    assert.ok(category && !category.error, `홈 카테고리 ${entry.slug} 를 읽을 수 없습니다.`);
    for (const key of ['title', 'tagline', 'label']) {
      assert.ok(entry[key] === undefined || filled(entry[key]), `홈 카테고리 ${entry.slug} 의 ${key} 를 채워 주세요.`);
    }
    if (entry.url === undefined) {
      assert.ok(category.published === true, `홈 카테고리 ${entry.slug} 에 공개 페이지 또는 이동 주소가 필요합니다.`);
    } else {
      assert.match(entry.url, /^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*\/$/, `홈 카테고리 ${entry.slug} 의 이동 주소는 사이트 안의 경로여야 합니다.`);
      assert.ok(fs.existsSync(path.join('public', entry.url, 'index.html')), `홈 카테고리 ${entry.slug} 의 이동 페이지가 없습니다.`);
    }
  }
}

for (const c of readCategories()) {
  const where = `public/${c.dir}`;
  assert.ok(!c.error, `${where}/category.json 을 읽을 수 없습니다: ${c.error}`);
  assert.equal(c.slug, c.dir, `${where}/category.json 의 slug 는 폴더 이름과 같아야 합니다.`);
  // 메인 화면 카드에 항상 쓰이는 것
  assert.ok(filled(c.title), `${where}/category.json: title(카테고리 이름)을 채워야 합니다.`);
  assert.ok(filled(c.tagline), `${where}/category.json: tagline(핵심 한 줄)을 채워야 합니다.`);
  assert.ok(c.tagline.length <= 120, `${where}/category.json: tagline 은 120자 안으로 줄여 주세요(메인 카드용).`);
  assert.ok(Array.isArray(c.points ?? []) && (c.points ?? []).length <= 4, `${where}/category.json: points(핵심)는 4개까지입니다.`);
  for (const p of c.points ?? []) assert.ok(filled(p) && p.length <= 60, `${where}/category.json: points 한 줄은 60자 안으로 적어 주세요.`);
  for (const x of c.cases ?? []) assert.ok(filled(x?.label) && (/^\/[^/]/.test(x.url) || /^https:\/\//.test(x.url)), `${where}/category.json: cases 는 label 과 url(/… 또는 https://…)이 필요합니다.`);
  assert.ok((c.featured ?? []).length <= 2, `${where}/category.json: featured 는 2개까지입니다.`);
  for (const f of c.featured ?? []) {
    assert.match(String(f?.id), /^[a-z][a-z0-9-]*$/, `${where}/category.json: featured.id 는 영어 소문자로 적어 주세요.`);
    assert.ok(filled(f.title) && f.title.length <= 40, `${where}/category.json: featured.title 은 40자 안으로 적어 주세요.`);
    assert.ok(!f.text || f.text.length <= 160, `${where}/category.json: featured.text 는 160자 안으로 줄여 주세요.`);
    assert.ok(/^\/[^/]/.test(f.url) || /^https:\/\//.test(f.url), `${where}/category.json: featured.url 은 /… 또는 https://… 여야 합니다.`);
    if (f.image) assert.ok(/^\/[^/]/.test(f.image) && fs.existsSync(path.join('public', f.image)), `${where}/category.json: featured.image 파일이 없습니다 (${f.image}).`);
    if (f.video) {
      assert.ok(f.image, `${where}/category.json: 영상용 featured.image 가 필요합니다.`);
      for (const [key, asset] of [['src', f.video.src], ['mobile', f.video.mobile], ['mobileImage', f.video.mobileImage]]) {
        if (asset === undefined && key !== 'src') continue;
        const extension = key === 'mobileImage' ? /\.(webp|avif|jpe?g|png)$/i : /\.mp4$/i;
        assert.ok(filled(asset) && /^\/[\w/-]+\.[a-z0-9]+$/i.test(asset) && extension.test(asset) && fs.existsSync(path.join('public', asset)), `${where}/category.json: featured.video.${key} 에 공개 파일의 경로가 필요합니다.`);
      }
    }
  }
  if (c.published === true) assert.ok((c.points ?? []).length >= 1, `${where}/category.json: published 가 true 이면 points 를 1개 이상 적어야 합니다.`);

  const page = path.join('public', c.dir, 'index.html');
  assert.ok(fs.existsSync(page), `${where}/index.html 이 없습니다.`);
  const pageHtml = fs.readFileSync(page, 'utf8');
  assert.ok(/<html[^>]*lang="ko"/.test(pageHtml), `${where}/index.html: <html lang="ko"> 가 필요합니다.`);
  assert.ok(/<title>[^<]+<\/title>/.test(pageHtml), `${where}/index.html: <title> 이 필요합니다.`);
  assert.ok(/name="viewport"/.test(pageHtml), `${where}/index.html: 휴대폰 화면용 viewport 태그가 필요합니다.`);

  for (const file of walk(path.join('public', c.dir))) {
    assert.ok(fs.statSync(file).size <= MAX_FILE, `${file}: 파일이 너무 큽니다(25MB 초과).`);
    if (TEXT.has(path.extname(file).toLowerCase())) {
      const text = fs.readFileSync(file, 'utf8');
      for (const re of SECRET) assert.ok(!re.test(text), `${file}: 비밀값(키·토큰)으로 보이는 글자가 있습니다. 지워 주세요.`);
    }
  }
}

// 4) 방문 분석(Vercel Web Analytics) — 빌드가 dist 의 모든 페이지 머리에 넣는다
assert.equal(analyticsScriptSrc({}), '/_vercel/insights/script.js', '고유 경로가 없으면 기본 경로를 써야 합니다.');
assert.equal(
  analyticsScriptSrc({ VERCEL_OBSERVABILITY_CLIENT_CONFIG: '{"analytics":{"scriptSrc":"64af96b86432b6ec/script.js"}}' }),
  '/64af96b86432b6ec/script.js',
  'Vercel 이 앞 슬래시 없이 준 고유 경로에는 / 를 붙여야 합니다(하위 페이지 상대 경로 404).',
);
assert.equal(analyticsScriptSrc({ VERCEL_OBSERVABILITY_CLIENT_CONFIG: '{"analytics":{"scriptSrc":"/abc/script.js"}}' }), '/abc/script.js');
assert.equal(analyticsScriptSrc({ VERCEL_OBSERVABILITY_CLIENT_CONFIG: '깨진 값' }), '/_vercel/insights/script.js', '설정 값이 깨져도 기본 경로로 동작해야 합니다.');
assert.ok(analyticsSnippet({}).includes('window.va') && analyticsSnippet({}).includes('src="/_vercel/insights/script.js"'));
assert.ok(analyticsSnippet({}).includes('a[href^="mailto:"]') && analyticsSnippet({}).includes(`name: '${CONTACT_EVENT}'`), '문의 버튼(메일 링크) 클릭을 이벤트로 남겨야 합니다.');
assert.ok(analyticsSnippet({}).includes(`name: '${SEARCH_EVENT}'`) && analyticsSnippet({}).includes('document.referrer'), '검색엔진에서 들어온 검색어를 이벤트로 남겨야 합니다.');

// 공개 페이지에 분석 스크립트를 손으로 넣지 않는다(빌드가 넣는다. 두 번 들어가면 방문이 두 번 집계된다).
for (const file of walk('public').filter((f) => f.endsWith('.html'))) {
  assert.ok(!fs.readFileSync(file, 'utf8').includes('/_vercel/insights/'), `${file}: 방문 분석 스크립트는 빌드가 넣습니다. 페이지에 직접 넣지 마세요.`);
}

// 빌드 결과(dist)처럼: 모든 페이지 </head> 앞에 한 번만, Vercel 배포에서만
const sample = '<!doctype html>\n<html lang="ko"><head><title>t</title></head><body></body></html>';
const site = fs.mkdtempSync(path.join(os.tmpdir(), 'aispacepluss-check-'));
fs.mkdirSync(path.join(site, 'web'), { recursive: true });
fs.writeFileSync(path.join(site, 'index.html'), sample);
fs.writeFileSync(path.join(site, 'web', 'index.html'), sample);
assert.equal(addAnalytics(site, {}), 0, 'Vercel 배포가 아니면 스크립트를 넣지 않아야 합니다.');
assert.equal(addAnalytics(site, { VERCEL: '1' }), 2, '모든 페이지에 넣어야 합니다.');
assert.equal(addAnalytics(site, { VERCEL: '1' }), 0, '같은 페이지에 두 번 넣지 않아야 합니다.');
const page = fs.readFileSync(path.join(site, 'web', 'index.html'), 'utf8');
assert.equal(page.split(ANALYTICS_MARK).length - 1, 1, '분석 표시가 한 번만 있어야 합니다.');
assert.ok(page.indexOf(ANALYTICS_MARK) < page.indexOf('</head>'), '분석 스크립트는 </head> 앞에 넣어야 합니다.');
fs.rmSync(site, { recursive: true, force: true });

// 5) 관리자 화면(/admin) — 비밀번호 없이는 숫자가 안 보여야 한다
{
  const saved = { ...process.env };
  const url = 'https://aispacepluss.com/admin';
  const secret = 'check-only-' + Math.random().toString(36).slice(2).padEnd(10, 'x');
  const post = (fields, headers = {}) => adminPost(new Request(url, { method: 'POST', headers: { host: 'aispacepluss.com', origin: 'https://aispacepluss.com', 'x-forwarded-for': '203.0.113.1', ...headers }, body: new URLSearchParams(fields) }));
  delete process.env.ADMIN_VERCEL_TOKEN;

  for (const weak of [undefined, '', 'short']) {
    if (weak === undefined) delete process.env.ADMIN_PASSWORD; else process.env.ADMIN_PASSWORD = weak;
    assert.equal((await adminGet(new Request(url))).status, 503, '비밀번호가 없거나 짧으면 관리자 화면을 열지 않아야 합니다.');
    assert.equal((await post({ password: weak ?? '' })).status, 503, '비밀번호가 없거나 짧으면 로그인도 막아야 합니다.');
  }
  process.env.ADMIN_PASSWORD = secret;

  const out = await adminGet(new Request(url));
  assert.ok((await out.text()).includes('type="password"'), '로그인 전에는 비밀번호 칸이 나와야 합니다.');
  assert.match(out.headers.get('cache-control'), /no-store/);
  assert.match(out.headers.get('x-robots-tag'), /noindex/);

  assert.equal((await post({ password: secret }, { origin: 'https://example.com' })).status, 403, '다른 사이트에서 보낸 로그인은 막아야 합니다.');
  const ok = await post({ password: secret });
  assert.equal(ok.status, 303);
  const setCookie = ok.headers.get('set-cookie');
  for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict']) assert.ok(setCookie.includes(flag), `로그인 쿠키에 ${flag} 가 필요합니다.`);
  const cookie = setCookie.split(';')[0];
  assert.ok((await (await adminGet(new Request(url, { headers: { cookie } }))).text()).includes('열쇠를 아직 안 넣었어요'));
  assert.ok(!isSignedIn(cookie.slice(0, -2) + (cookie.endsWith('AA') ? 'BB' : 'AA'), secret), '고친 쿠키는 막아야 합니다.');
  assert.ok(!isSignedIn(cookie, secret + '2'), '비밀번호를 바꾸면 전에 로그인한 것은 풀려야 합니다.');
  assert.ok(!isSignedIn(sessionCookie(secret, Date.now() - 31 * 86_400_000), secret), '30일이 지나면 풀려야 합니다.');
  for (let i = 0; i < 5; i += 1) assert.equal((await post({ password: 'wrong' })).status, 401);
  assert.equal((await post({ password: secret })).status, 429, '여러 번 틀리면 잠깐 막아야 합니다.');
  for (const key of ['ADMIN_PASSWORD', 'ADMIN_VERCEL_TOKEN']) if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key];

  const now = Date.parse('2026-12-28T01:00:00Z');
  const p = periods(7, now);
  assert.equal(new Date(p.from).toISOString(), '2026-12-22T00:00:00.000Z');
  assert.equal(p.to - p.from, p.prevTo - p.prevFrom, '지난 기간은 같은 길이여야 합니다.');
  assert.equal(bars([], 7, p).length, 7);
  assert.equal(bars([], 90, periods(90, now)).length, 13);
  assert.equal(pageName('/ax/'), '제조 AX');
  assert.deepEqual(ranked([{ h: '/ax', visitors: 1 }, { h: '/ax/', visitors: 2 }], 'h', pageName), [{ label: '제조 AX', value: 3 }]);
  const data = await loadDashboard(async (kind, q) => (kind.endsWith('count') ? { pageviews: 4, visitors: 4, count: 1 } : q.by === 'requestPath' ? [{ requestPath: '/<script>', visitors: 1 }] : q.by === 'referrerHostname' ? [{ referrerHostname: '', visitors: 3 }, { referrerHostname: 'www.google.com', visitors: 1 }] : []), 7, now);
  assert.deepEqual(data.sources, [{ label: '구글', value: 1 }]);
  assert.equal(data.bounce, null);
  assert.ok(!dashboardPage(data).includes('<script'), '주소에 섞인 태그가 화면에서 실행되면 안 됩니다.');
  assert.ok(analyticsSnippet({}).includes(`name: '${DEEPER_EVENT}'`), "'바로 나감'을 세는 이벤트가 필요합니다.");
}

console.log('PASS: public content, search metadata, assets, category folders, Vercel Web Analytics, admin page, independent static build.');
