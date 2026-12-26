# dive7880-ship-it.github.io

**창안 × 하나 — 2트랙 무인 허브 샵** (엑셀자동화창안 × 정하나 AI 룩북) — GitHub Pages로 서비스되는 정적 사이트입니다.

- 라이브 주소: https://dive7880-ship-it.github.io/
- 트랙 1 (엑셀 자동화 템플릿): 리틀리 https://litt.ly/cigu · 크몽 https://kmong.com/@엑셀자동화창안 · 유튜브 'J nai' https://www.youtube.com/@정창안-d9q
- 트랙 2 (정하나 AI 룩북): 틱톡 https://www.tiktok.com/@hana.dailyfit_ · 유튜브 쇼츠 https://www.youtube.com/@hanadailyfit

## 구성

| 파일 | 설명 |
|---|---|
| `index.html` | 단일 페이지. 2트랙 허브(히어로 + 트랙 탭) · 엑셀 템플릿 3종 · 크몽 안내 · AI 크루(전담 AI 광고 모델 3인: 이서연·박도윤·최지우) · 정하나 AI 룩북 소개/채널 · 첫 쇼핑 큐레이션 3종 · 고지·FAQ · JSON-LD |
| `styles.css` | 스타일 (외부 프레임워크 없음). 트랙 1 그린 / 트랙 2 플럼·로즈 테마 |
| `assets/curation-links.js` | 정하나 룩북 쿠팡 상품 링크 데이터. **제휴 링크 전환 시 이 파일만 수정** |
| `assets/hub.js` | 스크롤 위치에 따라 상단 트랙 탭 활성 상태 표시 |
| `assets/` | 엑셀 시트 캡처, 룩북 상품 이미지(`curation-*.jpg`), 정하나 프로필(`hana-portrait.jpg`), AI 크루 모델 이미지(`model-seoyeon.jpg`·`model-doyun.jpg`·`model-jiwoo.jpg`, 480×600), OG 이미지, 파비콘 |
| `robots.txt`, `sitemap.xml` | 검색·AI 크롤러용 |
| `blog/index.html` | 블로그 목록(카테고리 필터: 여행·정산 / 엑셀·부업 / AI·자동화), 정보글 5편 카드 |
| `blog/*.html` | 애드센스용 독창 정보글 5편(여행 경비 비교·TDAC·엑셀 정산표·무인 수익 비교·애드센스 vs 애드포스트) |
| `about.html`, `privacy.html`, `contact.html` | 애드센스 심사용 신뢰 페이지(소개·개인정보처리방침·문의) |
| `assets/pages.css`, `assets/blog.js` | 블로그·신뢰 페이지 공통 스타일과 카테고리 필터 |
| `../blog-drafts/` | 위 글 5편의 마크다운·HTML 백업(티스토리·Blogger 이전용, 사이트 밖) |

## 쿠팡 파트너스 링크 교체 방법

`assets/curation-links.js`의 `window.HANA_CURATION`에서 각 상품의 `url`을 파트너스 링크로 바꾸고 `affiliate: true`로 바꾼 뒤 재배포합니다.
그러면 카드 버튼의 `href`·`rel`(`noopener sponsored nofollow`)이 교체되고, 큐레이션 상단과 푸터의 고지 문구가
「쿠팡 파트너스 활동의 일환으로 일정액의 수수료를 받을 수 있습니다」로 자동 전환됩니다.
현재는 `affiliate: false`(일반 상품 참고 링크) 상태입니다.

## 수정 방법

1. `index.html` 또는 `styles.css`를 고친다.
2. `bash projects/github-pages-deploy.sh`로 `main` 브랜치에 커밋·푸시하면 1~2분 안에 GitHub Pages에 반영된다.
3. 가격·상품 구성이 바뀌면 `index.html`의 표기와 JSON-LD(`Product`)를 함께 고친다.

## 사실 기준

- 엑셀 상품 3종은 모두 9,900원이며 리틀리 스토어에서 판매한다. 크몽에는 9,000원으로 등록되어 2026-12-24 승인·판매 중이며(서비스 `#938179` 태국 여행·`#938267` 중고 IT 리셀·`#938296` 1인 부업), 포트폴리오 3건도 승인·프로필 노출 중이다. 카드와 크몽 안내 영역에 각 서비스 직통 링크(`https://kmong.com/gig/{ID}`)를 걸어 두었다.
- AI 크루 3인(이서연·박도윤·최지우)은 모두 AI 생성 가상 광고 모델이며 실존 인물이 아니다. 담당 연결은 이서연↔1인 부업 시트, 박도윤↔중고 IT 리셀 시트, 최지우↔태국 여행 시트. 제안 핸들(`@seoyeon.office`·`@doyun.desk`·`@jiwoo.trip`)은 채널 개설 전이므로 링크로 걸지 않고 "채널 준비 중"으로 표기한다. 원본은 `projects/ai-models/model_0*.png`.
- 시트·수식 수량은 실제 상품 파일에서 확인한 값이다(태국 5시트 347수식, 리셀 6시트 549수식, 1인 부업 4시트 897수식).
- 엑셀 후기·판매량·평점은 넣지 않는다(확인되지 않은 수치).
- 룩북 상품 가격은 2026-12-23 기준 쿠팡 표시가(롱코트는 와우할인가 기준, 합계 116,610원)이며, 평점·리뷰 수와 머플러 세레니티 옵션 9,950원은 2026-12-21~22 기준 가격추적 데이터이다. 가격·옵션은 변동될 수 있음을 표기한다.
- 머플러는 '캐시미어 100%'로 단정하지 않는다(리뷰에 아크릴 혼방 지적). 귀걸이는 반드시 '14K 도금'으로 표기한다.
- 정하나는 AI 생성 가상 모델이며 실제 사람이 아니다. 관련 영역에 'AI 생성 가상 모델 콘텐츠' 표시를 유지한다.
- 전화 상담은 운영하지 않는다. 개인 집 주소·전화번호·계좌번호 등 개인정보는 페이지에 넣지 않는다.
