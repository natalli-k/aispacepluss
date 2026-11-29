# AI 작업 규칙 (Codex · Claude · 그 밖의 AI 도구 공통)

이 저장소는 **aispacepluss.com**(공간더하기 AI SPACE PLUSS) 전용입니다.
팀원 4명이 **카테고리를 하나씩 맡아** 각자 자기 AI 도구로 페이지를 만들고, 메인 화면은 카테고리별 핵심을 자동으로 엮습니다.
`공간.com` / `gonggan-plus` 는 다른 프로젝트입니다. 건드리지 마세요.

## 1. 먼저 할 일: 내 카테고리 확인

사용자에게 GitHub 아이디를 묻고, 아래 표(`team/members.json` 과 같음)에서 맡은 카테고리를 찾으세요.

| 카테고리 | 폴더 | 공개 주소 | 담당 GitHub 아이디 |
| --- | --- | --- | --- |
| AI 업무 자동화 | `public/ai/` | https://aispacepluss.com/ai/ | natalli-k (대표, 전체 조율) |
| 웹·분양 페이지 | `public/web/` | https://aispacepluss.com/web/ | droid37 |
| 디지털 콘텐츠 | `public/content/` | https://aispacepluss.com/content/ | fossil5945-cyber |
| 동네 가게 마케팅 | `public/local/` | https://aispacepluss.com/local/ | (담당 정해지면 등록) |

카테고리 폴더 말고 **자기 프로젝트 폴더**를 따로 둘 수도 있습니다(예: droid37 의 `public/munsuro-vista/`). `team/members.json` 의 `paths` 에 적힌 폴더는 그 담당자 것이고, 카테고리 폴더와 똑같이 자동 공개됩니다. 새 프로젝트 폴더가 필요하면 대표에게 등록을 요청하세요.

표에 아이디가 없으면 작업은 하되, PR 에 "members.json 에 아이디 등록 필요"라고 적으세요.

## 2. 고칠 수 있는 곳

- **자기 폴더 안(자기 카테고리 폴더와 자기 프로젝트 폴더)은 자유롭게** 고칩니다. 파일을 더하고 지우고 디자인을 바꿔도 됩니다.
- **자기 폴더 밖은 고치지 않습니다.** 메인 화면(`public/index.html`), 다른 카테고리 폴더, `scripts/`, `team/`, `.github/`, `vercel.json`, `robots.txt`, `sitemap.xml` 이 여기에 듭니다.
  - 메인 화면의 "하는 일" 카드는 직접 고치지 않습니다. 자기 폴더의 `category.json` 을 고치면 메인에 **자동으로** 반영됩니다.
  - 그 밖에 꼭 필요한 공용 변경은 자기 폴더 작업과 **따로** PR 을 만들고 이유를 적으세요. 이런 PR 은 자동 공개되지 않고 대표가 확인합니다.

## 3. 카테고리 폴더에 꼭 있어야 하는 것

### `category.json` — 메인 화면이 가져다 쓰는 핵심

```json
{
  "slug": "폴더 이름과 같게",
  "published": false,
  "order": 2,
  "title": "카테고리 이름",
  "symbol": "⊞",
  "tagline": "핵심 한 줄 (120자 안)",
  "points": ["핵심 1 (60자 안)", "핵심 2", "핵심 3"],
  "cases": [{ "label": "대표 사례 이름", "url": "/munsuro-vista/" }],
  "services": [{ "name": "서비스 이름", "detail": "설명" }],
  "history": [{ "period": "2024", "title": "한 일", "detail": "설명" }],
  "direction": "앞으로의 방향"
}
```

- 메인 화면 "하는 일" 카드에는 `title`, `symbol`, `tagline`, `points`(4개까지), `cases`(3개까지)가 **항상** 나갑니다. 고치면 메인이 바로 바뀌니 문구를 짧고 정확하게 쓰세요.
- `published` 를 `true` 로 바꾸면 메인 카드에 **"자세히 보기 →"** 링크가 붙어 카테고리 페이지로 이어집니다. 이때 `points` 가 1개 이상 있어야 합니다. 페이지가 준비되기 전에는 `false` 로 두세요.
- `services`, `history`, `direction` 은 나중에 전체 조율할 때 쓰는 정리 자료입니다. 페이지 내용과 같게 채워 주세요.

### `index.html` — 카테고리 페이지

- `<html lang="ko">`, `<title>`, viewport 태그 필수. 아래 네 구역을 담습니다(id 유지 권장).
  - `#core` 핵심 · `#services` 제공하는 서비스 · `#history` 활동 연혁·사례 · `#direction` 방향
- 파일 주소는 `/<slug>/…` 로 시작하는 절대 경로나 상대 경로를 쓰세요. 이미지·영상은 자기 폴더 안에 둡니다(파일 하나 25MB 까지).
- `<meta name="robots" content="noindex, nofollow">` 는 **지우지 마세요.** 전체 조율이 끝난 뒤 대표가 한꺼번에 검색 공개합니다.

## 4. 넣으면 안 되는 것

- 비밀번호, API 키, 토큰 (저장소가 공개라 올리는 순간 누구나 봅니다)
- 비공개 고객 정보, 팀원 개인 이메일·전화번호
- 저작권이 불분명한 이미지·글
- 사용자가 주지 않은 경력·실적·수치·가격 (지어내지 마세요)

## 5. 작업 순서

```sh
git checkout main && git pull            # 최신 받기
git checkout -b <slug>/<주제>            # 예: web/first-page
# … 자기 폴더 수정 …
npm run dev                              # 미리보기 http://127.0.0.1:4173/  와  /<slug>/
npm test && npm run build                # 둘 다 통과해야 함 (의존성 설치 불필요)
git add public/<slug> && git commit -m "…"
git push -u origin <slug>/<주제>
gh pr create --fill --base main          # 또는 GitHub 화면에서 PR 만들기
```

- **자기 폴더만 바꾼 PR 은 검사를 통과하면 자동으로 main 에 합쳐지고, 1~2분 뒤 실제 사이트에 나갑니다.** PR 에 `자동 공개됨` 댓글이 달립니다.
- `자동 공개 안 함` 댓글이 달리면 이유를 읽고, 폴더 밖 파일을 PR 에서 빼세요.
- PR 마다 미리보기 주소도 댓글로 달립니다(로그인 없이 열림).
- 끝나면 실제 주소(`https://aispacepluss.com/<slug>/` 와 메인 화면)를 열어 확인하고, 사용자에게 그 주소를 알려 주세요.
- 강제 push(`--force`), `git reset --hard`, 다른 사람 커밋 되돌리기는 하지 않습니다. push 가 거절되면 main 을 받아 합친 뒤 다시 올립니다.
- main 에 직접 push 하지 않습니다. 항상 PR 로 올립니다.

## 6. 그 밖의 약속

- 의존성 없는 정적 사이트입니다. `npm install` 이 필요한 도구(프레임워크·번들러)를 들여오지 마세요. HTML·CSS·JS 파일을 그대로 올립니다.
- 메인 화면의 검색 설정(제목, 설명, canonical, 구글·네이버 소유 확인 태그), `robots.txt`, `sitemap.xml` 은 보존합니다.
