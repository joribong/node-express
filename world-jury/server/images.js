const path = require('path');
const sharp = require('sharp');
const { QUESTIONS } = require('../public/series');
const { PHOTOS } = require('../public/photos');
const photo = (id, side) => (Object.hasOwn(PHOTOS, id) ? path.join(__dirname, 'photos', `${id}-${side}.jpg`) : null);

// 올린 사진을 열어 보고 다시 저장합니다. 사진이 아닌 파일은 여기서 걸러지고, 위치 같은 숨은 정보도 사라집니다.
async function clean(base64) {
  if (typeof base64 !== 'string' || base64.length > 2_000_000) throw Object.assign(new Error('photo'), { status: 400, code: 'photo' });
  try {
    const im = sharp(Buffer.from(base64.replace(/^data:image\/\w+;base64,/, ''), 'base64'), { limitInputPixels: 30_000_000, failOn: 'error' });
    const { format, width, height } = await im.metadata();
    if (!['jpeg', 'png', 'webp'].includes(format) || width < 100 || height < 100) throw new Error('format');
    return await im.rotate().resize(900, 900, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#fff' }).jpeg({ quality: 78, mozjpeg: true }).toBuffer();
  } catch { throw Object.assign(new Error('photo'), { status: 400, code: 'photo' }); }
}

// 링크를 공유할 때 메신저에 보이는 그림: 비스듬히 놓인 사진 카드 두 장과 아직 비어 있는 하트.
const HEART = 'M12 21C5 15.5 2 12 2 8a5 5 0 0 1 10-1.5A5 5 0 0 1 22 8c0 4-3 7.5-10 13z';
async function pair(a, b) {
  const cards = await Promise.all([a, b].map(async (x, i) => {
    const src = 'data:image/jpeg;base64,' + (await sharp(x).resize(480, 480, { fit: 'cover' }).flatten({ background: '#fff' }).jpeg({ quality: 88 }).toBuffer()).toString('base64'), at = i ? 866 : 334, hx = i ? 226 : -226;
    return `<g transform="translate(${at} 312) rotate(${i ? 4 : -4})"><rect x="-254" y="-240" width="508" height="508" rx="64" fill="#3a1220" opacity=".12"/><rect x="-254" y="-254" width="508" height="508" rx="64" fill="#fff"/><g clip-path="url(#r)"><image href="${src}" x="-240" y="-240" width="480" height="480"/></g><circle cx="${hx}" cy="222" r="66" fill="#fff"/><path transform="translate(${hx - 40} 184) scale(3.35)" d="${HEART}" fill="none" stroke="#c81e55" stroke-width="2.2"/></g>`;
  }));
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><defs><clipPath id="r"><rect x="-240" y="-240" width="480" height="480" rx="52"/></clipPath></defs><rect width="1200" height="630" fill="#ffe1d9"/>${cards.join('')}</svg>`)).jpeg({ quality: 82 }).toBuffer();
}
const art = id => { const s = QUESTIONS.find(x => x.id === id); return s && photo(id, 0) ? [0, 1].map(i => photo(id, i)) : s && [s.a, s.b].map(x => Buffer.from(x.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="700" height="700" '))); };

module.exports = { clean, pair, art, photo };
