// 실행: node tools/build-pages.mjs   (전시·작품 분류·사진을 추가하거나 index.html을 고친 뒤 실행)
// 사진을 바꿨으면 tools/build-images.mjs 를 먼저 실행한다.
// 만드는 것: 화면별 주소의 index.html(검색·공유용 제목과 설명, 구조화 데이터), 404.html, sitemap.xml
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { esc, yearOf, paras, setSizes, srcsetOf, url as src, COL } from '../js/util.js';
import { CATS, TYPE_EN, CV_LABELS } from '../js/constants.js';
import { coverOf, sortExhibitions } from '../js/exhibitions.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ORIGIN = 'https://jihyunkimcraft.com';
const site = JSON.parse(readFileSync(join(ROOT, 'content/site.json'), 'utf8'));
const base = readFileSync(join(ROOT, 'index.html'), 'utf8');

setSizes(JSON.parse(readFileSync(join(ROOT, 'content/sizes.json'), 'utf8')));   // tools/build-images.mjs 가 만든다

/* ---------- 화면별 페이지 ---------- */
const artist = { '@type': 'Person', name: '김지현', alternateName: 'Jihyun Kim', url: ORIGIN + '/' };
const abs = p => ORIGIN + encodeURI(p);
const spec = w => [w.mat, w.size, w.year].filter(Boolean).join(', ');
/* 자바스크립트를 못 읽는 검색 로봇·브라우저용 내용 */
const workText = c => `<h1>${esc(c.label)}</h1>` + (site.works[c.id] || []).map(w => `<p><img src="${src(w.img)}" alt="${esc(w.alt || w.title)}" width="320" loading="lazy"><br>${esc(w.title)}<br>${esc(spec(w))}</p>${paras(w.desc)}`).join('');
const exText = n => `<h1>${esc(n.title)} ${esc(n.titleEn)}</h1><p>${[n.sub, n.period, n.venue || n.place].filter(Boolean).map(esc).join('<br>')}</p>${paras(n.text)}`;
const cvText = l => ['education', 'solo', 'group', 'awards'].map(k => `<h2>${CV_LABELS[l][k]}</h2><ul>${site.about.cv[l][k].map(r => `<li>${r.year} ${esc(r.text)}</li>`).join('')}</ul>`).join('');
/* 구조화 데이터: 작품은 VisualArtwork, 날짜가 있는 전시는 ExhibitionEvent */
const workLd = c => ({ '@context': 'https://schema.org', '@type': 'ItemList', name: c.label, itemListElement: (site.works[c.id] || []).map((w, i) => ({ '@type': 'ListItem', position: i + 1,
  item: { '@type': 'VisualArtwork', name: w.title, creator: artist, image: abs(w.img), artMedium: w.mat || undefined, size: w.size || undefined, dateCreated: (w.year.match(/\d{4}/) || [])[0] } })) });
