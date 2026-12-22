# 여행 기록 사이트

다녀온 여행들을 시네마틱 + 매거진 + 여행 일기 톤의 인터랙티브 웹페이지로 만든다. 여행 목록은 `src/content/trips/`의 폴더가 원천이다(제목·기간은 각 `trip.yaml`) — 이 파일에 여행을 나열하지 않는다.
`/` = 여행 목록, `/trips/<slug>/` = 여행 하나의 페이지. 여행은 두 등급: **피처**(해외·국내 다박 — 시네마틱 스크롤리텔링, 섹션 구성은 모두 같다)와 **단신**(국내 당일 — 한 페이지 전용 레이아웃). 첫 단신은 `cheorwon-2026`.
포트폴리오용 전체 공개. 인터랙션을 위해 분위기를 일부 희생하는 것은 허용된다.

## 스택
- Astro 7 (정적 빌드, `output: 'static'`). 여행 페이지는 `src/pages/trips/[slug]/index.astro` 하나가 `getStaticPaths`로 여행마다 생성. 여행 추가 = 재빌드·재배포
- MapLibre GL 6 + OpenFreeMap `dark` 스타일 (키 없음) + AWS terrarium DEM (3D 지형/음영)
- PhotoSwipe 5 (라이트박스), sharp (빌드 시 사진 크기 측정)
- 배포: Cloudflare Workers Static Assets (`cloudflare.config.ts`, Worker 코드 없음) + R2(`tour-record-photos`, 키 = URL 경로). 사진은 R2 버킷의 커스텀 도메인 `https://photos.tour-record.page`에서 CDN 캐시로 나간다(정적 에셋 요청도 무료·무제한). 페이지의 사진 주소 = `src/lib/site.ts` `PHOTO_ORIGIN` + 콘텐츠 경로(`resolvePhoto`의 `display`·`full`, `ogImage`) — 개발 서버는 `PHOTO_ORIGIN`이 빈 문자열이라 `public/photos`. `public/_redirects`가 옛 사진 주소(`<사이트>/photos/*`)를 사진 도메인으로 301 보낸다. 사진은 `public/.assetsignore`로 정적 에셋에서 제외. `pnpm cf:preview`(로컬 확인) → `pnpm cf:deploy`. `pnpm deploy`는 pnpm 내장 명령과 겹치므로 쓰지 않는다
- Cloudflare CLI: 배포(`cf deploy dist`)와 사진 업로드(`scripts/lib/r2.mjs`)는 `cf`, 로그인은 `pnpm exec cf auth login`. `cf r2 objects put`에는 Cache-Control 옵션과 일괄 업로드가 없어(1.3) 환경 변수 `CLOUDFLARE_API_HEADERS`로 헤더를 붙이고 8장씩 동시에 실행한다. `wrangler`는 `cf:preview`에만 쓴다(로그인 불필요): `cf dev`는 Astro를 감지해 `astro dev`를 띄울 뿐이라 `_redirects`·`_headers`를 확인할 수 없다(`--assets` 방식이라 404는 본문이 비어 보인다). 휴대폰 확인·공유용 원격 미리보기는 `cf previews deploy dist`(공개 주소가 생김, 아직 써 보지 않음). Worker 코드(entrypoint)를 다시 넣으면 `cf deploy dist`를 쓸 수 없다
- 관리자 화면 `/admin`(목록), `/admin/new`(새 여행 만들기): **`astro dev`에서만 존재.** `integrations/admin`이 dev일 때만 라우트를 주입하고 API는 Vite 미들웨어라 운영 빌드에 없다. 빌드 후 `dist/admin`·`dist/api`가 있으면 빌드 실패
- 패키지 매니저: pnpm. 타입 검사: `pnpm check` (astro check — TypeScript 6 고정, 7은 아직 미지원)

