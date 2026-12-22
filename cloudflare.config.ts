import { defineConfig } from 'cf/config';

// 여러 여행을 담는 사이트 — 정적 파일(dist)만 배포한다: pnpm cf:deploy = astro build → cf deploy dist
// 에셋 폴더는 배포 명령의 인자로 준다. entrypoint(Worker 코드)를 넣으면 `cf deploy dist`가 실패한다.
// 옛 사진 주소 /photos/* → 사진 도메인 301은 public/_redirects, 사진 제외는 public/.assetsignore
export default defineConfig({
  worker: {
    name: 'tour-record',
    compatibilityDate: '2026-09-01',
    // 커스텀 도메인 — 배포하면 DNS 레코드와 인증서를 Cloudflare가 만든다
    domains: ['tour-record.page'],
    // 이미 공유된 workers.dev 링크도 계속 열리게
    workersDev: true,
    assets: { notFoundHandling: '404-page' },
  },
});
