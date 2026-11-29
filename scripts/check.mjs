import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { TEAM_DIR, HOME_MARK, NAV_MARK, readMembersConfig, readProfiles } from './team.mjs';

// 1) 메인 화면과 검색용 파일
const html = fs.readFileSync('public/index.html', 'utf8');
assert.ok(html.includes('<html lang="ko">'));
assert.ok(html.includes('https://aispacepluss.com/'));
assert.ok(html.includes('name="description"'));
assert.ok(html.includes('google-site-verification'), '구글 소유 확인 태그가 빠졌습니다.');
assert.ok(html.includes('naver-site-verification'), '네이버 소유 확인 태그가 빠졌습니다.');
assert.ok(html.includes(HOME_MARK), `메인 화면에 팀원 카드 자리(${HOME_MARK})가 빠졌습니다.`);
assert.ok(html.includes(NAV_MARK), `메인 메뉴에 팀 자리(${NAV_MARK})가 빠졌습니다.`);
for (const file of ['favicon.svg', 'robots.txt', 'sitemap.xml']) assert.ok(fs.existsSync('public/' + file));
assert.ok(!html.includes('oai-authenticated-user'));

// 2) 팀원 폴더
const config = readMembersConfig();
const slugs = new Set(config.members.map((m) => m.slug));
for (const m of config.members) assert.match(m.slug, /^[a-z0-9-]+$/, `team/members.json: slug 형식 오류 (${m.slug})`);
for (const m of config.members) for (const p of m.paths ?? []) assert.ok(/^public\/[A-Za-z0-9._-]+\/([A-Za-z0-9._-]+\/)*$/.test(p) && !p.startsWith('public/team/'), `team/members.json: paths 는 public/<폴더>/ 꼴이어야 합니다 (${p})`);

const MAX_FILE = 25 * 1024 * 1024; // 파일 하나 25MB까지
const SECRET = [/sk-[A-Za-z0-9_-]{20,}/, /gh[pousr]_[A-Za-z0-9]{30,}/, /AKIA[0-9A-Z]{16}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /xox[baprs]-[A-Za-z0-9-]{10,}/];
const TEXT = new Set(['.html', '.css', '.js', '.mjs', '.json', '.txt', '.md', '.svg', '.xml', '.vtt']);

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]));
}

for (const p of readProfiles()) {
  const where = `public/team/${p.dir}`;
  assert.ok(slugs.has(p.dir), `${where}: team/members.json 에 없는 폴더입니다.`);
  assert.ok(!p.error, `${where}/profile.json 을 읽을 수 없습니다: ${p.error}`);
  assert.equal(p.slug, p.dir, `${where}/profile.json 의 slug 는 폴더 이름과 같아야 합니다.`);
  const page = path.join(TEAM_DIR, p.dir, 'index.html');
  assert.ok(fs.existsSync(page), `${where}/index.html 이 없습니다.`);
  const pageHtml = fs.readFileSync(page, 'utf8');
  assert.ok(/<html[^>]*lang="ko"/.test(pageHtml), `${where}/index.html: <html lang="ko"> 가 필요합니다.`);
  assert.ok(/<title>[^<]+<\/title>/.test(pageHtml), `${where}/index.html: <title> 이 필요합니다.`);
  assert.ok(/name="viewport"/.test(pageHtml), `${where}/index.html: 휴대폰 화면용 viewport 태그가 필요합니다.`);
  if (p.published === true) {
    for (const key of ['name', 'role', 'summary']) assert.ok(typeof p[key] === 'string' && p[key].trim(), `${where}/profile.json: published 가 true 이면 ${key} 를 채워야 합니다.`);
    assert.ok(Array.isArray(p.services) && p.services.length > 0, `${where}/profile.json: published 가 true 이면 services 를 1개 이상 적어야 합니다.`);
  }
  for (const file of walk(path.join(TEAM_DIR, p.dir))) {
    const size = fs.statSync(file).size;
    assert.ok(size <= MAX_FILE, `${file}: 파일이 너무 큽니다(25MB 초과).`);
    if (TEXT.has(path.extname(file).toLowerCase())) {
      const text = fs.readFileSync(file, 'utf8');
      for (const re of SECRET) assert.ok(!re.test(text), `${file}: 비밀값(키·토큰)으로 보이는 글자가 있습니다. 지워 주세요.`);
    }
  }
}
for (const slug of slugs) assert.ok(fs.existsSync(path.join(TEAM_DIR, slug, 'profile.json')), `public/team/${slug}/profile.json 이 없습니다.`);

console.log('PASS: public content, search metadata, assets, team folders, independent static build.');