## 구조
- `src/content/trips/<slug>/` — **여행 1개 = 폴더 1개, 모든 콘텐츠의 원천.** 폴더 이름이 URL slug
  - `trip.yaml` — 제목·기간·나라·공개 숙소 좌표(`base`)·표지 날(`heroDay`)·스포트라이트 국경(`spotlight`). `draft: true`면 `astro dev`에서만 보이고 운영 빌드(`getTrips`)와 `pnpm photos:upload`에서 빠진다 → 공개할 때 지우고 업로드·배포
  - `days/dayXX.md` — frontmatter = 날짜 색(`tone`)·장소(stops)·좌표·카메라·사진, 본문 = 그날의 일기
  - `CLAUDE.md` — 그 여행만의 메모(원본 폴더, 본인 메모 반영 범위, 사진 선정 기준, 미확인 사항). 콘텐츠 로더는 읽지 않는다
  - `photos.json`(`pnpm photos`), `tracks.json`(`pnpm tracks`) — 생성 파일, 커밋함
- `src/schemas/trip.ts` — zod 스키마(`astro/zod`). content collection과 관리자 API가 같이 쓴다. 파일 하나로 확인되는 규칙은 여기
- `src/schemas/check.ts` — `tripIssues`: 여러 파일에 걸친 규칙(dayXX = day, 날짜 연속, 장소 id 중복, 사진 경로 등). astro:content에 의존하지 않아 빌드와 관리자 API가 같이 쓴다
- `src/content.config.ts` — `trips`(id = slug), `days`(id = `<slug>/dayXX`) 컬렉션
- `src/lib/trip.ts` — `getTrips()`(여행 + 날짜 + 경로 + 국경), `checkTrip`(`tripIssues`를 어기면 빌드 실패), 통계, 사진 해석(`resolvePhoto`)
- `src/lib/site.ts` — 사이트 전체 정보(제목, 작성자)
- `src/data/geo/<나라>.json` — 스포트라이트용 국경 (여러 여행이 공유)
- `src/components/DayChapter.astro` — 하루 = 타이틀 카드(불투명) → 장소 스텝(투명, 뒤에 고정 지도) → 일기 스프레드(종이)
- `src/scripts/story.ts` — IntersectionObserver로 스텝 진입 시 지도 `flyTo`/`fitBounds`, 경로 그리기 애니메이션, 레일/진행바
- 등급: `isFeature(trip)`(`src/lib/trip.ts`) — trip.yaml `feature`가 있으면 그 값, 없으면 `country: Korea`이고 `start == end`인 여행만 단신. 라우트 `src/pages/trips/[slug]/index.astro`는 분기만 한다: 피처 → `src/components/FeatureTripPage.astro`, 단신 → `src/daytrip/DayTripPage.astro`
- **단신(당일 여행) 페이지는 `src/daytrip/`가 따로 관리하고, 설계·규칙·사진 규칙은 `src/daytrip/CLAUDE.md`에 있다** (메모리 분리)
- `src/pages/index.astro` — 여행 목록. 시간순은 유지하고, 피처는 `TripEntry`(경로를 날짜 색 선으로 그린 SVG `RouteGlyph` 포함, 큰 번호·좌우 번갈아는 피처끼리만 셈), 이어지는 단신은 `TripBrief` 한 줄 행으로 묶은 "In Brief" 블록. 첫 화면 통계는 journeys(피처)와 day trips를 따로 센다
- 목록 ↔ 여행 페이지 전환: 문서 간 View Transition(`global.css`의 `@view-transition`). `Base.astro` head의 인라인 스크립트가 `pageswap`/`pagereveal`에서 누른 표지(`[data-vt-cover]`)와 여행 첫 화면(`#trip-hero`)에만 `trip-cover` 이름을 붙인다. 이름 붙일 요소가 첫 렌더 전에 파싱되도록 각 페이지가 `<link rel="expect" blocking="render">`를 head 슬롯에 넣는다. 표지에서 들어오면 `html.vt-from-list` → Hero의 켄번스·레터박스 연출 생략. 미지원 브라우저(Firefox)는 일반 이동
- `integrations/admin/` — 관리자 통합: `index.ts`(dev 전용 라우트·미들웨어·빌드 검사), `api.ts`(검증 `POST /trips?dryRun=1` → 사진 한 장씩 `PUT /photos/<slug>/dayXX/<이름>`(변환) → `POST /trips`(photos.json·og.jpg → R2 업로드 → 성공하면 trip.yaml·dayXX.md 쓰기), 로컬 설정은 trips.local.json), `serialize.ts`(기존 파일과 같은 YAML 모양)
- `src/admin/` — 관리자 페이지(`pages/`)와 폼(`editor.ts`: 상태 객체 → 폼, 입력칸 `data-k` = 상태 경로, 초안은 localStorage, 지도 클릭으로 좌표 입력). 사진은 고른 `File`을 메모리 Map에 그대로 두고 초안에는 설명과 EXIF 요약(촬영 UTC 시각·GPS·고도)만 저장 → 새로고침하면 "파일 다시 선택". 장소에 사진을 넣으면 브라우저에서 EXIF(`exifr`)를 읽어 **빈** 좌표(GPS 중앙값)·시각(가장 이른 사진, `OffsetTimeOriginal` 반영, 다음 날 06시 전은 `+1`)·고도(GPS 중앙값)를 채운다. 그 날짜가 아닌 사진은 "다른 날"로 표시하고 계산에서 뺀다
- `scripts/lib/photo.mjs`(변환: 2400px JPEG + 1200px WebP, EXIF 제거) · `scripts/lib/r2.mjs`(R2 업로드) — CLI(`pnpm photos`, `photos:upload`)와 관리자가 같이 쓴다
- `scripts/copy-maplibre-worker.mjs` — MapLibre 6 워커를 `public/vendor/`로 복사 (predev/prebuild에서 자동 실행)

