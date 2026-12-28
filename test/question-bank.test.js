// 실행: npm test
// 문제 엔진이 만든 정답을 '다른 방법'으로 다시 계산해서 맞는지 확인합니다.
var test = require('node:test');
var assert = require('node:assert');
var B = require('../public/js/question-bank');
var CONCEPTS = require('../public/js/concepts').CONCEPTS;

var ROUNDS = 1500;

// 엔진 코드의 식을 그대로 베끼지 않고, 역산이나 에너지 보존 등 다른 경로로 검산합니다.
var VERIFY = {
  'ohm-i': (v, x) => near(x * v.R, v.V),
  'ohm-r': (v, x) => near(x * v.I, v.V),
  'ohm-change': (v, x) => near(x * (1 - v.p / 100), 1),
  'r-parallel': (v, x) => near(1 / x, 1 / v.a + 1 / v.b),
  'r-mix': (v, x) => near(v.V, x * v.c + x / (1 / v.a + 1 / v.b)),
  'r-ratio': (v, x) => near(x, v.n / (1 / v.n)),
  'p-resistor': (v, x) => near(x, v.V * (v.V / v.R)),
  'p-ratio': (v, x) => near(Math.sqrt(x / v.P) * 100, v.k),
  kwh: (v, x) => near(x * 3.6e6, v.P * v.h * v.d * 3600),
  joule: (v, x) => near(x / 0.24 / (v.m * 60), v.I * v.I * v.R),
  'c-series': (v, x) => near(1 / x, 1 / v.a + 1 / v.b),
  'c-charge': (v, x) => near(x * 1e-3 / v.V, v.C * 1e-6),
  'c-energy': (v, x) => near(2 * x / (v.V * v.V), v.C * 1e-6),
  'ac-rms': (v, x) => near(2 * x * x, v.m * v.m),
  'ac-freq': (v, x) => Math.abs(v.w / (2 * Math.PI) - x) < 0.1,
  'ac-z': (v, x) => near((v.V / x) ** 2, v.R ** 2 + v.X ** 2),
  'ac-pf': (v, x) => near(x, Math.cos(Math.atan2(v.X, v.R))),
  'ac-xl': (v, x) => near(x / (v.L / 1000) / (2 * Math.PI), v.f),
  'tp-power': (v, x) => near(x * 1000, 3 * (v.V / Math.sqrt(3)) * v.I * v.pf),
  'tp-y': (v, x) => near(x * x, 3 * v.p * v.p),
  'tp-d': (v, x) => near(x * x, 3 * v.p * v.p),
  'm-force': (v, x) => near(x, v.B * v.I * (v.l / 100) * Math.sin(v.th * Math.PI / 180)),
  'm-emf': (v, x) => near(x / v.s, v.B * v.l / 100),
  'im-sync': (v, x) => near(x / 60 * (v.P / 2), v.f),
  'im-speed': (v, x) => near((7200 / v.P - x) / (7200 / v.P) * 100, v.s),
  'im-slip': (v, x) => near(v.N, 7200 / v.P * (1 - x / 100)),
  'im-f2': (v, x) => near(x / v.f * 100, v.s),
  'tr-v': (v, x) => near(v.V1 / v.n1, x / v.n2),
  'tr-i': (v, x) => near(v.a * v.i1, x),
  'tr-reg': (v, x) => near(v.Vn * (1 + x / 100), v.V0),
  'dc-motor': (v, x) => near(x + v.I * v.R, v.V),
  'dc-gen': (v, x) => near(x - v.I * v.R, v.V),
  'dc-eff': (v, x) => near((v.out + v.loss) * x / 100, v.out),
  'dc-torque': (v, x) => near(x * (2 * Math.PI * v.N / 60), v.P * 1000),
  rec: (v, x) => {
    // 적분으로 구한 이론값과 교과서 계수(0.45, 0.9, 1.17, 1.35)를 비교
    var ideal = { 0.45: Math.SQRT2 / Math.PI, 0.9: 2 * Math.SQRT2 / Math.PI, 1.17: 3 * Math.sqrt(6) / (2 * Math.PI), 1.35: 3 * Math.SQRT2 / Math.PI }[v.k];
    return Math.abs(x / v.E - ideal) < 0.005;
  },
  'l-lux': (v, x) => near(x * v.d * v.d, v.I),
  'l-count': (v, x) => {
    var lux = n => n * v.F * v.U / (v.A * v.D);
    return lux(x) >= v.E - 1e-6 && lux(x - 1) < v.E; // x개면 충분하고 하나 빼면 부족
  },
  'd-max': (v, x) => near(x / v.S * 100, v.k),
  'd-load': (v, x) => near(v.m * x / 100, v.a),
  'd-div': (v, x) => near(x * v.m, v.p1 + v.p2),
  vd: (v, x) => {
    // 구리 저항률(도전율 97%)로 직접 계산한 값과 1% 이내
    var rho = 1 / 58 / 0.97, one = rho * v.L / v.A * v.I;
    return Math.abs(x / (one * { 35.6: 2, 30.8: Math.sqrt(3), 17.8: 1 }[v.k]) - 1) < 0.01;
  }
};

