// 우리가 만든 게임. 코드는 같은 이름의 .html 파일에 있습니다. added.json은 scripts/add-games.py가 채웁니다.
module.exports = [
  { id: 'half', kinds: ['calm'], title: { ko: '반으로 자르기', en: 'Cut it in half' }, how: { ko: '그어서 정확히 절반으로 나누세요', en: 'Slice each shape into two equal halves' } },
  { id: 'stack', kinds: ['quick'], title: { ko: '아슬아슬 탑', en: 'Wobbly tower' }, how: { ko: '눌러서 층을 딱 맞게 놓으세요', en: 'Tap to drop each floor right on top' } },
  { id: 'ten', kinds: ['calm'], title: { ko: '딱 10초', en: 'Exactly ten' }, how: { ko: '시계 없이 10초에 멈추세요', en: 'Stop at ten seconds without a clock' } },
  { id: 'odd', kinds: ['quick'], title: { ko: '다른 색 하나', en: 'Odd one out' }, how: { ko: '색이 다른 칸을 30초 동안 찾으세요', en: 'Find the odd colour for 30 seconds' } },
  { id: 'rope', kinds: ['quick', 'funny'], title: { ko: '꼬마 줄넘기', en: 'Skip rope' }, how: { ko: '줄이 발밑에 올 때 누르세요', en: 'Tap when the rope reaches your feet' } },
  { id: 'echo', kinds: ['brain'], title: { ko: '북소리 따라하기', en: 'Drum echo' }, how: { ko: '들은 순서대로 북을 치세요', en: 'Play the drums back in order' } }
].concat(require('./added.json'));