## 문서 관리
- **이 파일에는 모든 여행에 통하는 것만 적는다.** 여행 하나에만 맞는 사실·TODO는 `src/content/trips/<slug>/CLAUDE.md`에 적는다. 그 폴더의 파일을 읽을 때만 불려 오므로 여행이 늘어도 기본 컨텍스트가 커지지 않는다
- 여행을 새로 만들거나 고칠 때는 먼저 그 여행의 `CLAUDE.md`를 읽고, 없으면 만든다. 확인된 항목은 지운다
- 저장소에 커밋되는 파일이다 → 숙소 위치나 그것을 짐작하게 하는 내용은 적지 않는다(`trips.local.json`에만)
- 끝난 일은 적어 두지 않는다(git 기록이 원천)

## 규칙
- 관리자에서 "여행 만들기"를 누르면 사진이 **원격 R2 버킷에 바로 올라간다.** R2 업로드가 실패하면 md는 쓰지 않는다(다시 누르면 이어서). md를 쓰는 순간 dev 서버가 페이지를 새로고침하므로, 완료 화면은 sessionStorage 표시로 새로고침 뒤에 다시 그린다
- 관리자 화면은 **새 여행 만들기만** 한다. 기존 여행 수정은 여행 폴더의 파일을 직접 고친다
- `astro.config.mjs`나 `integrations/`를 고쳐 dev 서버가 스스로 재시작하면, 그 뒤로 콘텐츠 변경(새 여행 폴더·md 수정)을 감지하지 못한다(Astro 7.3 dev 서버 동작). 이럴 땐 dev 서버를 껐다 켠다
- 좌표는 `[경도, 위도]`. 확인되지 않은 좌표는 `approx: true` (개발 서버에서 "좌표 대략치" 배지로 보임)
- 컴포넌트는 전역 상수 대신 `trip`/`day`를 prop으로 받는다. 특정 여행에만 맞는 문구·값을 컴포넌트에 하드코딩하지 않는다 (→ trip.yaml / dayXX.md)
- 하루 개요에 `spotlightCountry`를 주면 그 나라 국경(`src/data/geo/<나라>.json`) 밖을 어둡게 가린다
- 3D 지형은 `kind: nature` 장소와 하루 개요에서만 켠다. 시내(식당·박물관 등)는 산 바로 아래라 지형을 켜면 카메라 앞 지면이 솟아 장소를 가린다 → 평면 + 음영만. 시내 장소 카메라는 남쪽(bearing 160~180)을 보게 해 산을 배경으로 둔다
- 지도 카메라 이동에 `padding` 대신 `offset`을 쓴다 — flyTo의 padding은 지도에 남아 fitBounds와 겹치면 NaN 오류가 난다
- 사진 파일이 없으면 날짜 색 그라디언트 플레이스홀더가 자동으로 렌더링된다
- 공개 이미지에서는 EXIF GPS를 제거한다
- **숙소 실제 좌표는 공개하지 않는다.** 실제 좌표는 git 제외 파일 `trips.local.json`(여행별 `zones`)에만 두고, `pnpm tracks`가 그 반경 700m 안의 GPS 점을 잘라낸다. 사이트에 표시되는 숙소 좌표(trip.yaml `base` 등)는 시내 중심 같은 공개 지점
- 디자인 토큰은 `src/styles/global.css`의 `:root`. 폰트: Fraunces(영문 디스플레이), Noto Serif KR(본문/제목), Pretendard(UI), JetBrains Mono(데이터), Nanum Pen Script(손글씨 메모)
- `prefers-reduced-motion`을 존중한다