function near(a, b) { return Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b)); }

test('모든 계산문제: 정답을 다른 방법으로 검산', () => {
  B.IDS.forEach(id => {
    if (B.build(id, 1).kind !== 'calc') return;
    assert.ok(VERIFY[id], id + ' 검산식이 없습니다');
    for (var s = 0; s < ROUNDS; s++) {
      var q = B.build(id, s);
      assert.ok(VERIFY[id](q.vars, q.value), id + ' seed ' + s + ' ' + q.q + ' => ' + q.value);
    }
  });
});

test('모든 문제: 보기 4개가 서로 다르고 정답이 그 안에 있음', () => {
  B.IDS.forEach(id => {
    for (var s = 0; s < 400; s++) {
      var q = B.build(id, s);
      assert.strictEqual(q.choices.length, 4, id);
      assert.strictEqual(new Set(q.choices).size, 4, id + ' ' + q.choices);
      assert.ok(q.answer >= 0 && q.answer < 4, id);
      assert.ok(!/NaN|undefined|Infinity/.test(JSON.stringify([q.q, q.choices, q.steps])), id + JSON.stringify(q));
    }
  });
});

test('풀이의 마지막 줄에 정답 숫자가 들어 있음', () => {
  B.IDS.forEach(id => {
    for (var s = 0; s < 400; s++) {
      var q = B.build(id, s);
      if (q.kind !== 'calc') return;
      var number = q.choices[q.answer].match(/^[\d.,]+/)[0];
      assert.ok(q.steps[q.steps.length - 1].includes(number), id + ' ' + number + ' / ' + q.steps.join(' | '));
    }
  });
});

test('같은 seed는 같은 문제, 다른 날짜는 다른 문제', () => {
  B.IDS.forEach(id => assert.deepStrictEqual(B.build(id, 77), B.build(id, 77)));
  assert.deepStrictEqual(B.daily('2026-12-27'), B.daily('2026-12-27'));
  assert.notDeepStrictEqual(B.daily('2026-12-27').map(q => q.q), B.daily('2026-12-28').map(q => q.q));
});

test('오늘의 문제 5개, 모의고사는 정해진 문항 수이며 한 세트 안에 겹치지 않음', () => {
  for (var s = 0; s < 500; s++) {
    Object.keys(B.EXAMS).forEach(kind => {
      var e = B.exam(s, kind);
      assert.strictEqual(e.length, B.EXAMS[kind].count);
      assert.strictEqual(new Set(e.map(q => q.id)).size, e.length);
    });
    var d = B.daily('d' + s);
    assert.strictEqual(d.length, 5);
    assert.strictEqual(new Set(d.map(q => q.id)).size, 5);
  }
});

test('정답 번호가 한쪽으로 심하게 몰리지 않음', () => {
  var count = [0, 0, 0, 0], total = 0;
  for (var s = 0; s < 500; s++) B.exam(s, 'full').forEach(q => { count[q.answer]++; total++; });
  count.forEach((c, i) => assert.ok(c / total > 0.15 && c / total < 0.4, (i + 1) + '번 비율 ' + (c / total).toFixed(2)));
});

test('한국 날짜는 UTC 15시에 바뀜', () => {
  assert.strictEqual(B.kstDate(Date.UTC(2026, 11, 27, 14, 59)), '2026-12-27');
  assert.strictEqual(B.kstDate(Date.UTC(2026, 11, 27, 15, 0)), '2026-12-28');
});

test('60문항 모의고사는 과목마다 20문항이고 출제기준 20개 항목을 모두 다룸', () => {
  for (var s = 0; s < 500; s++) {
    var e = B.exam(s, 'full'), by = {};
    e.forEach(q => { by[q.subject] = (by[q.subject] || 0) + 1; });
    assert.deepStrictEqual(by, { theory: 20, machine: 20, facility: 20 });
    assert.strictEqual(new Set(e.filter(q => q.std).map(q => q.std)).size, B.STANDARDS.length);
  }
});

test('개념문제는 200개 이상이고, 형식이 맞고, 출제기준 항목마다 5개 이상 있음', () => {
  assert.ok(CONCEPTS.length >= 200);
  assert.strictEqual(new Set(CONCEPTS.map(c => c[0])).size, CONCEPTS.length, 'id가 겹칩니다');
  assert.strictEqual(new Set(CONCEPTS.map(c => c[3])).size, CONCEPTS.length, '같은 문제가 있습니다');
  CONCEPTS.forEach(c => {
    assert.ok(B.TOPICS.some(t => t.id === c[1]), c[0] + ' 단원이 없습니다');
    assert.ok(c[5].length > 5, c[0] + ' 해설이 없습니다');
    if (c[3].includes('KEC')) assert.ok(c[6], c[0] + ' 근거 조항이 없습니다');
  });
  B.STANDARDS.forEach((name, i) => assert.ok(CONCEPTS.filter(c => c[2] === i + 1).length >= 5, name));
});

test('모든 단원에 문제가 있음', () => {
  B.TOPICS.forEach(t => assert.ok(B.idsOf({ topic: t.id }).length > 0, t.id));
});
