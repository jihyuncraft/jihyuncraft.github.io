// 실행: npm i --no-save sharp && node tools/build-images.mjs && node tools/build-pages.mjs   (사진을 추가하거나 바꾼 뒤)
// 만드는 것: images/w 의 작은 WebP 사본(휴대폰 1080, 태블릿 1680)과 content/sizes.json(사진 크기 + 만들어 둔 폭)
import { readdirSync, statSync, mkdirSync, existsSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { variant } from '../js/util.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), PHONE = 1080, TABLET = 1680, sizes = {};
const files = [];
(function walk(dir) {
  for (const name of readdirSync(join(ROOT, dir)).sort()) {
    const rel = dir + '/' + name;
    if (rel === 'images/w') continue;
    if (statSync(join(ROOT, rel)).isDirectory()) walk(rel);
    else if (/\.(jpe?g|png|webp)$/i.test(name)) files.push(rel);
  }
})('images');

const keep = new Set();
for (const rel of files) {
  const src = '/' + rel, file = join(ROOT, rel);
  const { width, height, orientation = 1 } = await sharp(file).metadata();
  const [w, h] = orientation > 4 ? [height, width] : [width, height], done = [];
  const top = Math.min(w, TABLET);   // 원본이 1680보다 작으면 원본 폭 그대로 압축만 한다
  for (const vw of PHONE < top * 0.9 ? [PHONE, top] : [top]) {
    const out = join(ROOT, variant(src, vw));
    if (!existsSync(out) || statSync(out).mtimeMs < statSync(file).mtimeMs) {
      mkdirSync(dirname(out), { recursive: true });
      await sharp(file).rotate().resize({ width: vw }).webp({ quality: 82 }).toFile(out);
    }
    if (statSync(out).size < statSync(file).size) { done.push(vw); keep.add(out); }   // 줄어들지 않으면 원본이 낫다
  }
  sizes[src] = done.length ? [w, h, done] : [w, h];
}
/* 원본이 지워진 사본은 정리한다 */
(function prune(dir) {
  if (!existsSync(dir)) return;
  for (const n of readdirSync(dir)) { const f = join(dir, n); statSync(f).isDirectory() ? prune(f) : keep.has(f) || rmSync(f); }
})(join(ROOT, 'images/w'));
writeFileSync(join(ROOT, 'content/sizes.json'), JSON.stringify(sizes));
console.log(`사진 ${files.length}장, 작은 사본 ${keep.size}장`);