const exLd = n => {
  const d = (n.period || '').match(/(\d{4})\.\s?(\d+)\.\s?(\d+).*?[–-]\s?(?:(\d{4})\.\s?)?(\d+)\.\s?(\d+)/); if (!d) return null;
  const iso = (y, m, dd) => `${y}-${m.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  return { '@context': 'https://schema.org', '@type': 'ExhibitionEvent', name: n.title, alternateName: n.titleEn || undefined, startDate: iso(d[1], d[2], d[3]), endDate: iso(d[4] || d[1], d[5], d[6]),
    location: { '@type': 'Place', name: (n.place || n.venue).split(',')[0], address: n.venue || n.place }, performer: artist, image: abs(coverOf(n)) };
};
const titles = list => list.map(w => w.title).filter(Boolean).slice(0, 8).join(', ');
const pages = [
  { path: 'about', title: 'ABOUT', desc: '김지현 JIHYUN KIM 금속공예 작가 소개와 전시 이력.', image: site.about.imageKo, body: `<h1>김지현 JIHYUN KIM</h1>` + cvText('ko') + cvText('en') },
  ...CATS.map(c => ({ path: `works/${c.id}`, title: c.label, desc: `${c.label}: ${titles(site.works[c.id] || [])}`, image: site.works[c.id]?.[0]?.img, body: workText(c), ld: workLd(c), preload: true })),
  { path: 'exhibitions', title: 'EXHIBITIONS', desc: site.news.items.map(n => `${n.title} ${yearOf(n)}`).join(', '), image: coverOf(sortExhibitions(site.news.items)[0] || {}), preload: true,
    body: `<h1>Exhibitions</h1><ul>${sortExhibitions(site.news.items).map(n => `<li><a href="/exhibitions/${n._i}/">${esc(n.title)}, ${esc(yearOf(n))}</a></li>`).join('')}</ul>` },
  // ponytail: 전시 주소는 관리 화면의 순서 번호. 중간에 끼워 넣으면 번호가 밀리므로 새 전시는 맨 아래에 추가한다.
  ...site.news.items.map((n, i) => ({ path: `exhibitions/${i}`, title: n.title,
    desc: [TYPE_EN[n.type] || n.type, n.titleEn, n.period, n.place || n.venue].filter(Boolean).join(' / '), image: coverOf(n), body: exText(n), ld: exLd(n), preload: true })),
  { path: 'contact', title: 'CONTACT', desc: '김지현 JIHYUN KIM 연락처: 이메일, 인스타그램.' }
];

/* 화면 맨 위 사진을 스크립트보다 먼저 받아 둔다 */
const preloadTag = (p, sizes) => `<link rel="preload" as="image" fetchpriority="high" href="${src(p)}"${srcsetOf(p) ? ` imagesrcset="${srcsetOf(p)}" imagesizes="${sizes}"` : ''}>\n`;

const meta = (html, p) => {
  const title = esc(`${p.title} — JIHYUN KIM`), desc = esc(p.desc), url = `${ORIGIN}/${p.path}/`;
  const set = (re, v) => { if (!re.test(html)) throw new Error('index.html에서 못 찾음: ' + re); html = html.replace(re, v); };
  set(/<title>.*?<\/title>/, `<title>${title}</title>`);
  set(/(<meta name="description" content=")[^"]*/, `$1${desc}`);
  set(/(<link rel="canonical" href=")[^"]*/, `$1${url}`);
  set(/(<meta property="og:title" content=")[^"]*/, `$1${title}`);
  set(/(<meta property="og:description" content=")[^"]*/, `$1${desc}`);
  set(/(<meta property="og:url" content=")[^"]*/, `$1${url}`);
  if (p.image) set(/(<meta property="og:image" content=")[^"]*/, `$1${ORIGIN}${esc(encodeURI(p.image))}`);
  const add = (p.preload && p.image ? preloadTag(p.image, COL) : '') +
    (p.ld ? `<script type="application/ld+json">${JSON.stringify(p.ld).replace(/</g, '\\u003c')}</script>\n` : '');
  html = html.replace('</head>', () => add + '</head>');
  if (p.body) html = html.replace('</noscript>', () => `<div style="padding:24px">${p.body}</div></noscript>`);
  return html.replace('<!DOCTYPE html>', '<!DOCTYPE html>\n<!-- 자동 생성 파일. 고치지 말고 index.html을 고친 뒤 node tools/build-pages.mjs 를 실행한다 -->');
};
for (const p of pages) {
  mkdirSync(join(ROOT, p.path), { recursive: true });
  writeFileSync(join(ROOT, p.path, 'index.html'), meta(base, p));
}
// 아직 페이지를 만들지 않은 주소(관리 화면에서 막 추가한 전시 등)도 화면은 뜨게 한다
writeFileSync(join(ROOT, '404.html'), base.replace('<!DOCTYPE html>', '<!DOCTYPE html>\n<!-- 자동 생성 파일(index.html 사본) -->'));
writeFileSync(join(ROOT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${ORIGIN}/</loc></url>
${pages.map(p => `  <url><loc>${ORIGIN}/${p.path}/</loc></url>`).join('\n')}
</urlset>
`);
console.log(`페이지 ${pages.length}개`);
