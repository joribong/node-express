// 오늘의 질문: 전 세계 누구에게나 같은 날 같은 질문을 먼저 보여 줍니다. 표가 한곳에 모여, 방문자가 적을 때도 결과가 빨리 의미를 갖습니다.
// 날짜는 세계 어디서나 같은 UTC로 셉니다. 한국에서는 아침 9시에 바뀝니다.
const DAY = 864e5, START = Date.UTC(2026, 11, 28);
const LIST = ['pizza', 'pet', 'shoes', 'mint', 'button', 'cereal', 'time', 'ketchup', 'shower', 'water', 'seat', 'paste', 'robot', 'dinner', 'trip', 'staple', 'music', 'toast', 'sour', 'egg', 'fold', 'paper', 'matcha', 'outfit', 'sofa', 'cake', 'door', 'flowers', 'shop', 'logo'];
const SPECIAL = { '2026-12-31': 'newyear', '2027-01-01': 'goal' };
const dayOf = (at = Date.now()) => Math.floor((at - START) / DAY);
const keyOf = day => new Date(START + day * DAY).toISOString().slice(0, 10);
const daily = day => (day < 0 ? null : SPECIAL[keyOf(day)] || LIST[day % LIST.length]);
// 앞으로 오늘의 질문이 될 것들은 평소 순서에서 맨 뒤로 미룹니다. 미리 답해 버리면 그날 할 것이 없어집니다.
const later = day => [...new Set(Array.from({ length: LIST.length - 1 }, (_, i) => daily(day + 1 + i)))].filter(id => id !== daily(day));
const left = (at = Date.now()) => DAY - (at - START) % DAY;
// votes: 질문 번호 → 투표한 날. 그날까지 그날의 질문에 답했으면 이어진 것으로 봅니다. 오늘 아직 안 했으면 어제까지 이어진 날수입니다.
function streak(votes, today) {
  const did = d => daily(d) !== null && votes.has(daily(d)) && votes.get(daily(d)) <= d;
  let n = 0; for (let d = did(today) ? today : today - 1; did(d) && n < 999; d--) n++;
  return n;
}
module.exports = { LIST, SPECIAL, dayOf, daily, later, left, streak };
