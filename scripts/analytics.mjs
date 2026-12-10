// Vercel Web Analytics(방문 분석) 설정.
// 이 저장소는 의존성 없는 정적 사이트라 @vercel/analytics 패키지를 넣지 않고,
// Vercel 공식 HTML 방식(스크립트 태그 두 줄)을 쓴다. 패키지 설치·번들러가 필요 없다.
// 페이지마다 <head> 를 고치지 않도록 빌드할 때 dist 의 모든 .html 에 한 번에 넣는다.
import fs from 'node:fs';
import path from 'node:path';

// 이미 넣은 페이지인지 알아보는 표시. 같은 페이지에 두 번 넣지 않는다.
export const MARK = '<!--VERCEL-WEB-ANALYTICS-->';

// Vercel 이 프로젝트 고유 경로를 넘겨주지 않을 때 쓰는 기본 경로. 항상 동작한다.
export const DEFAULT_SCRIPT_SRC = '/_vercel/insights/script.js';

// Vercel 은 빌드할 때 VERCEL_OBSERVABILITY_CLIENT_CONFIG(JSON)로 프로젝트 고유 경로를 넘긴다.
// 고유 경로는 광고 차단 목록에 덜 걸리지만, 없으면 기본 경로를 쓴다.
export function analyticsScriptSrc(env = process.env) {
  let src = DEFAULT_SCRIPT_SRC;
  const raw = env.VERCEL_OBSERVABILITY_CLIENT_CONFIG;
  if (raw) {
    try {
      const value = JSON.parse(raw)?.analytics?.scriptSrc;
      if (typeof value === 'string' && value.trim()) src = value.trim();
    } catch {
      // 형식이 다르면 기본 경로를 쓴다.
    }
  }
  // 고유 경로가 앞 슬래시 없이 오는 경우가 있다. 그대로 두면 하위 페이지에서 상대 경로로 풀려 404 가 난다.
  if (!/^(?:https?:\/\/|\/)/.test(src)) src = `/${src}`;
  return src;
}

// 페이지 <head> 에 넣을 조각. 앞의 한 줄(window.va)은 스크립트가 늦게 와도 먼저 온 방문을 쌓아 두는 대기열이다.
export function analyticsSnippet(env = process.env) {
  return [
    `  ${MARK}`,
    '  <script>',
    '    window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };',
    '  </script>',
    `  <script defer src="${analyticsScriptSrc(env)}"></script>`,
  ].join('\n');
}

const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]));

// dist 의 모든 .html 의 </head> 앞에 넣는다. 넣은 페이지 수를 돌려준다.
// Vercel 배포에서만 넣는다(로컬 미리보기에는 /_vercel 경로가 없어 404 가 난다).
export function addAnalytics(dir = 'dist', env = process.env) {
  if (env.VERCEL !== '1' || !fs.existsSync(dir)) return 0;
  const snippet = analyticsSnippet(env);
  let added = 0;
  for (const file of walk(dir).filter((f) => f.endsWith('.html'))) {
    const html = fs.readFileSync(file, 'utf8');
    if (html.includes(MARK) || !html.includes('</head>')) continue;
    fs.writeFileSync(file, html.replace('</head>', `\n${snippet}\n</head>`));
    added += 1;
  }
  return added;
}
