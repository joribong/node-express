const sharp = require('sharp');
const { QUESTIONS } = require('../public/art');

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

// 링크를 공유할 때 메신저에 보이는 그림: 두 장을 나란히 놓습니다.
async function pair(a, b) {
  const half = x => sharp(x).resize(596, 630, { fit: 'cover' }).png().toBuffer();
  return sharp({ create: { width: 1200, height: 630, channels: 3, background: '#fff' } })
    .composite([{ input: await half(a), left: 0, top: 0 }, { input: await half(b), left: 604, top: 0 }]).jpeg({ quality: 80 }).toBuffer();
}
const art = id => { const s = QUESTIONS.find(x => x.id === id); return s && [s.a, s.b].map(x => Buffer.from(x.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="700" height="700" '))); };

module.exports = { clean, pair, art };
