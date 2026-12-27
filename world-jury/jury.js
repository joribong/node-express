/*
 * 가상 배심원 계산부 (체험판 전용)
 * 10개 나라에서 10명씩, 모두 100명입니다. 실제 사람이 아니며 사진을 보지 않고 무작위로 고릅니다.
 * 실제 서비스에서는 이 파일 대신 서버가 모은 진짜 표를 씁니다.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Jury = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var COUNTRIES = ['KR', 'US', 'BR', 'JP', 'FR', 'IN', 'DE', 'MX', 'NG', 'ID'];
  var EACH = 10, SIZE = COUNTRIES.length * EACH, LIVE_MS = 24000;

  function hash(text) { var h = 2166136261; for (var i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return h >>> 0; }
  function rng(seed) {
    var a = seed >>> 0;
    return function () { a = (a + 0x6d2b79f5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // 질문 하나에 대한 배심원 100명의 선택. 같은 id는 항상 같은 결과입니다.
  // 돌려주는 값: [{ c: 나라, v: 0(A) 또는 1(B), at: 투표한 순서 0~99 }]
  function votes(id) {
    var r = rng(hash('jury:' + id)), lean = 0.28 + r() * 0.44, out = [];
    COUNTRIES.forEach(function (c) {
      var p = Math.min(0.95, Math.max(0.05, lean + (r() - 0.5) * 0.6));
      for (var i = 0; i < EACH; i++) out.push({ c: c, v: r() < p ? 0 : 1 });
    });
    var order = out.map(function (_, i) { return i; });
    for (var i = order.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = order[i]; order[i] = order[j]; order[j] = t; }
    order.forEach(function (n, at) { out[n].at = at; });
    return out;
  }

  // 지금까지 도착한 표를 셉니다. arrived를 빼면 100표 전부입니다.
  function tally(id, arrived) {
    var limit = arrived === undefined ? SIZE : arrived, by = {}, a = 0, n = 0;
    COUNTRIES.forEach(function (c) { by[c] = { a: 0, b: 0 }; });
    votes(id).forEach(function (x) { if (x.at < limit) { n++; if (x.v) by[x.c].b++; else { by[x.c].a++; a++; } } });
    return { a: a, b: n - a, n: n, by: by, percentA: n ? Math.round(a / n * 100) : 0 };
  }

  // 올린 뒤 지난 시간(ms)에 따라 도착한 표의 수
  function arrivedAt(ms) { return Math.max(0, Math.min(SIZE, Math.floor(ms / LIVE_MS * SIZE))); }

  // 내 선택과 나라별 배심원이 얼마나 같았는지. choices: { 질문id: 0 또는 1 }
  function closeness(choices) {
    var ids = Object.keys(choices), same = 0, by = {};
    COUNTRIES.forEach(function (c) { by[c] = 0; });
    ids.forEach(function (id) {
      var t = tally(id), k = choices[id] ? 'b' : 'a';
      same += t[k];
      COUNTRIES.forEach(function (c) { by[c] += t.by[c][k]; });
    });
    var n = ids.length || 1;
    var list = COUNTRIES.map(function (c) { return { c: c, percent: Math.round(by[c] / (n * EACH) * 100) }; }).sort(function (x, y) { return y.percent - x.percent; });
    return { count: ids.length, world: Math.round(same / (n * SIZE) * 100), list: list };
  }

  return { COUNTRIES: COUNTRIES, SIZE: SIZE, EACH: EACH, LIVE_MS: LIVE_MS, votes: votes, tally: tally, arrivedAt: arrivedAt, closeness: closeness };
});
