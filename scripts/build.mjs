import fs from 'node:fs';
import path from 'node:path';
import { renderHome } from './team.mjs';
import { addAnalytics } from './analytics.mjs';

fs.rmSync('dist', { recursive: true, force: true });
fs.mkdirSync('dist', { recursive: true });
fs.cpSync('public', 'dist', { recursive: true });

// 메인 화면 "하는 일" 카드를 카테고리 자료(public/<slug>/category.json)로 엮는다.
const home = path.join('dist', 'index.html');
fs.writeFileSync(home, renderHome(fs.readFileSync(home, 'utf8')));

// 모든 페이지에 방문 분석(Vercel Web Analytics) 스크립트를 넣는다. Vercel 배포에서만.
const analyticsPages = addAnalytics('dist');
console.log(
  analyticsPages
    ? `Built dist/ (Web Analytics: ${analyticsPages} pages)`
    : 'Built dist/ (Web Analytics: Vercel 배포에서만 넣습니다)',
);
