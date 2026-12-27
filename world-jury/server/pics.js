// public/more.js에 적힌 질문의 그림을 만듭니다: 바탕색, 그림자, 그림 한두 개.
// 그림 재료(pics.json)는 Microsoft의 Fluent Emoji(MIT)입니다. 허락 조건은 pics-license.txt에 있습니다.
// 재료를 더하려면 npm의 @iconify-json/fluent-emoji-flat에서 같은 이름의 body를 pics.json에 옮깁니다.
const ICONS = require('./pics.json');
const { QUESTIONS } = require('../public/more');

const icon = (name, x, y, size) => `<g transform="translate(${x - size / 2} ${y - size / 2}) scale(${size / 32})">${ICONS[name]}</g>`;
// 찬성과 반대는 색이 아니라 모양으로만 구분합니다. 어느 쪽도 정답처럼 보이지 않게 하려는 것입니다.
const mark = yes => `<circle cx="296" cy="258" r="54" fill="#fff"/><circle cx="296" cy="258" r="54" fill="none" stroke="#111314" stroke-width="8"/><path d="${yes ? 'M270 260l18 20 36-42' : 'M276 238l40 40M316 238l-40 40'}" stroke="#111314" stroke-width="14" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
const PLACES = { 1: [[200, 196, 250]], 2: [[136, 150, 180], [264, 250, 180]], 3: [[200, 122, 154], [122, 264, 154], [278, 264, 154]] };

function draw([bg, spec]) {
  const [main, extra] = spec.split('+'), [name, n = 1] = main.split('*');
  let s = `<rect width="400" height="400" fill="${bg}"/>` + (+n === 1 ? '<ellipse cx="200" cy="332" rx="106" ry="13" fill="#000" opacity=".14"/>' : '') + PLACES[n].map(p => icon(name, ...p)).join('');
  if (extra) s += extra === 'yes' || extra === 'no' ? mark(extra === 'yes') : icon(extra, 292, 262, 116);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="700" height="700">${s}</svg>`;
}
const MADE = new Map(QUESTIONS.filter(q => q.pics).map(q => [q.id, q.pics.map(draw)]));

module.exports = { mark, pic: (id, side) => (MADE.get(id) || [])[side] };