## 사진
- 원본 폴더는 여행마다 다르다 → `trips.local.json`의 `source`. 파일명 = 촬영 시각 `YYYYMMDD_HHMMSS[_NNN].jpg`
- 주의: 파일명 시각은 휴대폰 시간대 기준이다. 착륙 직전 사진처럼 출발지 시간대가 남은 사진이 있으므로 시각 계산에는 EXIF `OffsetTimeOriginal`을 반영한다
- 동행자가 나온 사진은 쓰지 않는다(예외·식별 기준은 여행별 `CLAUDE.md`). 일부만 나오면 `trim`으로 공개 파일에서 잘라 낸다
- 장소 좌표·시각은 사진 EXIF GPS의 중앙값. 고도는 공식/문헌 값이 있으면 그 값, 없으면 GPS 중앙값에서 지오이드만큼 뺀 값(GPS 고도는 타원체 기준: 규슈 약 31m, 홋카이도 약 30m, 한국 약 25m, 대만 약 20m 높다). 평지 시내 장소는 생략
- 문구는 사진·촬영 시각·GPS·본인 메모로 확인되는 것만 단정한다. 모르는 가게는 일반 명칭으로 쓴다
- `trips.local.json`(git 제외) = 여행별 로컬 설정: `{ "<slug>": { "source": 원본 사진 폴더, "zones": 프라이버시 구역 } }`. 파이프라인 스크립트는 `scripts/lib/trips.mjs`로 여행 폴더와 이 파일을 읽는다
- 파이프라인 스크립트(`photos`, `tracks`, `photos:upload`)는 인자가 없으면 모든 여행, `-- --trip <slug>`면 그 여행만
- 사진 선정은 dayXX.md의 `photos`/`cover`가 기준. 경로는 `/photos/<slug>/dayXX/<원본파일명>.jpg`, 파일 이름은 영문·숫자·`_-`만 — `20261127_133529(0).jpg` 같은 중복 사본은 `pnpm photos`가 건너뛰므로 괄호 없는 원본을 쓴다 (checkTrip이 확인). 운영 빌드는 `photos.json`에 없는(변환 안 된) 사진이 있으면 실패한다 — 개발 서버는 플레이스홀더. R2 키 = URL 경로에서 앞의 `/`만 뺀 것
- `pnpm photos` → md에 적힌 사진만 원본에서 찾아 `public/photos/<slug>/dayXX/`에 `<이름>.jpg`(2400px, 라이트박스) + `<이름>-md.webp`(1200px, 카드)로 변환, EXIF 전부 제거
- 변환된 사진은 git에 넣지 않는다 (`.gitignore`). 사진 크기는 여행 폴더의 `photos.json`(커밋됨)에 있어 사진 파일 없이도 빌드된다
- 새 여행의 사진은 관리자 화면에서 파일로 올린다(변환·EXIF 제거·R2까지 한 번에, 파일 이름은 원본 이름에서 영문·숫자·`_-`만). 원본 폴더에서 md 경로로 고르는 방식(`pnpm photos`)은 기존 여행용
- 사진 추가/변경 순서: dayXX.md 수정 → `pnpm photos` → `pnpm photos:upload`(바뀐 파일만 R2에 업로드) → `pnpm cf:deploy`
- `pnpm cf:preview`(운영 빌드)의 사진은 원격 사진 도메인에서 온다 → 새 사진은 `pnpm photos:upload` 뒤에 보인다
- 링크 미리보기 `/photos/<slug>/og.jpg`(1200×630)는 `pnpm photos`가 trip.yaml `heroDay`의 표지(첫 화면 사진)로 만든다. `/`는 가장 최근 여행의 것을 쓴다
- trip.yaml `tracks.maxAltitude`: GPS 고도가 이보다 높은 점(착륙 직전 기내 사진) 제외. `tracks.dayStartHour`: 현지 그 시각 전 사진은 전날 경로(자정 넘어 도착한 첫날). 사진 궤적이 있는 날도 맨 앞·맨 뒤의 `kind: flight` 장소는 경로선에 이어 붙는다
- `pnpm tracks` → 원본 사진 전체의 GPS를 실제 시각(EXIF 오프셋 반영) 순으로 이어 날짜별 경로(`tracks.json`) 생성, 시속 180km 초과 점은 GPS 오류로 제외. 날짜 구분은 trip.yaml `utcOffset`, `tracks.skipDays`(비행뿐인 날 등)는 장소를 잇는 선, `tracks.bbox` 밖 점은 버림
- `.scratch/` (git 제외)에 EXIF 스캔(`scan.json`)·밀착 인화 스크립트가 있다: `node .scratch/sheet.mjs <날짜> <시작> <끝> <이름> [최대장수]`

