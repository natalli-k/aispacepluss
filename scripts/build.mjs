import fs from 'node:fs';
import path from 'node:path';
import { renderHome, renderTeamIndex } from './team.mjs';

fs.rmSync('dist', { recursive: true, force: true });
fs.mkdirSync('dist', { recursive: true });
fs.cpSync('public', 'dist', { recursive: true });

// 메인 화면에 공개한 팀원 카드를 붙이고, /team/ 목록 화면을 만든다.
const home = path.join('dist', 'index.html');
fs.writeFileSync(home, renderHome(fs.readFileSync(home, 'utf8')));
fs.mkdirSync(path.join('dist', 'team'), { recursive: true });
fs.writeFileSync(path.join('dist', 'team', 'index.html'), renderTeamIndex());

console.log('Built dist/');
