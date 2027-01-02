/* 여러 화면이 같이 쓰는 작은 도구. DOM에 의존하지 않는 함수는 test/site.test.mjs 로 확인한다. */

export const $ = (s, root = document) => root.querySelector(s);
export const $$ = (s, root = document) => [...root.querySelectorAll(s)];

/* 관리 화면에서 입력한 글은 HTML로 해석하지 않는다 */
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* 파일 이름에 한글·공백이 있어도 깨지지 않게 */
export const url = p => esc(encodeURI(p || '').replace(/,/g, '%2C'));

/* 빈 줄은 문단, 줄바꿈은 <br> */
export const paras = t => String(t || '').trim().split(/\n\s*\n/).filter(Boolean)
  .map(p => `<p>${esc(p.trim()).replace(/\n/g, '<br>')}</p>`).join('');

/* 사진 태그. 파일이 없으면 data-hide-broken 이 붙은 가장 가까운 묶음을 지운다 */
let SIZES = {};
export const setSizes = s => { SIZES = s; };
/* 화면 폭에 맞는 작은 사진(tools/build-images.mjs 가 만든 images/w/ 한 폴더). 없으면 원본만 쓴다 */
export const variant = (src, w) => '/images/w/' + src.replace(/^\/images\//, '').replace(/\.\w+$/, '')
  .replace(/\//g, '__').replace(/[^\w.-]/g, c => c.codePointAt(0).toString(16)) + `-${w}.webp`;
export const sizeOf = src => SIZES[src];
export const srcsetOf = src => {
  const s = SIZES[src];
  if (!s?.[2]?.length) return '';
  const set = s[2].map(w => `${url(variant(src, w))} ${w}w`);
  if (s[2].at(-1) < s[0]) set.push(`${url(src)} ${s[0]}w`);   // 같은 폭이 둘이면 안 된다
  return set.join(', ');
};
export const COL = '(min-width:960px) max(400px, min(35vw, 640px)), 90vw';   // 목록·상세의 사진 폭
export const img = (src, alt, eager = false, sizes = COL) => {
  const set = srcsetOf(src);
  return `<img src="${url(src)}"${set ? ` srcset="${set}" sizes="${sizes}"` : ''} alt="${esc(alt)}"${SIZES[src] ? ` width="${SIZES[src][0]}" height="${SIZES[src][1]}"` : ''}${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async" onerror="if(this.srcset){this.srcset='';this.src=this.src}else this.closest('[data-hide-broken]')?.remove()">`;
};

/* 전시 연도: 입력한 연도가 없으면 전시일의 첫 네 자리 숫자 */
export const yearOf = n => n.year || ((n.period || '').match(/\d{4}/) || [''])[0];
