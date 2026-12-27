// 진짜 사진을 질문에 붙입니다: node scripts/add-photos.js sources.json
// sources.json: { 질문번호: [{ file, by, page, license, sign }, { ... }] }. sign(yes, no)은 사진 위의 체크와 엑스 표시로, 안 적어도 됩니다. 사진을 정사각형으로 잘라 server/photos에 넣고, 찍은 사람을 public/photos.js에 적습니다.
const fs = require('fs'), path = require('path'), sharp = require('sharp');
const { QUESTIONS } = require('../public/series');
const LIST = path.join(__dirname, '..', 'public', 'photos.js'), DIR = path.join(__dirname, '..', 'server', 'photos');

// 찬성과 반대는 색이 아니라 모양으로만 구분합니다. 어느 쪽도 정답처럼 보이지 않게 하려는 것입니다.
const mark = yes => `<circle cx="296" cy="258" r="54" fill="#fff"/><circle cx="296" cy="258" r="54" fill="none" stroke="#111314" stroke-width="8"/><path d="${yes ? 'M270 260l18 20 36-42' : 'M276 238l40 40M316 238l-40 40'}" stroke="#111314" stroke-width="14" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;

(async () => {
  const add = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), all = { ...require('../public/photos').PHOTOS };
  for (const id in all) if (!QUESTIONS.some(q => q.id === id)) delete all[id]; // 없어진 질문
  fs.mkdirSync(DIR, { recursive: true });
  for (const [id, pair] of Object.entries(add)) {
    const q = QUESTIONS.find(x => x.id === id); if (!q || pair.length !== 2) throw new Error('질문 번호나 사진 수가 틀림: ' + id);
    for (const side of [0, 1]) {
      const p = pair[side], sign = p.sign;
      if (!p.by || !/^https:/.test(p.page) || !/^https:/.test(p.license)) throw new Error('출처가 빠짐: ' + id);
      let im = sharp(await sharp(p.file).rotate().resize(900, 900, { fit: 'cover', position: 'attention' }).toBuffer());
      if (sign) im = im.composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="900" height="900">${mark(sign === 'yes')}</svg>`) }]);
      await im.jpeg({ quality: 76, mozjpeg: true }).toFile(path.join(DIR, `${id}-${side}.jpg`));
    }
    all[id] = pair.map(p => [p.by, p.page, p.license]);
  }
  const rows = Object.keys(all).sort().map(k => `    ${JSON.stringify(k)}: ${JSON.stringify(all[k])}`).join(',\n');
  fs.writeFileSync(LIST, `/* 진짜 사진을 쓰는 질문과 찍은 사람: 번호: [[이름, 원본 주소, 이용 조건], [ ... ]]. scripts/add-photos.js가 만듭니다. */
(function (root) {
  'use strict';
  root.PHOTOS = {
${rows}
  };
  // 질문 그림의 주소. 코드 안에 그림이 들어 있는 질문(art.js)은 빈 값입니다.
  root.artUrl = function (q, side) { return root.PHOTOS[q.id] ? '/art/' + q.id + '/' + side + '.jpg' : ''; };
})(typeof module === 'object' && module.exports ? module.exports : self);
`);
})();
