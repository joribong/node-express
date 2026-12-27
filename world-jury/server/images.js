const path = require('path');
const sharp = require('sharp');
const { QUESTIONS } = require('../public/more');
const { pic } = require('./pics');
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

// 점수판 글자. 서버에 글꼴이 없어도 똑같이 나오도록 Dela Gothic One(OFL)의 글자를 도형으로 넣었습니다. [모양, 너비]
const GLYPH = {"A": ["M671 0Q652 57 620 143H301L251 0H0L280 726H648L930 0ZM563 299Q525 404 485 509L461 574Q426 483 358 299Z", 943], "B": ["M854 216Q854 148 823 100Q792 53 712 26Q632 0 490 0H40Q48 194 48 363Q48 532 40 726H275V725H488Q612 725 684 704Q755 684 784 645Q814 606 814 546Q814 485 772 438Q729 390 626 361Q854 361 854 216ZM275 543V450H467Q529 450 554 461Q578 472 578 501Q578 524 552 534Q527 543 467 543ZM467 183Q519 183 546 188Q574 192 586 204Q598 215 598 235Q598 261 570 272Q541 284 467 284H275V183Z", 894], "?": ["M734 540Q734 480 705 437Q676 394 631 367L578 337Q535 313 521 304Q498 290 489 273Q480 256 480 233H251Q251 309 287 360Q323 412 408 450Q446 467 464 488Q481 508 481 534Q481 563 454 584Q426 605 384 605Q327 605 296 577Q264 549 264 498Q264 478 270 452Q190 475 31 475Q30 484 30 500Q30 584 74 650Q119 717 200 754Q280 792 384 792Q479 792 560 760Q640 728 687 671Q734 614 734 540ZM481 -20H249V158H481Z", 764], "%": ["M879 179Q879 128 854 87Q830 46 783 22Q736 -1 670 -1Q603 -1 556 22Q508 46 484 87Q459 128 459 179Q459 209 468 236L291 -1H60L371 415Q315 367 221 367Q154 367 106 390Q59 414 34 455Q10 496 10 547Q10 597 34 638Q59 679 106 702Q154 726 221 726Q287 726 334 702Q381 679 406 638Q430 597 430 547Q430 507 415 474L598 718H828L531 320Q585 358 670 358Q736 358 783 334Q830 311 854 270Q879 229 879 179ZM277 548Q277 569 260 584Q242 599 221 599Q198 599 180 584Q163 569 163 548Q163 526 180 510Q198 493 221 493Q242 493 260 510Q277 527 277 548ZM726 180Q726 201 708 216Q691 231 670 231Q647 231 630 216Q612 201 612 180Q612 158 630 142Q647 125 670 125Q691 125 708 142Q726 159 726 180Z", 889]};
function word(text, x, y, size) {
  const k = size / 1000; let out = '';
  for (const c of text) { out += `<path fill="#fff" transform="translate(${x} ${y}) scale(${k} ${-k})" d="${GLYPH[c][0]}"/>`; x += GLYPH[c][1] * k; }
  return out;
}
const BOARD = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect x="280" y="470" width="320" height="160" fill="#ff5a1f"/><rect x="600" y="470" width="320" height="160" fill="#00799a"/>${word('A', 302, 592, 62)}${word('?%', 372, 592, 116)}${word('B', 622, 592, 62)}${word('?%', 692, 592, 116)}</svg>`);

// 링크를 공유할 때 메신저에 보이는 그림: 두 장을 나란히 놓고, 아직 모르는 점수판을 얹습니다.
async function pair(a, b) {
  const half = x => sharp(x).resize(600, 630, { fit: 'cover' }).png().toBuffer();
  return sharp({ create: { width: 1200, height: 630, channels: 3, background: '#fff' } })
    .composite([{ input: await half(a), left: 0, top: 0 }, { input: await half(b), left: 600, top: 0 }, { input: BOARD, left: 0, top: 0 }]).jpeg({ quality: 80 }).toBuffer();
}
const art = id => { const s = QUESTIONS.find(x => x.id === id); return s && photo(id, 0) ? [0, 1].map(i => photo(id, i)) : s && s.pics ? [0, 1].map(i => Buffer.from(pic(id, i))) : s && [s.a, s.b].map(x => Buffer.from(x.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="700" height="700" '))); };

module.exports = { clean, pair, art, photo };
