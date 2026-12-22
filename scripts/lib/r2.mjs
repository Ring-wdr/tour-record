// public/photos/<slug>/의 변환본을 R2 버킷에 올린다 — pnpm photos:upload와 관리자 저장이 같이 쓴다.
// R2 키 = URL 경로 (photos/<slug>/dayXX/...).
// Cloudflare CLI(cf)에는 일괄 업로드가 없어 한 장씩, 원격은 CONCURRENCY장씩 동시에 올린다.
// 올린 파일은 내용 해시를 .r2-uploaded.<버킷>[.dev].local.json(git 제외)에 한 장마다 기록한다 → 다음에는 건너뛰고, 중간에 멈춰도 이어서 올린다.
import { readdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';

const TYPES = { jpg: 'image/jpeg', webp: 'image/webp' };

const BUCKET = 'tour-record-photos';
const CONCURRENCY = 8;
// `cf r2 objects put`에는 Cache-Control 옵션이 없어 요청 헤더로 붙인다 (사진 도메인의 30일 캐시가 이 값에서 나온다)
const API_HEADERS = JSON.stringify({ 'Cache-Control': 'public, max-age=2592000' });

const walk = (d) =>
  existsSync(d) ? readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)])) : [];

/** 파일 하나를 `cf r2 objects put`으로 올린다 — 실패하면 cf의 마지막 출력과 함께 오류 */
function put({ key, file }, { bucket, local, root }) {
  const args = [
    join('node_modules', 'cf', 'bin', 'cf'),
    'r2', 'objects', 'put', key,
    '--bucket-name', bucket,
    '--file', file,
    '--content-type', TYPES[key.split('.').pop().toLowerCase()],
    ...(local ? ['--local'] : []),
  ];
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, args, {
      cwd: root,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, CLOUDFLARE_API_HEADERS: API_HEADERS },
    });
    let tail = '';
    const onData = (b) => (tail = (tail + b).slice(-2000));
    p.stdout.on('data', onData);
    p.stderr.on('data', onData);
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${key}: cf exited ${code}\n${tail.trim()}`))));
  });
}

/**
 * @param {{ slugs: string[], local?: boolean, root?: string, log?: (s: string) => void }} o
 * @returns {Promise<{ bucket: string, total: number, uploaded: number }>}
 */
export async function uploadPhotos({ slugs, local = false, root = '.', log = console.log }) {
  const bucket = BUCKET;
  const state = join(root, `.r2-uploaded.${bucket}${local ? '.dev' : ''}.local.json`);
  const publicDir = join(root, 'public');
  const files = slugs.flatMap((slug) => walk(join(publicDir, 'photos', slug))).filter((f) => /\.(jpg|webp)$/i.test(f));
  const done = existsSync(state) ? JSON.parse(readFileSync(state, 'utf8')) : {};
  const hash = (f) => createHash('md5').update(readFileSync(f)).digest('hex');
  const todo = files
    .map((f) => ({ file: f, key: relative(publicDir, f).split(sep).join('/'), md5: hash(f) }))
    .filter((x) => done[x.key] !== x.md5);

  log(`[r2] ${files.length} files · ${todo.length} to upload → ${bucket}${local ? ' (local)' : ''}`);

  const queue = [...todo];
  let uploaded = 0;
  let failed;
  const worker = async () => {
    while (queue.length && !failed) {
      const x = queue.shift();
      try {
        await put({ key: x.key, file: relative(root, x.file) }, { bucket, local, root });
      } catch (e) {
        failed ??= e;
        return;
      }
      done[x.key] = x.md5;
      writeFileSync(state, JSON.stringify(done, null, 1));
      uploaded += 1;
      if (uploaded % 20 === 0 || uploaded === todo.length) log(`[r2] ${uploaded}/${todo.length} uploaded`);
    }
  };
  // 로컬 저장소는 동시에 열면 충돌할 수 있어 한 장씩
  await Promise.all(Array.from({ length: local ? 1 : CONCURRENCY }, worker));
  if (failed) throw failed;
  return { bucket, total: files.length, uploaded: todo.length };
}
