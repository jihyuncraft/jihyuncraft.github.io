// 실행: node --test test/site.test.mjs   (브라우저 없이 화면 규칙만 확인)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { esc, paras, yearOf } from '../js/util.js';
import { parseRoute } from '../js/router.js';
import { sortExhibitions, filterExhibitions, interleave, coverOf, nextExhibition } from '../js/exhibitions.js';

test('글은 HTML로 해석하지 않고, 빈 줄은 문단이 된다', () => {
  assert.equal(esc('<b>"a"</b>'), '&lt;b&gt;&quot;a&quot;&lt;/b&gt;');
  assert.equal(paras('첫 줄\n둘째 줄\n\n새 문단'), '<p>첫 줄<br>둘째 줄</p><p>새 문단</p>');
});

test('주소 해석: 없는 분류는 첫 분류(Vessels), 예전 news 주소는 전시로', () => {
  assert.deepEqual(parseRoute('#/works/hap'), { view: 'works', page: 'works', arg: 'hap', key: 'works/hap' });
  assert.equal(parseRoute('#/works/zzz').arg, 'vessels');
  assert.equal(parseRoute('/works/tangram/').key, 'works/tangram');
  assert.equal(parseRoute('/exhibitions/2/').view, 'exhibition');
  assert.equal(parseRoute('/').view, 'home');
  assert.equal(parseRoute('#/news').view, 'exhibitions');
  assert.equal(parseRoute('#/exhibitions/2').view, 'exhibition');
  assert.equal(parseRoute('#/about', 'en').arg, 'en');
  assert.equal(parseRoute('#/없는화면').view, 'home');
  assert.equal(parseRoute('').view, 'home');
});

test('전시: 연도 최근순, 같은 해는 입력 순서, 대표 이미지 대체 순서', () => {
  const items = [{ title: 'a', period: '2022.11.30' }, { title: 'b', year: '2026' }, { title: 'c', year: '2026' }];
  assert.deepEqual(sortExhibitions(items).map(n => n.title), ['b', 'c', 'a']);
  assert.equal(yearOf(items[0]), '2022');
  assert.equal(coverOf({ photos: ['p1'], poster: 'po' }), 'p1');
  assert.equal(coverOf({ cover: 'c', photos: ['p1'] }), 'c');
  assert.equal(coverOf({ photos: [], poster: 'po' }), 'po');
  assert.equal(nextExhibition(items, 1).title, 'c');   // 목록 순서 b, c, a
  assert.equal(nextExhibition(items, 0).title, 'b');   // 끝에서는 처음으로
  assert.equal(nextExhibition([items[0]], 0), null);
  const mixed = sortExhibitions([{ title: 'g26', year: '2026', type: '단체전' }, { title: 's22', year: '2022', type: '개인전' }, { title: 'f25', year: '2025', type: '아트페어' }]);
  assert.deepEqual(mixed.map(n => n.title), ['s22', 'g26', 'f25']);   // 개인전 먼저, 그다음 최근 연도순
  assert.deepEqual(filterExhibitions(mixed, 'solo').map(n => n.title), ['s22']);
  assert.deepEqual(filterExhibitions(mixed, 'group').map(n => n.title), ['g26', 'f25']);
});

test('전시 상세: 전경 한 장마다 작품 두 개, 남은 작품은 끝에', () => {
  assert.deepEqual(interleave(['s1', 's2'], [1, 2, 3, 4, 5]),
    [{ shot: 's1' }, { pair: [1, 2] }, { shot: 's2' }, { pair: [3, 4] }, { pair: [5] }]);
  assert.deepEqual(interleave(['s1'], []), [{ shot: 's1' }]);
});

import { exLangs } from '../js/exhibitions.js';
test('전시 소개 글: 채워진 언어만, 한국어가 먼저', () => {
  assert.deepEqual(exLangs({ text: '가', textEn: 'a', textJa: '日' }).map(l => l.code), ['ko', 'en']);
  assert.deepEqual(exLangs({}), []);
});

import { readFileSync, existsSync } from 'node:fs';
import { variant, srcsetOf, setSizes, img } from '../js/util.js';
const root = new URL('..', import.meta.url);
test('작은 사진: 만들어 둔 폭만 쓰고, 없으면 원본만 쓴다', () => {
  assert.equal(variant('/images/a/1.jpg', 640), '/images/w/a__1-640.webp');
  setSizes({ '/images/a/1.jpg': [2000, 1000, [640]], '/images/a/2.jpg': [500, 300] });
  assert.equal(srcsetOf('/images/a/1.jpg'), '/images/w/a__1-640.webp 640w, /images/a/1.jpg 2000w');
  assert.equal(srcsetOf('/images/a/2.jpg'), '');
  setSizes({ '/images/a/3.jpg': [1500, 1000, [1080, 1500]] });   // 원본과 폭이 같은 사본이 있으면 원본은 뺀다
  assert.equal(srcsetOf('/images/a/3.jpg'), '/images/w/a__3-1080.webp 1080w, /images/w/a__3-1500.webp 1500w');
  assert.ok(!img('/images/new.webp', '').includes('srcset="'));
  setSizes({});
});
test('site.json 의 모든 사진 파일이 있고, 이미지는 자동 다크모드를 끈 화면에 보인다', () => {
  const s = readFileSync(new URL('content/site.json', root), 'utf8');
  for (const [, p] of s.matchAll(/"(\/images\/[^"]+)"/g)) assert.ok(existsSync(new URL('.' + encodeURI(p), root)), p);
  assert.ok(readFileSync(new URL('index.html', root), 'utf8').includes('content="only light"'));
});

test('삼성 인터넷 강제 어둡게: 바뀐 색을 반전하면 원래 색이 된다', () => {
  // 변환식과 범위: github.com/GUMBOKIM/samsung-forced-dark-mode (MIT, 삼성 인터넷 31.0 실측)
  const RANGE = { root: [.004, .08], back: [.004, .12], text: [.29, 1] };
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const darken = (h, role) => {
    const c = rgb(h), y = (.299 * c[0] + .587 * c[1] + .114 * c[2]) / 255, [min, max] = RANGE[role];
    const m = role === 'text' && y < .85 ? 1 - y : y;
    return c.map(v => Math.max(0, Math.min(255, v + (min + m * (max - min) - y) * 255)));
  };
  const css = readFileSync(new URL('../css/site.css', import.meta.url), 'utf8');
  const root = css.match(/:root\{[\s\S]*?\n\}/)[0], fix = css.match(/html\.forced-dark\{.*\}/)[0];
  const token = (s, n) => s.match(new RegExp(`--${n}:(#\\w{6})`))[1];
  const same = (got, want, name) => got.forEach((v, i) => assert.ok(Math.abs(v - rgb(want)[i]) <= 2, `${name}: ${got} ≠ ${rgb(want)}`));
  const inverted = c => c.map(v => 255 - v);
  for (const n of ['ink', 'soft', 'mute', 'lacquer']) same(inverted(darken(token(fix, n), 'text')), token(root, n), n);
  same(inverted(darken(token(fix, 'bg'), 'back')), token(root, 'bg'), 'bg');
  same(inverted(darken(css.match(/\.forced-dark body\{background:(#\w{6})/)[1], 'root')), token(root, 'bg'), 'body');
  for (const [, band] of css.matchAll(/\.forced-dark [^{]*\{[^}]*filter:invert\(1\);background:(#\w{6})/g)) same(darken(band, 'back'), token(root, 'ink'), '검은 띠');
});