## 운영 메모
- 개발 서버가 이미 떠 있을 때(다른 세션) 하나 더 띄우려면 `.claude/launch.json`의 `dev-4322`(`astro dev --ignore-lock`)
- `driveKm`은 사진 GPS 직선거리 × 1.25 추정치
- 배포 주소: https://tour-record.page (Cloudflare Registrar, `cloudflare.config.ts`의 `domains`). https://tour-record.akswnd55.workers.dev 도 계속 열려 있다(og:url은 `site` 기준이라 새 주소). 주소를 바꾸면 `astro.config.mjs`의 `site`를 교체
- 사진 도메인은 CDN이 30일 캐시한다(R2 객체의 `Cache-Control`). 같은 파일 이름으로 사진을 바꿨으면 업로드 뒤 Cloudflare 대시보드 → tour-record.page 영역 → 캐시 퍼지(URL: `https://photos.tour-record.page/photos/...`). 도메인을 바꾸면 `src/lib/site.ts`의 PHOTO_ORIGIN과 `public/_redirects`를 같이

## 남은 일
- 관리자: 기존 여행 수정, "발행" 버튼(deploy), 사진 GPS로 이동 경로(tracks.json)까지 만들기
- 짧은 영상 클립(음소거 루프) 추가 — 원본 영상은 아직 어느 여행에도 쓰지 않음
- 사진이 드문 구간의 경로는 직선 → 필요하면 OSRM으로 도로 스냅
