// 팀원 PR 자동 공개 판단.
// 깃허브 액션(.github/workflows/team-publish.yml)이 main 에 있는 이 파일을 실행한다.
// 규칙: PR 이 "자기 폴더 안의 파일만" 바꿨고 검사를 통과했으면 main 에 합친다.
//       자기 폴더 = 자기 카테고리 폴더 public/<slug>/ 와 team/members.json 의 paths 에 적힌 자기 프로젝트 폴더.
//       그 밖의 파일이 섞여 있으면 합치지 않고 이유를 댓글로 남긴다(대표가 보고 합침).
import fs from 'node:fs';

const repo = process.env.GITHUB_REPOSITORY;
const number = process.env.PR_NUMBER;
const token = process.env.GH_TOKEN;
const MARK = '<!-- team-publish -->';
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

// owner 는 모든 카테고리 폴더, 담당자는 자기 폴더, AI 도구 계정(Bot)이 연 PR 은 카테고리 하나만.
const allowedSlugs = isOwner || isBot ? folders.map((f) => f.slug) : mine.map((f) => f.slug);
const notAllowed = [...touchedSlugs].filter((s) => !allowedSlugs.includes(s));

let reason = '';
if (files.length === 0) reason = '바뀐 파일이 없습니다.';
else if (files.length >= 1000) reason = '바뀐 파일이 너무 많습니다(1000개 이상).';
else if (outside.length) reason = `자기 폴더 밖의 파일이 들어 있습니다:\n${[...new Set(outside)].slice(0, 20).map((n) => `- \`${n}\``).join('\n')}`;
else if (isBot && touchedSlugs.size > 1) reason = `AI 도구가 연 PR 은 카테고리 하나만 고칠 수 있습니다(지금: ${[...touchedSlugs].join(', ')}).`;
else if (notAllowed.length) reason = mine.length
  ? `다른 담당자의 폴더가 들어 있습니다: ${notAllowed.join(', ')} (@${author} 의 폴더: ${mine.flatMap((f) => f.prefixes).join(', ')})`
  : `@${author} 가 \`team/members.json\` 에 아직 없습니다. 대표가 표에 아이디를 넣어 주면 다음부터 자동 공개됩니다.`;

if (reason) {
  await comment(`**자동 공개 안 함.** ${reason}\n\n자기 폴더 안의 파일만 바꾼 PR 은 자동으로 합쳐집니다. 메인 화면·공용 파일을 바꾸는 PR 은 대표가 확인하고 합칩니다.`);
  process.exit(0);
}

if (!DRY) await api('PUT', `/repos/${repo}/pulls/${number}/merge`, { merge_method: 'merge', sha: pr.head.sha });
const links = [...touchedPrefixes].map((p) => `https://aispacepluss.com/${p.replace(/^public\//, '')}`).join(' , ');
await comment(`**자동 공개됨.** 검사 통과, main 에 합쳤습니다. 1~2분 뒤 확인하세요: ${links}`);
