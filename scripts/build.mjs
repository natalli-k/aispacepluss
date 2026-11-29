import fs from 'node:fs';
import path from 'node:path';
import { renderHome } from './team.mjs';

fs.rmSync('dist', { recursive: true, force: true });
fs.mkdirSync('dist', { recursive: true });
fs.cpSync('public', 'dist', { recursive: true });

// 메인 화면 "하는 일" 카드를 카테고리 자료(public/<slug>/category.json)로 엮는다.
const home = path.join('dist', 'index.html');
fs.writeFileSync(home, renderHome(fs.readFileSync(home, 'utf8')));

console.log('Built dist/');
