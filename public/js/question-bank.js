/*
 * 문제 엔진 (브라우저와 Node 양쪽에서 같이 씁니다)
 *
 * - 계산문제: make()가 숫자를 새로 뽑고, 정답은 공식으로 계산합니다.
 *   같은 seed를 넣으면 항상 같은 문제가 나옵니다. (오답노트, 오늘의 문제에 사용)
 * - 개념문제: choices[0]이 정답이고, 화면에 낼 때 순서를 섞습니다.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.QuestionBank = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------- 도구 ----------

  // seed(정수)로 0~1 사이 난수를 만드는 함수 (mulberry32)
  function makeRng(seed) {
    var a = seed >>> 0;
    function next() {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    return {
      next: next,
      int: function (min, max) { return min + Math.floor(next() * (max - min + 1)); },
      pick: function (list) { return list[Math.floor(next() * list.length)]; },
      shuffle: function (list) {
        var out = list.slice();
        for (var i = out.length - 1; i > 0; i--) {
          var j = Math.floor(next() * (i + 1));
          var tmp = out[i]; out[i] = out[j]; out[j] = tmp;
        }
        return out;
      }
    };
  }

  // 글자를 seed 숫자로 바꿉니다. 예: '2026-12-27' -> 정수
  function hash(text) {
    var h = 2166136261;
    for (var i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return h >>> 0;
  }

  // 숫자를 보기 좋게: 1800 -> '1,800', 0.5 -> '0.5'
  function fmt(x, digits) {
    var d = digits === undefined ? 2 : digits;
    var rounded = Math.round((x + Number.EPSILON) * Math.pow(10, d)) / Math.pow(10, d);
    var parts = String(rounded).split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  }

  // 정답과 '흔한 실수'로 4지선다를 만듭니다.
  function buildChoices(rng, value, wrongs, unit, digits) {
    var gap = /^(%|배|개)$/.test(unit) ? '' : ' ';
    var label = function (x) { return fmt(x, digits) + (unit ? gap + unit : ''); };
    var used = [value];
    function add(x) {
      if (!isFinite(x) || x <= 0) return;
      var clash = used.some(function (u) {
        return label(u) === label(x) || Math.abs(u - x) / Math.max(u, x) < 0.03;
      });
      if (!clash) used.push(x);
    }
    rng.shuffle(wrongs).forEach(function (x) { if (used.length < 4) add(x); });
    rng.shuffle([2, 0.5, 1.5, 0.75, 1.25, 3]).forEach(function (k) { if (used.length < 4) add(value * k); });
    var sorted = used.slice().sort(function (a, b) { return a - b; });
    return { choices: sorted.map(label), answer: sorted.indexOf(value) };
  }

  // ---------- 단원 ----------

  var SUBJECTS = { theory: '전기이론', machine: '전기기기', facility: '전기설비' };

  var TOPICS = [
    { id: 'ohm', subject: 'theory', name: '옴의 법칙', formula: 'I = V ÷ R',
      intro: '전압은 미는 힘, 저항은 막는 정도, 전류는 실제로 흐르는 양입니다. 셋 중 둘을 알면 나머지 하나가 정해집니다.',
      tip: '구하려는 글자를 손으로 가리세요. V 아래에 I와 R이 나란히 있다고 그리면, 남은 모양이 곧 식입니다.' },
    { id: 'resistance', subject: 'theory', name: '합성저항', formula: '직렬 R₁ + R₂   병렬 (R₁ × R₂) ÷ (R₁ + R₂)',
      intro: '직렬은 길이 길어져 저항이 커지고, 병렬은 길이 여러 개라 저항이 작아집니다.',
      tip: '병렬 합성저항은 항상 가장 작은 저항보다도 작습니다. 이것만 알아도 보기 두 개는 지울 수 있습니다.' },
    { id: 'power', subject: 'theory', name: '전력과 열량', formula: 'P = VI = I²R = V² ÷ R',
      intro: '같은 전력을 세 가지 식으로 쓸 수 있습니다. 문제에서 주어진 두 값이 들어 있는 식을 고르면 됩니다.',
      tip: '전열기 전압이 절반이 되면 전력은 절반이 아니라 4분의 1입니다. 전압이 제곱으로 들어가기 때문입니다.' },
    { id: 'capacitor', subject: 'theory', name: '콘덴서', formula: 'Q = CV   W = ½CV²',
      intro: '콘덴서는 전기를 잠깐 담아 두는 그릇입니다. 병렬로 놓으면 그릇이 커지고, 직렬로 놓으면 작아집니다.',
      tip: '저항과 정반대로 계산합니다. 콘덴서는 병렬이 더하기, 직렬이 곱 나누기 합입니다.' },
    { id: 'ac', subject: 'theory', name: '교류와 임피던스', formula: 'Z = √(R² + X²)   Vm = √2 × V',
      intro: '교류는 크기가 계속 변합니다. 우리가 220V라고 부르는 값은 실효값이고, 최댓값은 그보다 √2배 큽니다.',
      tip: '저항 3, 리액턴스 4면 임피던스는 5입니다. 3-4-5, 6-8-10, 5-12-13 비율을 외워 두면 계산이 빨라집니다.' },
    { id: 'three-phase', subject: 'theory', name: '3상 교류', formula: 'P = √3 × V × I × cosθ',
      intro: '공장 동력은 대부분 3상입니다. Y결선은 전압이, Δ결선은 전류가 √3배 차이 납니다.',
      tip: 'Y결선은 선간전압이 상전압의 √3배, Δ결선은 선전류가 상전류의 √3배입니다. 나머지 하나는 서로 같습니다.' },
    { id: 'magnet', subject: 'theory', name: '전자력과 유도기전력', formula: 'F = BIℓ sinθ   e = Bℓv',
      intro: '자기장 안의 전선에 전류를 흘리면 힘이 생기고(전동기), 전선을 움직이면 전압이 생깁니다(발전기).',
      tip: '길이가 cm로 나오면 먼저 m로 바꾸세요. 이 단원에서 가장 흔한 실수입니다.' },
    { id: 'theory-concept', subject: 'theory', name: '전기이론 핵심 개념', formula: '법칙 · 위상 · 측정 · 반도체',
      intro: '계산 없이 이름과 뜻을 묻는 문제입니다. 외운 만큼 점수가 되는 구간입니다.',
      tip: '왼손은 전동기, 오른손은 발전기입니다. 법칙 이름은 쓰임새와 짝지어 외우세요.' },

    { id: 'induction-motor', subject: 'machine', name: '유도전동기 속도와 슬립', formula: 'Ns = 120f ÷ P   N = (1 − s)Ns',
      intro: '회전자는 회전 자기장을 뒤쫓아 갑니다. 항상 조금 늦는데, 그 늦은 비율이 슬립입니다.',
      tip: '60Hz에서 4극은 1,800rpm입니다. 6극 1,200, 8극 900까지 외우면 대부분의 문제가 바로 풀립니다.' },
    { id: 'transformer', subject: 'machine', name: '변압기 권수비', formula: 'a = N₁ ÷ N₂ = V₁ ÷ V₂ = I₂ ÷ I₁',
      intro: '감은 횟수의 비율대로 전압이 바뀝니다. 전압이 내려간 만큼 전류는 올라갑니다.',
      tip: '전류만 분자와 분모가 뒤집힙니다. 전압이 작은 쪽에 큰 전류가 흐른다고 기억하세요.' },
    { id: 'dc-machine', subject: 'machine', name: '직류기와 효율', formula: '전동기 E = V − IaRa   발전기 E = V + IaRa',
      intro: '전동기는 들어온 전압에서 내부 손실을 뺀 만큼, 발전기는 내보낼 전압에 손실을 더한 만큼 기전력이 필요합니다.',
      tip: '전동기는 빼고 발전기는 더합니다. 효율은 출력 ÷ (출력 + 손실)입니다.' },
    { id: 'rectifier', subject: 'machine', name: '정류 회로', formula: '단상 반파 0.45E   단상 전파 0.9E',
      intro: '교류를 직류로 바꾸면 평균값이 정해진 비율로 나옵니다. 회로 이름과 계수를 짝지으면 끝입니다.',
      tip: '0.45의 두 배가 0.9입니다. 3상은 반파 1.17, 전파 1.35로 단상보다 큽니다.' },
    { id: 'machine-concept', subject: 'machine', name: '전기기기 핵심 개념', formula: '손실 · 기동 · 보호 · 반도체 소자',
      intro: '왜 그렇게 만드는지를 묻는 문제입니다. 이유를 이해하면 외울 양이 줄어듭니다.',
      tip: '철심을 얇게 겹치는 이유는 와류손, 규소를 넣는 이유는 히스테리시스손입니다.' },

    { id: 'lighting', subject: 'facility', name: '조명 계산', formula: 'E = I ÷ r²   N = EAD ÷ (FU)',
      intro: '얼마나 밝게 할지 정하고, 그만큼의 빛을 내려면 등이 몇 개 필요한지 구합니다.',
      tip: '등의 개수는 소수점이 나오면 무조건 올립니다. 내리면 기준보다 어두워집니다.' },
    { id: 'demand', subject: 'facility', name: '수용률과 부하율', formula: '수용률 = 최대수용전력 ÷ 설비용량',
      intro: '모든 기기를 동시에 켜는 일은 드뭅니다. 실제로 쓰는 비율로 변압기 크기를 정합니다.',
      tip: '수용률과 부하율은 1보다 작고, 부등률만 1보다 크거나 같습니다.' },
    { id: 'voltage-drop', subject: 'facility', name: '전압강하', formula: '단상 2선식 e = 35.6LI ÷ (1000A)',
      intro: '전선이 길고 가늘수록 끝에서 전압이 떨어집니다. 굵은 전선을 쓰는 이유입니다.',
      tip: '단상 2선식 35.6, 3상 3선식 30.8, 단상 3선식과 3상 4선식 17.8입니다.' },
    { id: 'facility-concept', subject: 'facility', name: '전기설비 핵심 개념', formula: '전압 구분 · 전선 색 · 접지 · 차단기',
      intro: '한국전기설비규정(KEC)의 숫자를 묻는 문제가 많습니다. 규정은 개정될 수 있으니 시험 전에 최신 기준을 꼭 확인하세요.',
      tip: '전선 색은 갈·흑·회·청·녹황 순서로, L1부터 보호도체까지입니다.' },
    { id: 'sequence', subject: 'facility', name: '시퀀스 제어', formula: '자기유지 · 인터록 · 과부하 보호',
      intro: '버튼에서 손을 떼도 모터가 도는 이유를 묻습니다. 시뮬레이터에서 직접 눌러 보면 바로 이해됩니다.',
      tip: '자기유지는 자기 a접점을 기동 버튼과 병렬로, 인터록은 상대의 b접점을 직렬로 넣습니다.' }
  ];

  // ---------- 계산문제 ----------
  // make()가 돌려주는 값: q 문제, value 정답, unit 단위, digits 소수 자리,
  // wrong 흔한 실수로 나오는 값, steps 풀이, vars 사용한 숫자(테스트에서 검산용)

  // 병렬 저항(직렬 콘덴서) 값이 정수로 떨어지는 짝
  var PAIRS = [[3, 6], [4, 12], [6, 12], [10, 15], [20, 30], [12, 24], [5, 20], [30, 60], [10, 40], [15, 30], [6, 30], [8, 24]];
  var TRIPLES = [[3, 4, 5], [4, 3, 5], [6, 8, 10], [8, 6, 10], [5, 12, 13], [9, 12, 15], [12, 16, 20], [8, 15, 17]];

  var GENERATORS = [
    { id: 'ohm-i', topic: 'ohm', make: function (r) {
      var R = r.pick([2, 4, 5, 8, 10, 20, 25, 40, 50]), I = r.int(2, 12), V = I * R;
      return { q: '저항 ' + R + ' Ω에 ' + V + ' V의 전압을 가했을 때 흐르는 전류는 몇 A인가?',
        value: I, unit: 'A', digits: 2, vars: { V: V, R: R }, wrong: [R / V, I * 2, I / 2, I + 1, I + 3],
        steps: ['I = V ÷ R', '= ' + V + ' ÷ ' + R, '= ' + I + ' A'] };
    } },
    { id: 'ohm-r', topic: 'ohm', make: function (r) {
      var R = r.pick([5, 11, 20, 22, 44, 55, 110]), I = r.pick([2, 4, 5, 10, 20]), V = I * R;
      return { q: '어떤 부하에 ' + V + ' V를 가했더니 ' + I + ' A가 흘렀다. 이 부하의 저항은 몇 Ω인가?',
        value: R, unit: 'Ω', digits: 2, vars: { V: V, I: I }, wrong: [I / V, V * I, R * 2, R / 2, R + I],
        steps: ['R = V ÷ I', '= ' + V + ' ÷ ' + I, '= ' + R + ' Ω'] };
    } },
    { id: 'ohm-change', topic: 'ohm', make: function (r) {
      var p = r.pick([20, 50, 60, 75]), v = 100 / (100 - p);
      return { q: '전압은 그대로 두고 저항을 ' + p + '% 줄이면, 전류는 처음의 몇 배가 되는가?',
        value: v, unit: '배', digits: 2, vars: { p: p }, wrong: [1 + p / 100, 1 - p / 100, p / 100, v * v, v + 1],
        steps: ['남은 저항은 처음의 ' + (100 - p) + '% = ' + fmt(1 - p / 100) + '배', '전류는 저항에 반비례하므로 1 ÷ ' + fmt(1 - p / 100), '= ' + fmt(v) + '배'] };
    } },

    { id: 'r-parallel', topic: 'resistance', make: function (r) {
      var p = r.pick(PAIRS), a = p[0], b = p[1], v = a * b / (a + b);
      return { q: a + ' Ω과 ' + b + ' Ω 저항을 병렬로 접속했을 때 합성저항은 몇 Ω인가?',
        value: v, unit: 'Ω', digits: 2, vars: { a: a, b: b }, wrong: [a + b, (a + b) / 2, b - a, a * b, v + 1],
        steps: ['R = (R₁ × R₂) ÷ (R₁ + R₂)', '= (' + a + ' × ' + b + ') ÷ (' + a + ' + ' + b + ')', '= ' + a * b + ' ÷ ' + (a + b) + ' = ' + v + ' Ω'] };
    } },
    { id: 'r-mix', topic: 'resistance', make: function (r) {
      var p = r.pick(PAIRS), a = p[0], b = p[1], rp = a * b / (a + b), c = r.int(1, 10), I = r.int(2, 8), V = I * (rp + c);
      return { q: a + ' Ω과 ' + b + ' Ω을 병렬로 묶고 여기에 ' + c + ' Ω을 직렬로 연결했다. 전체에 ' + V + ' V를 가하면 전체 전류는 몇 A인가?',
        value: I, unit: 'A', digits: 2, vars: { a: a, b: b, c: c, V: V }, wrong: [V / (a + b + c), V / rp, V / c, I + 1, I * 2],
        steps: ['병렬 부분: (' + a + ' × ' + b + ') ÷ ' + (a + b) + ' = ' + rp + ' Ω', '전체 저항: ' + rp + ' + ' + c + ' = ' + (rp + c) + ' Ω', 'I = ' + V + ' ÷ ' + (rp + c) + ' = ' + I + ' A'] };
    } },
    { id: 'r-ratio', topic: 'resistance', make: function (r) {
      var n = r.int(2, 10);
      return { q: '크기가 같은 저항 ' + n + '개를 직렬로 접속했을 때의 합성저항은 병렬로 접속했을 때의 몇 배인가?',
        value: n * n, unit: '배', digits: 2, vars: { n: n }, wrong: [n, 2 * n, 1 / n, n * n / 2, n * (n + 1)],
        steps: ['직렬: ' + n + 'R', '병렬: R ÷ ' + n, n + 'R ÷ (R ÷ ' + n + ') = ' + n + '² = ' + n * n + '배'] };
    } },

    { id: 'p-resistor', topic: 'power', make: function (r) {
      var V = r.pick([100, 200]), R = r.pick([10, 20, 25, 40, 50]), P = V * V / R;
      return { q: '저항 ' + R + ' Ω인 전열기를 ' + V + ' V 전원에 연결했다. 소비전력은 몇 W인가?',
        value: P, unit: 'W', digits: 2, vars: { V: V, R: R }, wrong: [V / R, V * R, P / 2, P * 2, V * V],
        steps: ['P = V² ÷ R', '= ' + V + '² ÷ ' + R + ' = ' + fmt(V * V) + ' ÷ ' + R, '= ' + fmt(P) + ' W'] };
    } },
    { id: 'p-ratio', topic: 'power', make: function (r) {
      var P = r.pick([500, 1000, 2000, 3000]), k = r.pick([50, 80, 90]), v = P * k * k / 10000;
      return { q: '정격전압에서 ' + fmt(P) + ' W를 소비하는 전열기에 정격전압의 ' + k + '%만 가했다. 소비전력은 몇 W인가? (저항은 일정)',
        value: v, unit: 'W', digits: 2, vars: { P: P, k: k }, wrong: [P * k / 100, P * (100 - k) / 100, P, P * 10000 / (k * k), v / 2],
        steps: ['저항이 일정하면 전력은 전압의 제곱에 비례', fmt(P) + ' × ' + k / 100 + '²', '= ' + fmt(v) + ' W'] };
    } },
    { id: 'kwh', topic: 'power', make: function (r) {
      var P = r.pick([100, 200, 500, 800, 1500]), h = r.int(2, 8), d = r.pick([10, 20, 30]), v = P * h * d / 1000;
      return { q: fmt(P) + ' W 전기기기를 하루 ' + h + '시간씩 ' + d + '일 동안 사용했다. 전력량은 몇 kWh인가?',
        value: v, unit: 'kWh', digits: 2, vars: { P: P, h: h, d: d }, wrong: [v * 10, v / 10, P * d / 1000, P * h / 1000, v * 2],
        steps: ['W = P × t', '= ' + P / 1000 + ' kW × (' + h + ' × ' + d + ') h', '= ' + fmt(v) + ' kWh'] };
    } },
    { id: 'joule', topic: 'power', make: function (r) {
      var I = r.pick([2, 3, 5, 10]), R = r.pick([5, 10, 20]), m = r.pick([1, 2, 5, 10]), v = 0.24 * I * I * R * m * 60;
      return { q: R + ' Ω 저항에 ' + I + ' A의 전류가 ' + m + '분 동안 흘렀다. 발생한 열량은 약 몇 cal인가?',
        value: v, unit: 'cal', digits: 0, vars: { I: I, R: R, m: m }, wrong: [I * I * R * m * 60, 0.24 * I * R * m * 60, 0.24 * I * I * R * m, v / 2, v * 1.5],
        steps: ['H = 0.24 × I² × R × t (t는 초)', '= 0.24 × ' + I + '² × ' + R + ' × ' + m * 60, '= ' + fmt(v, 0) + ' cal'] };
    } },

    { id: 'c-series', topic: 'capacitor', make: function (r) {
      var p = r.pick(PAIRS), a = p[0], b = p[1], v = a * b / (a + b);
      return { q: a + ' μF과 ' + b + ' μF 콘덴서를 직렬로 접속했을 때 합성 정전용량은 몇 μF인가?',
        value: v, unit: 'μF', digits: 2, vars: { a: a, b: b }, wrong: [a + b, (a + b) / 2, b - a, a * b, v + 1],
        steps: ['콘덴서 직렬은 저항의 병렬처럼 계산', 'C = (' + a + ' × ' + b + ') ÷ (' + a + ' + ' + b + ')', '= ' + v + ' μF'] };
    } },
    { id: 'c-charge', topic: 'capacitor', make: function (r) {
      var C = r.pick([5, 10, 20, 50, 100]), V = r.pick([100, 200, 400]), v = C * V / 1000;
      return { q: C + ' μF 콘덴서에 ' + V + ' V를 가했을 때 저장되는 전하량은 몇 mC인가?',
        value: v, unit: 'mC', digits: 3, vars: { C: C, V: V }, wrong: [v / 2, v * 10, v / 10, V / C, v * 2],
        steps: ['Q = C × V', '= ' + C + ' × 10⁻⁶ × ' + V + ' [C]', '= ' + fmt(v, 3) + ' mC'] };
    } },
    { id: 'c-energy', topic: 'capacitor', make: function (r) {
      var C = r.pick([10, 20, 50, 100]), V = r.pick([100, 200, 400]), v = 0.5 * C * 1e-6 * V * V;
      return { q: C + ' μF 콘덴서를 ' + V + ' V로 충전했다. 저장된 에너지는 몇 J인가?',
        value: v, unit: 'J', digits: 3, vars: { C: C, V: V }, wrong: [v * 2, v * 10, v / 10, v * 4, v / 2],
        steps: ['W = ½CV²', '= 0.5 × ' + C + ' × 10⁻⁶ × ' + V + '²', '= ' + fmt(v, 3) + ' J'] };
    } },

    { id: 'ac-rms', topic: 'ac', make: function (r) {
      var V = r.pick([100, 110, 200, 220]), w = r.pick([314, 377]), m = V * Math.SQRT2;
      return { q: '교류 전압이 v = ' + fmt(m, 1) + ' sin ' + w + 't [V]일 때, 이 전압의 실효값은 약 몇 V인가?',
        value: V, unit: 'V', digits: 1, vars: { m: m }, wrong: [m, m * Math.SQRT2, 2 * m / Math.PI, m / 2, m / Math.sqrt(3)],
        steps: ['sin 앞의 숫자가 최댓값 Vm = ' + fmt(m, 1) + ' V', '실효값 V = Vm ÷ √2 = ' + fmt(m, 1) + ' ÷ 1.414', '≈ ' + V + ' V'] };
    } },
    { id: 'ac-freq', topic: 'ac', make: function (r) {
      var f = r.pick([50, 60, 100]), w = Math.round(2 * Math.PI * f), V = r.pick([100, 141.4, 311]);
      return { q: '교류 전압이 v = ' + V + ' sin ' + w + 't [V]일 때, 주파수는 약 몇 Hz인가?',
        value: f, unit: 'Hz', digits: 0, vars: { w: w }, wrong: [w, f * 2, w / 3.14159, f / 2, f + 20],
        steps: ['t 앞의 숫자가 각속도 ω = ' + w + ' rad/s', 'f = ω ÷ 2π = ' + w + ' ÷ 6.28', '≈ ' + f + ' Hz'] };
    } },
    { id: 'ac-z', topic: 'ac', make: function (r) {
      var t = r.pick(TRIPLES), I = r.pick([5, 10, 20]), V = t[2] * I;
      return { q: '저항 ' + t[0] + ' Ω, 유도 리액턴스 ' + t[1] + ' Ω이 직렬인 회로에 교류 ' + V + ' V를 가했다. 전류는 몇 A인가?',
        value: I, unit: 'A', digits: 2, vars: { R: t[0], X: t[1], V: V }, wrong: [V / (t[0] + t[1]), V / t[0], V / t[1], I * 2, I / 2],
        steps: ['Z = √(R² + X²) = √(' + t[0] + '² + ' + t[1] + '²) = ' + t[2] + ' Ω', 'I = V ÷ Z = ' + V + ' ÷ ' + t[2], '= ' + I + ' A'] };
    } },
    { id: 'ac-pf', topic: 'ac', make: function (r) {
      var t = r.pick(TRIPLES), v = t[0] / t[2];
      return { q: '저항 ' + t[0] + ' Ω, 리액턴스 ' + t[1] + ' Ω이 직렬인 교류 회로의 역률은 약 얼마인가?',
        value: v, unit: '', digits: 2, vars: { R: t[0], X: t[1] }, wrong: [t[1] / t[2], t[0] / (t[0] + t[1]), t[0] / t[1] < 1 ? t[0] / t[1] : t[1] / t[0], 1, 0.5],
        steps: ['Z = √(' + t[0] + '² + ' + t[1] + '²) = ' + t[2] + ' Ω', '역률 cosθ = R ÷ Z = ' + t[0] + ' ÷ ' + t[2], '≈ ' + fmt(v)] };
    } },
    { id: 'ac-xl', topic: 'ac', make: function (r) {
      var L = r.pick([10, 20, 50, 100, 200]), f = r.pick([50, 60]), v = 2 * Math.PI * f * L / 1000;
      return { q: '인덕턴스 ' + L + ' mH 코일에 ' + f + ' Hz 교류를 가했을 때 유도 리액턴스는 약 몇 Ω인가?',
        value: v, unit: 'Ω', digits: 1, vars: { L: L, f: f }, wrong: [v / 2, v / Math.PI, v * 2, v * 10, f * L / 1000],
        steps: ['XL = 2πfL', '= 2 × 3.14 × ' + f + ' × ' + L / 1000, '≈ ' + fmt(v, 1) + ' Ω'] };
    } },

    { id: 'tp-power', topic: 'three-phase', make: function (r) {
      var V = r.pick([200, 220, 380]), I = r.pick([10, 20, 25, 30, 50]), pf = r.pick([0.8, 0.85, 0.9]), v = Math.sqrt(3) * V * I * pf / 1000;
      return { q: '선간전압 ' + V + ' V, 선전류 ' + I + ' A, 역률 ' + pf + '인 3상 부하의 소비전력은 약 몇 kW인가?',
        value: v, unit: 'kW', digits: 1, vars: { V: V, I: I, pf: pf }, wrong: [V * I * pf / 1000, 3 * V * I * pf / 1000, Math.sqrt(3) * V * I / 1000, v / 2, v * 1.4],
        steps: ['P = √3 × V × I × cosθ', '= 1.732 × ' + V + ' × ' + I + ' × ' + pf, '≈ ' + fmt(v * 1000, 0) + ' W ≈ ' + fmt(v, 1) + ' kW'] };
    } },
    { id: 'tp-y', topic: 'three-phase', make: function (r) {
      var p = r.pick([100, 110, 127, 200, 220]), v = p * Math.sqrt(3);
      return { q: 'Y결선에서 상전압이 ' + p + ' V일 때 선간전압은 약 몇 V인가?',
        value: v, unit: 'V', digits: 0, vars: { p: p }, wrong: [p, p * 3, p / Math.sqrt(3), p * Math.SQRT2, p * 2],
        steps: ['Y결선: 선간전압 = √3 × 상전압', '= 1.732 × ' + p, '≈ ' + fmt(v, 0) + ' V'] };
    } },
    { id: 'tp-d', topic: 'three-phase', make: function (r) {
      var p = r.pick([5, 10, 20, 30, 50]), v = p * Math.sqrt(3);
      return { q: 'Δ결선에서 상전류가 ' + p + ' A일 때 선전류는 약 몇 A인가?',
        value: v, unit: 'A', digits: 1, vars: { p: p }, wrong: [p, p * 3, p / Math.sqrt(3), p * Math.SQRT2, p * 2],
        steps: ['Δ결선: 선전류 = √3 × 상전류', '= 1.732 × ' + p, '≈ ' + fmt(v, 1) + ' A'] };
    } },

    { id: 'm-force', topic: 'magnet', make: function (r) {
      var B = r.pick([0.5, 1, 1.5, 2]), I = r.pick([5, 10, 20]), l = r.pick([10, 20, 50]), th = r.pick([30, 90]), s = th === 30 ? 0.5 : 1, v = B * I * l / 100 * s;
      return { q: '자속밀도 ' + B + ' Wb/m²인 자기장 안에 길이 ' + l + ' cm인 도체를 자기장과 ' + th + '° 방향으로 놓고 ' + I + ' A를 흘렸다. 도체가 받는 힘은 몇 N인가?',
        value: v, unit: 'N', digits: 3, vars: { B: B, I: I, l: l, th: th }, wrong: [v * 100, v * 2, v / 2, v * 10, v * 1.5],
        steps: ['F = B × I × ℓ × sinθ (ℓ은 m)', '= ' + B + ' × ' + I + ' × ' + l / 100 + ' × ' + s, '= ' + fmt(v, 3) + ' N'] };
    } },
    { id: 'm-emf', topic: 'magnet', make: function (r) {
      var B = r.pick([0.5, 1, 2]), l = r.pick([20, 40, 50]), s = r.pick([5, 10, 20, 30]), v = B * l / 100 * s;
      return { q: '자속밀도 ' + B + ' Wb/m²인 자기장과 직각으로 길이 ' + l + ' cm인 도체가 ' + s + ' m/s로 움직인다. 유도기전력은 몇 V인가?',
        value: v, unit: 'V', digits: 2, vars: { B: B, l: l, s: s }, wrong: [v * 100, v * 2, v / 2, v * 10, B * s],
        steps: ['e = B × ℓ × v (ℓ은 m)', '= ' + B + ' × ' + l / 100 + ' × ' + s, '= ' + fmt(v) + ' V'] };
    } },

    { id: 'im-sync', topic: 'induction-motor', make: function (r) {
      var f = r.pick([50, 60]), P = r.pick([2, 4, 6, 8, 10, 12]), v = 120 * f / P;
      return { q: f + ' Hz, ' + P + '극 3상 유도전동기의 동기속도는 몇 rpm인가?',
        value: v, unit: 'rpm', digits: 0, vars: { f: f, P: P }, wrong: [60 * f / P, 120 * f / (P + 2), P > 2 ? 120 * f / (P - 2) : v * 2, 120 * (f === 60 ? 50 : 60) / P, v * 1.5],
        steps: ['Ns = 120f ÷ P', '= 120 × ' + f + ' ÷ ' + P, '= ' + fmt(v, 0) + ' rpm'] };
    } },
    { id: 'im-speed', topic: 'induction-motor', make: function (r) {
      var P = r.pick([2, 4, 6, 8]), s = r.pick([2, 3, 4, 5]), Ns = 7200 / P, v = Ns * (100 - s) / 100;
      return { q: '60 Hz, ' + P + '극 유도전동기가 슬립 ' + s + '%로 운전 중이다. 회전속도는 몇 rpm인가?',
        value: v, unit: 'rpm', digits: 0, vars: { P: P, s: s }, wrong: [Ns, Ns * (100 + s) / 100 + 40, Ns * s / 100, v / 2, Ns * 0.9],
        steps: ['동기속도 Ns = 120 × 60 ÷ ' + P + ' = ' + fmt(Ns, 0) + ' rpm', 'N = (1 − s) × Ns = ' + (100 - s) / 100 + ' × ' + fmt(Ns, 0), '= ' + fmt(v, 0) + ' rpm'] };
    } },
    { id: 'im-slip', topic: 'induction-motor', make: function (r) {
      var P = r.pick([2, 4, 6, 8]), s = r.pick([2, 3, 4, 5, 6]), Ns = 7200 / P, N = Ns * (100 - s) / 100;
      return { q: '60 Hz, ' + P + '극 유도전동기가 ' + fmt(N, 0) + ' rpm으로 회전하고 있다. 슬립은 몇 %인가?',
        value: s, unit: '%', digits: 1, vars: { P: P, N: N }, wrong: [s + 1, s - 1, 100 - s, s * 2, s / 2],
        steps: ['동기속도 Ns = 120 × 60 ÷ ' + P + ' = ' + fmt(Ns, 0) + ' rpm', 's = (Ns − N) ÷ Ns = ' + fmt(Ns - N, 0) + ' ÷ ' + fmt(Ns, 0), '= ' + s + '%'] };
    } },
    { id: 'im-f2', topic: 'induction-motor', make: function (r) {
      var f = r.pick([50, 60]), s = r.pick([2, 3, 4, 5, 10]), v = f * s / 100;
      return { q: f + ' Hz 유도전동기가 슬립 ' + s + '%로 운전 중일 때, 회전자에 유도되는 주파수는 몇 Hz인가?',
        value: v, unit: 'Hz', digits: 2, vars: { f: f, s: s }, wrong: [f, f - v, v * 2, v / 2, v + 1],
        steps: ['f₂ = s × f', '= ' + s / 100 + ' × ' + f, '= ' + fmt(v) + ' Hz'] };
    } },

    { id: 'tr-v', topic: 'transformer', make: function (r) {
      var a = r.pick([5, 10, 15, 20, 30]), n2 = r.pick([50, 100, 200]), V2 = r.pick([110, 200, 220]), n1 = a * n2, V1 = a * V2;
      return { q: '1차 권수 ' + fmt(n1) + '회, 2차 권수 ' + n2 + '회인 변압기의 1차에 ' + fmt(V1) + ' V를 가했다. 2차 전압은 몇 V인가?',
        value: V2, unit: 'V', digits: 1, vars: { n1: n1, n2: n2, V1: V1 }, wrong: [V1 * a, V2 * 2, V2 / 2, V1, V2 / Math.sqrt(3)],
        steps: ['권수비 a = ' + fmt(n1) + ' ÷ ' + n2 + ' = ' + a, 'V₂ = V₁ ÷ a = ' + fmt(V1) + ' ÷ ' + a, '= ' + V2 + ' V'] };
    } },
    { id: 'tr-i', topic: 'transformer', make: function (r) {
      var a = r.pick([5, 10, 15, 20, 30]), i1 = r.pick([1, 2, 4, 5, 10]), v = a * i1;
      return { q: '권수비 ' + a + '인 변압기의 1차 전류가 ' + i1 + ' A일 때, 2차 전류는 몇 A인가? (손실은 무시)',
        value: v, unit: 'A', digits: 2, vars: { a: a, i1: i1 }, wrong: [i1 / a, a + i1, v * 2, v / 2, i1],
        steps: ['전류는 권수비와 반대로 변함: I₂ = a × I₁', '= ' + a + ' × ' + i1, '= ' + v + ' A'] };
    } },
    { id: 'tr-reg', topic: 'transformer', make: function (r) {
      var Vn = r.pick([100, 200, 220]), e = r.pick([2, 3, 4, 5, 10]), V0 = Vn * (100 + e) / 100;
      return { q: '변압기의 2차 정격전압이 ' + Vn + ' V, 무부하 2차 전압이 ' + fmt(V0, 1) + ' V이다. 전압변동률은 몇 %인가?',
        value: e, unit: '%', digits: 1, vars: { Vn: Vn, V0: V0 }, wrong: [V0 - Vn, e + 1, e * 2, e / 2, e + 3],
        steps: ['ε = (V₀ − Vn) ÷ Vn × 100', '= (' + fmt(V0, 1) + ' − ' + Vn + ') ÷ ' + Vn + ' × 100', '= ' + e + '%'] };
    } },

    { id: 'dc-motor', topic: 'dc-machine', make: function (r) {
      var V = r.pick([100, 200, 220]), I = r.pick([10, 20, 40, 50]), R = r.pick([0.1, 0.2, 0.4, 0.5]), v = V - I * R;
      return { q: '단자전압 ' + V + ' V, 전기자 전류 ' + I + ' A, 전기자 저항 ' + R + ' Ω인 직류 전동기의 역기전력은 몇 V인가?',
        value: v, unit: 'V', digits: 1, vars: { V: V, I: I, R: R }, wrong: [V + I * R, V, V - 2 * I * R, I * R, V - I],
        steps: ['E = V − Ia × Ra', '= ' + V + ' − ' + I + ' × ' + R, '= ' + fmt(v, 1) + ' V'] };
    } },
    { id: 'dc-gen', topic: 'dc-machine', make: function (r) {
      var V = r.pick([100, 200, 220]), I = r.pick([20, 40, 50]), R = r.pick([0.1, 0.2, 0.4, 0.5]), v = V + I * R;
      return { q: '단자전압 ' + V + ' V, 전기자 전류 ' + I + ' A, 전기자 저항 ' + R + ' Ω인 직류 발전기의 유도기전력은 몇 V인가?',
        value: v, unit: 'V', digits: 1, vars: { V: V, I: I, R: R }, wrong: [V - I * R, V, V + 2 * I * R, I * R, V + I],
        steps: ['E = V + Ia × Ra', '= ' + V + ' + ' + I + ' × ' + R, '= ' + fmt(v, 1) + ' V'] };
    } },
    { id: 'dc-eff', topic: 'dc-machine', make: function (r) {
      var p = r.pick([[80, 4], [90, 9], [95, 19]]), loss = r.pick([100, 200, 250, 500]), out = p[1] * loss;
      return { q: '출력 ' + fmt(out) + ' W, 전체 손실 ' + loss + ' W인 전동기의 효율은 몇 %인가?',
        value: p[0], unit: '%', digits: 1, vars: { out: out, loss: loss }, wrong: [(out - loss) / out * 100, 100 - p[0], p[0] - 5, p[0] - 10, p[0] - 15],
        steps: ['η = 출력 ÷ (출력 + 손실) × 100', '= ' + fmt(out) + ' ÷ (' + fmt(out) + ' + ' + loss + ') × 100', '= ' + p[0] + '%'] };
    } },
    { id: 'dc-torque', topic: 'dc-machine', make: function (r) {
      var P = r.pick([1, 2.2, 3.7, 5.5, 7.5]), N = r.pick([900, 1000, 1200, 1500, 1800]), v = P * 1000 * 60 / (2 * Math.PI * N);
      return { q: '출력 ' + P + ' kW, 회전수 ' + fmt(N) + ' rpm인 전동기의 토크는 약 몇 N·m인가?',
        value: v, unit: 'N·m', digits: 1, vars: { P: P, N: N }, wrong: [v / 9.8, v * 2, v / 2, v * Math.PI, P * 1000 / N],
        steps: ['τ = 9.55 × P ÷ N (P는 W)', '= 9.55 × ' + fmt(P * 1000) + ' ÷ ' + fmt(N), '≈ ' + fmt(v, 1) + ' N·m'] };
    } },

    { id: 'rec', topic: 'rectifier', make: function (r) {
      var t = r.pick([['단상 반파', 0.45], ['단상 전파', 0.9], ['3상 반파', 1.17], ['3상 전파', 1.35]]), E = r.pick([100, 200, 220]), v = t[1] * E;
      return { q: t[0] + ' 정류회로에 ' + (t[0].charAt(0) === '3' ? (t[1] === 1.35 ? '선간전압 ' : '상전압 ') : '') + '교류 ' + E + ' V(실효값)를 가했다. 직류 전압의 평균값은 약 몇 V인가? (저항 부하, 소자 전압강하 무시)',
        value: v, unit: 'V', digits: 0, vars: { k: t[1], E: E }, wrong: [0.45 * E, 0.9 * E, 1.17 * E, 1.35 * E, E * Math.SQRT2],
        steps: [t[0] + ' 정류: Ed = ' + t[1] + ' × E', '= ' + t[1] + ' × ' + E, '≈ ' + fmt(v, 0) + ' V'] };
    } },

    { id: 'l-lux', topic: 'lighting', make: function (r) {
      var d = r.pick([2, 3, 4, 5]), E = r.pick([20, 50, 100, 200]), I = E * d * d;
      return { q: '광도 ' + fmt(I) + ' cd인 광원에서 바로 아래로 ' + d + ' m 떨어진 면의 조도는 몇 lx인가?',
        value: E, unit: 'lx', digits: 1, vars: { I: I, d: d }, wrong: [I / d, I * d, E * 2, E / 2, I],
        steps: ['E = I ÷ r²', '= ' + fmt(I) + ' ÷ ' + d + '²', '= ' + E + ' lx'] };
    } },
    { id: 'l-count', topic: 'lighting', make: function (r) {
      var A = r.pick([60, 80, 100, 120, 200]), E = r.pick([200, 300, 400, 500]), F = r.pick([3000, 4000, 5000]), U = r.pick([0.5, 0.6]), D = r.pick([1.2, 1.3, 1.4]);
      var raw = E * A * D / (F * U), v = Math.ceil(raw - 1e-9);
      return { q: '넓이 ' + A + ' m²인 사무실의 평균조도를 ' + E + ' lx로 하려고 한다. 광속 ' + fmt(F) + ' lm인 등기구가 몇 개 필요한가? (조명률 ' + U + ', 감광보상률 ' + D + ')',
        value: v, unit: '개', digits: 0, vars: { A: A, E: E, F: F, U: U, D: D }, wrong: [Math.ceil(E * A / (F * U)), Math.ceil(E * A * D / F), Math.ceil(raw / D / D), v * 2, v + 4],
        steps: ['N = E × A × D ÷ (F × U)', '= ' + E + ' × ' + A + ' × ' + D + ' ÷ (' + fmt(F) + ' × ' + U + ') = ' + fmt(raw), Number.isInteger(+raw.toFixed(6)) ? '= ' + v + '개' : '부족하면 안 되므로 올림 → ' + v + '개'] };
    } },

    { id: 'd-max', topic: 'demand', make: function (r) {
      var S = r.pick([100, 150, 200, 300, 500]), k = r.pick([50, 60, 70, 80]), v = S * k / 100;
      return { q: '설비용량 ' + S + ' kW, 수용률 ' + k + '%인 건물의 최대수용전력은 몇 kW인가?',
        value: v, unit: 'kW', digits: 1, vars: { S: S, k: k }, wrong: [S * 100 / k, S - v, S, v * 1.5, v / 2],
        steps: ['최대수용전력 = 설비용량 × 수용률', '= ' + S + ' × ' + k / 100, '= ' + fmt(v, 1) + ' kW'] };
    } },
    { id: 'd-load', topic: 'demand', make: function (r) {
      var k = r.pick([40, 50, 60, 75, 80]), m = r.pick([100, 200, 400, 500]), a = m * k / 100;
      return { q: '하루 평균전력이 ' + a + ' kW, 최대수용전력이 ' + m + ' kW인 공장의 부하율은 몇 %인가?',
        value: k, unit: '%', digits: 1, vars: { a: a, m: m }, wrong: [100 - k, m / a * 100, k / 2, k + 10, k - 10],
        steps: ['부하율 = 평균전력 ÷ 최대수용전력 × 100', '= ' + a + ' ÷ ' + m + ' × 100', '= ' + k + '%'] };
    } },
    { id: 'd-div', topic: 'demand', make: function (r) {
      var k = r.pick([1.1, 1.2, 1.25, 1.5]), m = r.pick([200, 400, 600]), a = Math.round(m * k), x = r.pick([0.4, 0.45, 0.6]), p1 = Math.round(a * x), p2 = a - p1;
      return { q: '두 수용가의 각각의 최대수용전력이 ' + p1 + ' kW, ' + p2 + ' kW이고, 두 곳을 합친 합성 최대수용전력은 ' + m + ' kW이다. 부등률은 얼마인가?',
        value: k, unit: '', digits: 2, vars: { p1: p1, p2: p2, m: m }, wrong: [1 / k, k + 0.3, k * 2, 1, k + 0.15],
        steps: ['부등률 = 각 최대수용전력의 합 ÷ 합성 최대수용전력', '= (' + p1 + ' + ' + p2 + ') ÷ ' + m, '= ' + k] };
    } },

    { id: 'vd', topic: 'voltage-drop', make: function (r) {
      var t = r.pick([['단상 2선식', 35.6], ['3상 3선식', 30.8], ['3상 4선식', 17.8]]), L = r.pick([20, 30, 40, 50, 80]), I = r.pick([10, 20, 30, 40]), A = r.pick([4, 6, 10, 16]), v = t[1] * L * I / (1000 * A);
      return { q: t[0] + ' 배선에서 전선 길이 ' + L + ' m, 부하전류 ' + I + ' A, 전선 단면적 ' + A + ' mm²일 때 전압강하는 약 몇 V인가?' + (t[1] === 17.8 ? ' (전압선과 중성선 사이)' : ''),
        value: v, unit: 'V', digits: 2, vars: { k: t[1], L: L, I: I, A: A }, wrong: [35.6 * L * I / (1000 * A), 30.8 * L * I / (1000 * A), 17.8 * L * I / (1000 * A), v * 1.5, v / 3],
        steps: [t[0] + ': e = ' + t[1] + ' × L × I ÷ (1000 × A)', '= ' + t[1] + ' × ' + L + ' × ' + I + ' ÷ (1000 × ' + A + ')', '≈ ' + fmt(v) + ' V'] };
    } }
  ];

  // ---------- 개념문제: [id, 단원, 문제, [정답, 오답, 오답, 오답], 해설] ----------

  var CONCEPTS = [
    ['k-kcl', 'theory-concept', '회로의 한 접속점으로 들어오는 전류의 합과 나가는 전류의 합이 같다는 법칙은?',
      ['키르히호프 제1법칙', '키르히호프 제2법칙', '옴의 법칙', '줄의 법칙'], '제1법칙은 전류, 제2법칙은 전압에 대한 법칙입니다. 들어온 전류는 어딘가로 모두 나가야 합니다.'],
    ['k-left', 'theory-concept', '전동기에서 도체가 받는 힘의 방향을 알아낼 때 쓰는 법칙은?',
      ['플레밍의 왼손 법칙', '플레밍의 오른손 법칙', '렌츠의 법칙', '앙페르의 오른나사 법칙'], '왼손은 전동기, 오른손은 발전기입니다. 엄지가 힘, 검지가 자기장, 중지가 전류입니다.'],
    ['k-right', 'theory-concept', '발전기에서 유도기전력의 방향을 알아낼 때 쓰는 법칙은?',
      ['플레밍의 오른손 법칙', '플레밍의 왼손 법칙', '줄의 법칙', '쿨롱의 법칙'], '도체를 움직여 전기를 만드는 발전기는 오른손입니다.'],
    ['k-lenz', 'theory-concept', '유도기전력은 자속의 변화를 방해하는 방향으로 생긴다는 법칙은?',
      ['렌츠의 법칙', '패러데이의 전자유도 법칙', '비오-사바르의 법칙', '쿨롱의 법칙'], '패러데이 법칙은 유도기전력의 크기, 렌츠의 법칙은 방향을 알려 줍니다.'],
    ['k-cphase', 'theory-concept', '콘덴서만 있는 교류 회로에서 전류와 전압의 위상 관계는?',
      ['전류가 전압보다 90° 앞선다', '전류가 전압보다 90° 뒤진다', '전류와 전압이 동상이다', '전류가 전압보다 180° 앞선다'], '콘덴서는 전류가 먼저 들어와 채워져야 전압이 생기므로 전류가 앞섭니다.'],
    ['k-lphase', 'theory-concept', '코일(인덕턴스)만 있는 교류 회로에서 전류와 전압의 위상 관계는?',
      ['전류가 전압보다 90° 뒤진다', '전류가 전압보다 90° 앞선다', '전류와 전압이 동상이다', '전류가 전압보다 45° 앞선다'], '코일은 전류의 변화를 방해하므로 전류가 늦게 따라옵니다.'],
    ['k-shunt', 'theory-concept', '전류계의 측정 범위를 넓히려면 어떻게 해야 하는가?',
      ['분류기를 전류계와 병렬로 접속한다', '분류기를 전류계와 직렬로 접속한다', '배율기를 전류계와 병렬로 접속한다', '배율기를 전류계와 직렬로 접속한다'], '전류를 옆길로 나누어 흘리는 것이 분류기입니다. 길을 나누려면 병렬이어야 합니다.'],
    ['k-multi', 'theory-concept', '전압계의 측정 범위를 넓히려면 어떻게 해야 하는가?',
      ['배율기를 전압계와 직렬로 접속한다', '배율기를 전압계와 병렬로 접속한다', '분류기를 전압계와 직렬로 접속한다', '분류기를 전압계와 병렬로 접속한다'], '전압을 나누어 갖게 하려면 저항을 직렬로 넣어야 합니다. 이 저항이 배율기입니다.'],
    ['k-seebeck', 'theory-concept', '서로 다른 두 금속을 붙이고 접합점에 온도 차를 주면 기전력이 생기는 현상은?',
      ['제벡 효과', '펠티에 효과', '톰슨 효과', '홀 효과'], '열전온도계의 원리입니다. 반대로 전류를 흘려 한쪽이 차가워지는 것은 펠티에 효과입니다.'],
    ['k-ntype', 'theory-concept', '실리콘 같은 4가 원소에 5가 불순물을 넣어 만든 반도체는?',
      ['N형 반도체', 'P형 반도체', '진성 반도체', 'PN 접합 다이오드'], '5가를 넣으면 전자가 하나 남아 전자(Negative)가 전기를 나릅니다. 3가를 넣으면 P형입니다.'],
    ['k-maxp', 'theory-concept', '내부저항이 r인 전원에서 부하 R에 최대 전력을 전달하려면?',
      ['R = r', 'R = 2r', 'R = r ÷ 2', 'R = 0'], '부하저항과 내부저항이 같을 때 전달 전력이 가장 큽니다.'],
    ['k-megger', 'theory-concept', '전로의 절연저항을 측정하는 계기는?',
      ['메거', '휘트스톤 브리지', '콜라우시 브리지', '후크온 미터'], '메거는 높은 직류 전압을 걸어 아주 큰 저항인 절연저항을 잽니다.'],
    ['k-reson', 'theory-concept', 'RLC 직렬회로가 공진했을 때의 설명으로 옳은 것은?',
      ['임피던스가 최소가 되고 전류가 최대가 된다', '임피던스가 최대가 되고 전류가 최소가 된다', '역률이 0이 된다', '전류가 전압보다 90° 앞선다'], '유도성과 용량성 리액턴스가 서로 상쇄되어 저항만 남습니다. 역률은 1입니다.'],

    ['k-lami', 'machine-concept', '변압기 철심을 얇은 강판으로 겹쳐(성층) 만드는 주된 이유는?',
      ['와류손을 줄이기 위해', '동손을 줄이기 위해', '히스테리시스손을 줄이기 위해', '기계손을 줄이기 위해'], '철심을 얇게 나누면 소용돌이 전류가 흐를 길이 좁아져 와류손이 줄어듭니다.'],
    ['k-si', 'machine-concept', '변압기 철심의 강판에 규소를 넣는 주된 이유는?',
      ['히스테리시스손을 줄이기 위해', '동손을 줄이기 위해', '기계손을 줄이기 위해', '권선의 절연을 높이기 위해'], '규소는 히스테리시스손을, 얇게 겹치는 구조는 와류손을 줄입니다.'],
    ['k-treff', 'machine-concept', '변압기의 효율이 최대가 되는 조건은?',
      ['철손과 동손이 같을 때', '철손이 동손의 2배일 때', '동손이 철손의 2배일 때', '무부하일 때'], '부하와 상관없는 철손과, 부하의 제곱에 비례하는 동손이 같아지는 점에서 효율이 가장 높습니다.'],
    ['k-series', 'machine-concept', '부하 없이 운전하면 속도가 위험할 만큼 올라가므로 무부하 운전을 피해야 하는 직류 전동기는?',
      ['직권 전동기', '분권 전동기', '타여자 전동기', '가동 복권 전동기'], '직권은 부하전류가 곧 계자전류라서, 부하가 없으면 자속이 약해져 속도가 치솟습니다. 벨트 운전도 피합니다.'],
    ['k-rev', 'machine-concept', '3상 유도전동기의 회전 방향을 바꾸는 방법은?',
      ['3선 중 2선의 접속을 서로 바꾼다', '3선의 접속을 모두 한 칸씩 옮긴다', '전원 전압을 낮춘다', '전원 주파수를 높인다'], '두 선만 바꾸면 상 순서가 뒤집혀 회전 자기장이 반대로 돕니다. 세 선을 한 칸씩 옮기면 순서가 그대로입니다.'],
    ['k-yd', 'machine-concept', '3상 유도전동기를 Y-Δ 기동하면 기동전류는 Δ로 직접 기동할 때의 몇 배인가?',
      ['1/3배', '1/√3배', '√3배', '3배'], 'Y로 시작하면 기동전류와 기동토크가 모두 1/3로 줄어듭니다.'],
    ['k-slip', 'machine-concept', '유도전동기가 정지해 있을 때의 슬립은?',
      ['1', '0', '0.5', '−1'], '정지 상태는 회전 자기장에 100% 뒤처진 상태이므로 1입니다. 동기속도로 돌면 0입니다.'],
    ['k-sync', 'machine-concept', '동기조상기를 과여자로 운전하면 어떤 역할을 하는가?',
      ['콘덴서처럼 앞선 무효전류를 흘린다', '리액터처럼 뒤진 무효전류를 흘린다', '저항처럼 유효전력만 소비한다', '변압기처럼 전압을 높인다'], '과여자는 콘덴서, 부족여자는 리액터 역할을 합니다.'],
    ['k-triac', 'machine-concept', '양방향으로 전류를 제어할 수 있는 3단자 반도체 소자는?',
      ['TRIAC', 'SCR', 'GTO', 'DIAC'], 'SCR과 GTO는 한 방향, DIAC은 양방향이지만 2단자입니다.'],
    ['k-scr', 'machine-concept', '한 방향으로만 전류를 제어하는 3단자 반도체 소자는?',
      ['SCR', 'TRIAC', 'DIAC', 'SSS'], 'TRIAC, DIAC, SSS는 모두 양방향 소자입니다.'],
    ['k-inv', 'machine-concept', '직류를 교류로 바꾸는 장치는?',
      ['인버터', '컨버터(정류기)', '초퍼', '사이클로 컨버터'], '정류기는 교류→직류, 초퍼는 직류→직류, 사이클로 컨버터는 교류→교류입니다.'],
    ['k-comp', 'machine-concept', '직류기의 전기자 반작용을 줄이는 데 가장 효과적인 것은?',
      ['보상권선', '균압선', '제동권선', '탄소 브러시'], '전기자 전류와 반대 방향의 전류를 보상권선에 흘려 자속의 찌그러짐을 상쇄합니다.'],
    ['k-buch', 'machine-concept', '변압기의 부흐홀츠 계전기를 설치하는 위치는?',
      ['변압기 주탱크와 콘서베이터 사이', '콘서베이터 내부', '고압 측 부싱', '주탱크 바닥'], '내부 고장으로 생긴 가스와 기름의 흐름을 감지해야 하므로 두 곳을 잇는 관에 답니다.'],
    ['k-par', 'machine-concept', '동기발전기의 병렬운전 조건이 아닌 것은?',
      ['발전기의 용량이 같을 것', '기전력의 크기가 같을 것', '기전력의 위상이 같을 것', '기전력의 주파수가 같을 것'], '크기, 위상, 주파수, 파형이 같아야 합니다. 용량은 달라도 됩니다.'],

    ['k-lv', 'facility-concept', '한국전기설비규정(KEC)에서 저압의 범위는?',
      ['교류 1 kV 이하, 직류 1.5 kV 이하', '교류 600 V 이하, 직류 750 V 이하', '교류 1.5 kV 이하, 직류 1 kV 이하', '교류 750 V 이하, 직류 600 V 이하'], '600 V와 750 V는 예전 기준입니다. 지금은 교류 1 kV, 직류 1.5 kV입니다.'],
    ['k-hv', 'facility-concept', '한국전기설비규정(KEC)에서 교류 고압의 범위는?',
      ['1 kV 초과 7 kV 이하', '600 V 초과 7 kV 이하', '1 kV 초과 10 kV 이하', '7 kV 초과'], '7 kV를 넘으면 특고압입니다.'],
    ['k-n', 'facility-concept', '한국전기설비규정(KEC)에서 중성선(N)의 색상은?',
      ['청색', '갈색', '회색', '녹색-노란색'], 'L1 갈색, L2 흑색, L3 회색, N 청색, 보호도체 녹색-노란색입니다.'],
    ['k-l1', 'facility-concept', '한국전기설비규정(KEC)에서 L1 상도체의 색상은?',
      ['갈색', '흑색', '회색', '청색'], 'L1 갈색, L2 흑색, L3 회색 순서입니다.'],
    ['k-pe', 'facility-concept', '한국전기설비규정(KEC)에서 보호도체(PE)의 색상은?',
      ['녹색-노란색', '청색', '갈색', '흑색'], '접지에 쓰는 보호도체는 녹색과 노란색을 함께 씁니다.'],
    ['k-ins', 'facility-concept', '사용전압 380 V인 저압 전로를 DC 500 V로 시험할 때 절연저항은 몇 MΩ 이상이어야 하는가?',
      ['1.0', '0.1', '0.3', '0.5'], '500 V 이하 전로(SELV, PELV 제외)는 DC 500 V로 시험해 1.0 MΩ 이상이어야 합니다.'],
    ['k-elb', 'facility-concept', '인체 감전 보호용 고감도 고속형 누전차단기의 정격감도전류와 동작시간은?',
      ['30 mA 이하, 0.03초 이내', '50 mA 이하, 0.03초 이내', '30 mA 이하, 0.1초 이내', '100 mA 이하, 0.1초 이내'], '30과 0.03으로 짝지어 외우면 쉽습니다.'],
    ['k-bath', 'facility-concept', '욕실처럼 물기가 있는 곳의 콘센트에 쓰는 인체 감전 보호용 누전차단기의 정격감도전류는?',
      ['15 mA 이하', '30 mA 이하', '50 mA 이하', '100 mA 이하'], '몸이 젖으면 더 위험하므로 일반 장소의 절반인 15 mA 이하를 씁니다.'],
    ['k-bend', 'facility-concept', '금속관을 구부릴 때, 굽은 부분의 안쪽 반지름은 관 안지름의 몇 배 이상이어야 하는가?',
      ['6배', '2배', '3배', '4배'], '너무 급하게 꺾으면 전선을 넣을 때 피복이 상합니다.'],
    ['k-pole', 'facility-concept', '전체 길이 15 m 이하, 설계하중 6.8 kN 이하인 전주를 땅에 묻는 깊이는 전체 길이의 얼마 이상인가?',
      ['1/6', '1/8', '1/10', '1/12'], '예를 들어 12 m 전주는 2 m 이상 묻어야 합니다.'],
    ['k-3way', 'facility-concept', '계단의 전등 하나를 위층과 아래층 두 곳에서 켜고 끄려면 무엇이 필요한가?',
      ['3로 스위치 2개', '단극 스위치 2개', '3로 스위치 1개', '4로 스위치 1개'], '두 곳은 3로 2개입니다. 세 곳이면 3로 2개에 4로 1개를 더합니다.'],
    ['k-ct', 'facility-concept', '사용 중인 변류기(CT)의 2차 측 전류계를 교체할 때 먼저 해야 할 일은?',
      ['2차 측을 단락한다', '2차 측을 개방한다', '1차 측을 단락한다', '2차 측에 콘덴서를 접속한다'], '전류가 흐르는 채로 2차를 열면 고전압이 생겨 위험합니다. 반드시 먼저 단락합니다.'],
    ['k-ds', 'facility-concept', '부하전류를 끊을 수 없고, 전류가 흐르지 않는 상태에서 회로를 분리하는 데 쓰는 기기는?',
      ['단로기(DS)', '차단기(CB)', '부하개폐기(LBS)', '전자접촉기(MC)'], '단로기에는 아크를 끄는 장치가 없습니다. 차단기를 먼저 끊고 단로기를 엽니다.'],
    ['k-gcb', 'facility-concept', 'SF₆ 가스로 아크를 끄는 차단기는?',
      ['가스차단기(GCB)', '진공차단기(VCB)', '유입차단기(OCB)', '공기차단기(ABB)'], '아크를 끄는 물질이 곧 이름입니다. 진공, 기름, 압축공기, SF₆ 가스입니다.'],
    ['k-joint', 'facility-concept', '전선을 접속할 때 전선의 세기를 몇 % 이상 감소시키지 않아야 하는가?',
      ['20%', '30%', '40%', '50%'], '접속한 부분도 원래 세기의 80% 이상을 유지해야 합니다.'],
    ['k-pfc', 'facility-concept', '공장의 역률을 개선하기 위해 부하와 병렬로 설치하는 것은?',
      ['전력용(진상) 콘덴서', '직렬 리액터', '한류 리액터', '방전 코일'], '전동기는 뒤진 전류를 쓰므로, 앞선 전류를 흘리는 콘덴서로 상쇄합니다.'],
    ['k-ring', 'facility-concept', '금속관 공사에서 박스의 구멍이 관보다 클 때, 관을 고정하기 위해 쓰는 재료는?',
      ['링 리듀서', '엔트런스 캡', '노멀 밴드', '커플링'], '구멍이 커서 로크너트만으로 고정되지 않을 때 링 리듀서를 덧댑니다.'],

    ['k-hold', 'sequence', '기동 버튼에서 손을 떼어도 전자접촉기가 계속 동작하도록 만든 회로는?',
      ['자기유지 회로', '인터록 회로', '촌동 회로', '한시동작 회로'], '전자접촉기 자신의 a접점을 기동 버튼과 병렬로 연결해, 스스로 전기를 계속 공급합니다.'],
    ['k-lock', 'sequence', '정·역 운전 회로에서 두 전자접촉기가 동시에 켜지는 것을 막는 회로는?',
      ['인터록 회로', '자기유지 회로', '촌동 회로', '순차 점등 회로'], '상대방의 b접점을 직렬로 넣습니다. 동시에 켜지면 상간 단락 사고가 납니다.'],
    ['k-thr', 'sequence', '전동기에 과부하 전류가 흐를 때 회로를 끊어 전동기를 보호하는 기기는?',
      ['열동계전기(THR)', '타이머(T)', '보조계전기(X)', '리미트 스위치(LS)'], '과전류의 열로 바이메탈이 휘어 b접점을 엽니다. 전자식은 EOCR입니다.'],
    ['k-holdc', 'sequence', '자기유지 회로를 만들 때 기동 버튼과 병렬로 연결하는 접점은?',
      ['전자접촉기의 a접점', '전자접촉기의 b접점', '열동계전기의 b접점', '정지 버튼의 b접점'], '평소 열려 있다가 전자접촉기가 켜지면 닫히는 a접점이라야 버튼을 대신할 수 있습니다.'],
    ['k-stop', 'sequence', '전동기 정지 버튼을 보통 b접점으로 쓰고 회로에 직렬로 넣는 이유로 알맞은 것은?',
      ['누르거나 선이 끊어지면 회로가 열려 정지하기 때문', '기동전류를 줄일 수 있기 때문', '전동기의 역률이 좋아지기 때문', '전동기의 회전 방향을 바꿀 수 있기 때문'], '배선이 끊어져도 멈추는 쪽으로 동작하므로 더 안전합니다.']
  ];

  // 단원의 '외우는 법'이 직접 도움이 되지 않는 문제들 (틀려도 팁을 띄우지 않습니다)
  var NO_TIP = ['ohm-change', 'r-ratio', 'p-resistor', 'kwh', 'joule', 'c-charge', 'c-energy', 'ac-rms', 'ac-freq', 'ac-xl',
    'im-f2', 'tr-v', 'tr-reg', 'dc-torque', 'l-lux'];

  // ---------- 바깥에서 쓰는 기능 ----------

  var topicById = Object.create(null);
  TOPICS.forEach(function (t) { topicById[t.id] = t; });

  var ITEMS = Object.create(null);
  GENERATORS.forEach(function (g) { ITEMS[g.id] = { id: g.id, topic: g.topic, kind: 'calc', make: g.make }; });
  CONCEPTS.forEach(function (c) { ITEMS[c[0]] = { id: c[0], topic: c[1], kind: 'concept', data: c }; });
  var IDS = Object.keys(ITEMS);

  // 문제 하나 만들기. 같은 (id, seed)는 항상 같은 결과입니다.
  function build(id, seed) {
    var item = ITEMS[id];
    if (!item) return null;
    var rng = makeRng(hash(id) ^ (seed >>> 0));
    var topic = topicById[item.topic];
    var out = { id: id, seed: seed >>> 0, kind: item.kind, topic: topic.id, topicName: topic.name, subject: topic.subject, subjectName: SUBJECTS[topic.subject] };
    if (item.kind === 'calc') {
      var m = item.make(rng);
      var c = buildChoices(rng, m.value, m.wrong, m.unit, m.digits);
      out.q = m.q; out.choices = c.choices; out.answer = c.answer; out.steps = m.steps;
      out.value = m.value; out.vars = m.vars;
      out.tip = NO_TIP.indexOf(id) < 0 ? topic.tip : '';
    } else {
      var correct = item.data[3][0];
      out.q = item.data[2];
      out.choices = rng.shuffle(item.data[3]);
      out.answer = out.choices.indexOf(correct);
      out.steps = [item.data[4]];
    }
    return out;
  }

  function idsOf(filter) {
    return IDS.filter(function (id) {
      var t = topicById[ITEMS[id].topic];
      return (!filter.topic || t.id === filter.topic) && (!filter.subject || t.subject === filter.subject);
    });
  }

  // 과목별 문항 수대로 겹치지 않게 뽑습니다. 계산과 개념을 번갈아 섞습니다.
  function buildSet(seed, plan) {
    var rng = makeRng(seed), out = [];
    ['theory', 'machine', 'facility'].forEach(function (subject) {
      var ids = rng.shuffle(idsOf({ subject: subject }));
      var calc = ids.filter(function (id) { return ITEMS[id].kind === 'calc'; });
      var concept = ids.filter(function (id) { return ITEMS[id].kind === 'concept'; });
      var first = rng.next() < 0.5;
      for (var i = 0; i < plan[subject]; i++) {
        var useCalc = (i % 2 === 0) === first;
        var id = (useCalc ? calc.shift() : concept.shift()) || calc.shift() || concept.shift();
        out.push(build(id, Math.floor(rng.next() * 4294967296)));
      }
    });
    return out;
  }

  // 한국 날짜 'YYYY-MM-DD'
  function kstDate(now) {
    return new Date((now === undefined ? Date.now() : now) + 9 * 3600 * 1000).toISOString().slice(0, 10);
  }

  return {
    SUBJECTS: SUBJECTS, TOPICS: TOPICS, IDS: IDS,
    topic: function (id) { return topicById[id] || null; },
    build: build, idsOf: idsOf, hash: hash, fmt: fmt, kstDate: kstDate,
    daily: function (date) { return buildSet(hash('daily:' + date), { theory: 2, machine: 2, facility: 1 }); },
    exam: function (seed) { return buildSet(seed, { theory: 7, machine: 7, facility: 6 }); }
  };
});
