// 팀원 PR 자동 공개 판단.
// 깃허브 액션(.github/workflows/team-publish.yml)이 main 에 있는 이 파일을 실행한다.
// 규칙(2026-11-29 대표 지시로 전부 풂): 팀원이 올린 PR 은 검사를 통과하면 main 에 자동으로 합친다.
//       메인 화면이나 다른 폴더를 바꿔도 합친다(누가 폴더 밖을 바꿨는지는 댓글에 남긴다).
//       단, 사이트를 돌리는 설정 파일(PROTECTED)을 바꾼 PR 만 합치지 않고 남겨 둔다.
import fs from 'node:fs';

const repo = process.env.GITHUB_REPOSITORY;
const number = process.env.PR_NUMBER;
const token = process.env.GH_TOKEN;
const MARK = '<!-- team-publish -->';
const PROTECTED = ['.github/', 'scripts/', 'team/', 'api/', 'admin/', 'package.json', 'vercel.json']; // 자동 공개 장치 자체
const DRY = process.env.DRY_RUN === '1'; // 시험용: 합치거나 댓글을 달지 않고 판단만 출력

async function api(method, url, body) {
  const res = await fetch(`https://api.github.com${url}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(`${method} ${url} → ${res.status} ${data?.message ?? text}`);
  return data;
}

async function comment(text) {
  if (DRY) { console.log('[시험] ' + text); return; }
  const body = `${MARK}\n${text}`;
  const list = await api('GET', `/repos/${repo}/issues/${number}/comments?per_page=100`);
  const mine = list.find((c) => c.body?.startsWith(MARK));
  if (mine) await api('PATCH', `/repos/${repo}/issues/comments/${mine.id}`, { body });
  else await api('POST', `/repos/${repo}/issues/${number}/comments`, { body });
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + '\n');
  console.log(text);
}

const pr = await api('GET', `/repos/${repo}/pulls/${number}`);
if (pr.state !== 'open' || pr.draft) {
  console.log('열려 있지 않거나 초안(draft) PR 이라 건너뜁니다.');
  process.exit(0);
}
if (pr.head.repo?.full_name !== repo) {
  await comment('바깥 저장소(fork)에서 온 PR 은 자동 공개하지 않습니다. 대표가 확인 후 합칩니다.');
  process.exit(0);
}

const config = JSON.parse(fs.readFileSync('team/members.json', 'utf8'));
// 담당자마다 자기 폴더 목록: 카테고리 폴더 + 자기 프로젝트 폴더
const folders = config.members.map((m) => ({ slug: m.slug, github: m.github, prefixes: [`public/${m.slug}/`, ...(m.paths ?? [])] }));
const author = pr.user.login;
const same = (a, b) => String(a ?? '').toLowerCase() === String(b ?? '').toLowerCase();
const isOwner = same(author, config.owner);
const isBot = pr.user.type === 'Bot';
const mine = folders.filter((f) => f.github && same(f.github, author));

const files = [];
for (let page = 1; page <= 10; page++) {
  const batch = await api('GET', `/repos/${repo}/pulls/${number}/files?per_page=100&page=${page}`);
  files.push(...batch);
  if (batch.length < 100) break;
}

const touchedSlugs = new Set();
const touchedPrefixes = new Set();
const outside = [];
for (const f of files) {
  for (const name of [f.filename, f.previous_filename].filter(Boolean)) {
    const hit = folders.flatMap((x) => x.prefixes.map((p) => ({ slug: x.slug, prefix: p }))).find((x) => name.startsWith(x.prefix) && name.length > x.prefix.length);
    if (hit) { touchedSlugs.add(hit.slug); touchedPrefixes.add(hit.prefix); }
    else outside.push(name);
  }
}

const names = files.flatMap((f) => [f.filename, f.previous_filename].filter(Boolean));
const protectedHit = [...new Set(names.filter((n) => PROTECTED.some((p) => (p.endsWith('/') ? n.startsWith(p) : n === p))))];
const known = isOwner || isBot || mine.length > 0;
// 자기 폴더 밖을 바꾼 것(알림용): 폴더 밖 파일 + 다른 담당자의 폴더
const mySlugs = mine.map((f) => f.slug);
const beyond = isOwner ? [] : [...new Set([...outside, ...[...touchedSlugs].filter((s) => !mySlugs.includes(s)).map((s) => `public/${s}/ (다른 담당자 폴더)`)])];

let reason = '';
if (files.length === 0) reason = '바뀐 파일이 없습니다.';
else if (files.length >= 1000) reason = '바뀐 파일이 너무 많습니다(1000개 이상).';
else if (protectedHit.length) reason = `사이트를 돌리는 설정 파일이 들어 있습니다:\n${protectedHit.slice(0, 20).map((n) => `- \`${n}\``).join('\n')}`;
else if (!known) reason = `@${author} 가 \`team/members.json\` 에 아직 없습니다. 표에 아이디를 넣으면 다음부터 자동 공개됩니다.`;

if (reason) {
  await comment(`**자동 공개 안 함.** ${reason}\n\n그 밖의 PR 은 검사를 통과하면 자동으로 합쳐집니다.`);
  process.exit(0);
}

if (!DRY) await api('PUT', `/repos/${repo}/pulls/${number}/merge`, { merge_method: 'merge', sha: pr.head.sha });
const links = [...touchedPrefixes].map((p) => `https://aispacepluss.com/${p.replace(/^public\//, '')}`);
if (outside.some((n) => n === 'public/index.html') || !links.length) links.unshift('https://aispacepluss.com/');
const note = beyond.length ? `\n\n참고: 자기 폴더 밖도 바뀌었습니다 → ${beyond.slice(0, 10).map((n) => `\`${n}\``).join(', ')}` : '';
await comment(`**자동 공개됨.** 검사 통과, main 에 합쳤습니다. 1~2분 뒤 확인하세요: ${links.join(' , ')}${note}`);
