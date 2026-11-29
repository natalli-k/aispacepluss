# AI SPACE PLUSS 작업 규칙

**먼저 `AGENTS.md` 를 읽으세요.** 카테고리별 폴더, 고칠 수 있는 범위, 작업 순서, 자동 공개 규칙이 거기에 있습니다. Claude 도 같은 규칙을 따릅니다.

이 저장소는 aispacepluss.com 전용입니다. 기존 공간.com / gonggan-plus 프로젝트를 변경하지 마세요.

- 팀원은 카테고리를 하나씩 맡습니다(`public/ai/`, `public/web/`, `public/content/`, `public/local/`). 자기 폴더가 기본 작업 자리입니다.
- 메인 화면 "하는 일" 카드는 각 카테고리의 `category.json` 에서 자동으로 엮입니다. 카드 내용은 메인 화면 파일이 아니라 `category.json` 에서 고치세요. `featured` 에 넣은 작업은 메인에 큰 섹션으로 나갑니다(예: 분양).
- PR 은 검사를 통과하면 자동으로 합쳐져 공개됩니다(승인 대기 없음). 설정 파일(`.github/`, `scripts/`, `team/`, `package.json`, `vercel.json`)을 바꾼 PR 만 자동 공개되지 않습니다.
- 다른 담당자의 폴더는 그 담당자와 먼저 이야기한 뒤에만 고칩니다.
- 작업 시작 시 git status 와 현재 브랜치를 확인합니다. 다른 사람의 변경을 되돌리지 마세요.
- main 최신 내용을 받은 후 개인 브랜치에서 수정하세요. 강제 push 와 git reset --hard 는 하지 마세요.
- npm run dev 로 미리보기, npm test 와 npm run build 로 확인합니다. 의존성 설치가 필요 없는 정적 사이트입니다.
- 배포 연결 상태(2026-11-29 확인): GitHub main → Vercel 자동 배포 연결됨, 도메인 aispacepluss.com 연결됨, www 는 본 주소로 넘어감. PR 마다 미리보기 주소가 댓글로 달립니다.
- 홈페이지에 비밀번호·토큰·비공개 고객 정보·팀원 이메일을 넣지 마세요.
- SEO 제목, 설명, canonical, robots.txt, sitemap.xml, 구글·네이버 소유 확인 태그를 보존하세요.
- ChatGPT 편집실은 쓰지 않습니다. ChatGPT 로그인은 필요 없습니다.
