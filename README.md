# dive7880-ship-it.github.io

엑셀 자동화 템플릿 판매 페이지 (엑셀자동화창안) — GitHub Pages로 서비스되는 정적 사이트입니다.

- 라이브 주소: https://dive7880-ship-it.github.io/
- 스토어(구매 링크): https://litt.ly/cigu
- 유튜브: https://www.youtube.com/@정창안-d9q

## 구성

| 파일 | 설명 |
|---|---|
| `index.html` | 단일 페이지. 상품 3종 소개, 사용 방법, 구매 전 확인, FAQ, 구조화 데이터(JSON-LD) |
| `styles.css` | 스타일 (외부 프레임워크 없음) |
| `assets/` | 실제 시트 화면 캡처(`*-sheet.png`, `biz-card.png`), OG 이미지(`og-cover.png`), 파비콘 |
| `robots.txt`, `sitemap.xml` | 검색·AI 크롤러용 |

## 수정 방법

1. `index.html` 또는 `styles.css`를 고친다.
2. `main` 브랜치에 커밋·푸시하면 1~2분 안에 GitHub Pages에 반영된다.
3. 가격·상품 구성이 바뀌면 `index.html`의 가격 표기와 JSON-LD(`Product` → `offers.price`)를 함께 고친다.

## 사실 기준

- 상품 3종은 모두 9,900원이며 리틀리 스토어에서 판매한다.
- 시트·수식 수량은 실제 상품 파일에서 확인한 값이다(태국 5시트 347수식, 리셀 6시트 549수식, 1인 부업 4시트 897수식).
- 후기·판매량·평점은 넣지 않는다(확인되지 않은 수치).
- 세무·수익 관련 문구는 2026년 12월 기준 일반 정보이며, 계산과 기록을 돕는 도구임을 명시한다.
