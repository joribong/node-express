/*
 * 문제 엔진 (브라우저와 Node 양쪽에서 같이 씁니다)
 *
 * - 계산문제: make()가 숫자를 새로 뽑고, 정답은 공식으로 계산합니다.
 *   같은 seed를 넣으면 항상 같은 문제가 나옵니다. (오답노트, 오늘의 문제에 사용)
 * - 개념문제: concepts.js에 있습니다. 화면에 낼 때 보기의 순서를 섞습니다.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./concepts'));
  else root.QuestionBank = factory(root.QuestionConcepts);
})(typeof self !== 'undefined' ? self : this, function (DATA) {
  'use strict';

  var CONCEPTS = DATA.CONCEPTS;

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
    { id: 'charge', subject: 'theory', name: '정전기와 전기장', formula: '전하 · 전기력선 · 콘덴서',
      intro: '움직이지 않는 전기의 성질을 묻습니다. 같은 부호는 밀고 다른 부호는 당긴다는 것이 출발점입니다.',
      tip: '거리가 2배면 힘은 1/4, 전압이 2배면 에너지는 4배입니다. 제곱이 들어가는 곳을 표시해 두세요.' },
    { id: 'magnetism', subject: 'theory', name: '자기와 전자유도 개념', formula: '자성체 · 자기장 · 유도기전력',
      intro: '자석, 전류가 만드는 자기장, 자기장이 만드는 전압을 차례로 묻습니다.',
      tip: '왼손은 전동기, 오른손은 발전기입니다. 크기는 패러데이, 방향은 렌츠입니다.' },
    { id: 'theory-concept', subject: 'theory', name: '전기이론 핵심 개념', formula: '회로 법칙 · 위상 · 측정 · 전지',
      intro: '계산 없이 이름과 뜻을 묻는 문제입니다. 외운 만큼 점수가 되는 구간입니다.',
      tip: '키르히호프 제1법칙은 전류, 제2법칙은 전압입니다. 법칙 이름은 쓰임새와 짝지어 외우세요.' },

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
    { id: 'transformer-concept', subject: 'machine', name: '변압기 개념', formula: '손실 · 결선 · 병렬운전 · 절연유',
      intro: '변압기의 구조와 손실, 여러 대를 함께 쓰는 방법을 묻습니다.',
      tip: '철심을 얇게 겹치는 이유는 와류손, 규소를 넣는 이유는 히스테리시스손입니다.' },
    { id: 'dc-concept', subject: 'machine', name: '직류기 개념', formula: '계자 · 전기자 · 정류자 · 제동',
      intro: '직류기를 이루는 부분의 역할과 전동기 종류별 특징을 묻습니다.',
      tip: '직권은 무부하 운전 금지, 분권은 속도가 거의 일정하다고 짝지어 외우세요.' },
    { id: 'im-concept', subject: 'machine', name: '유도전동기 기동과 운전', formula: '기동 · 속도 제어 · 제동',
      intro: '2027년 출제기준에서 기동과 운전 항목이 따로 적힌 단원입니다. 기동전류를 줄이는 이유부터 이해하세요.',
      tip: 'Y-Δ 기동은 전류와 토크가 모두 1/3입니다. 두 선을 바꾸면 거꾸로 돕니다.' },
    { id: 'sync-machine', subject: 'machine', name: '동기기', formula: '난조 · 전기자 반작용 · 병렬운전',
      intro: '회전자가 회전 자기장과 똑같은 속도로 도는 기계입니다. 발전소의 발전기가 대부분 동기기입니다.',
      tip: '크기가 다르면 무효순환전류, 위상이 다르면 유효순환전류입니다.' },
    { id: 'power-electronics', subject: 'machine', name: '전력용 반도체와 변환장치', formula: '다이오드 · SCR · 인버터',
      intro: '전기의 모양을 바꾸는 소자와 장치를 묻습니다. 인버터는 현장에서도 자주 만납니다.',
      tip: '인버터는 직류를 교류로, 정류기는 교류를 직류로, 초퍼는 직류를 직류로 바꿉니다.' },
    { id: 'relay', subject: 'machine', name: '보호계전기', formula: 'OCR · UVR · 차동 · 반한시',
      intro: '고장을 알아채고 차단기에 끊으라고 알리는 기기입니다. 이름에 하는 일이 들어 있습니다.',
      tip: 'O는 넘침(Over), U는 모자람(Under), C는 전류, V는 전압입니다. UVR은 부족전압계전기입니다.' },

    { id: 'lighting', subject: 'facility', name: '조명 계산', formula: 'E = I ÷ r²   N = EAD ÷ (FU)',
      intro: '얼마나 밝게 할지 정하고, 그만큼의 빛을 내려면 등이 몇 개 필요한지 구합니다.',
      tip: '등의 개수는 소수점이 나오면 무조건 올립니다. 내리면 기준보다 어두워집니다.' },
    { id: 'demand', subject: 'facility', name: '수용률과 부하율', formula: '수용률 = 최대수용전력 ÷ 설비용량',
      intro: '모든 기기를 동시에 켜는 일은 드뭅니다. 실제로 쓰는 비율로 변압기 크기를 정합니다.',
      tip: '수용률과 부하율은 1보다 작고, 부등률만 1보다 크거나 같습니다.' },
    { id: 'voltage-drop', subject: 'facility', name: '전압강하', formula: '단상 2선식 e = 35.6LI ÷ (1000A)',
      intro: '전선이 길고 가늘수록 끝에서 전압이 떨어집니다. 굵은 전선을 쓰는 이유입니다.',
      tip: '단상 2선식 35.6, 3상 3선식 30.8, 단상 3선식과 3상 4선식 17.8입니다.' },
    { id: 'wiring-parts', subject: 'facility', name: '배선재료, 공구, 전선접속', formula: '전선 약호 · 전선 색 · 공구 · 접속',
      intro: '현장에서 쓰는 재료와 공구의 이름을 묻습니다. 사진으로 모양까지 함께 익히면 좋습니다.',
      tip: '전선 색은 갈색·검은색·회색·파란색·녹황색 순서로, L1부터 보호도체까지입니다.' },
    { id: 'wiring-work', subject: 'facility', name: '배선설비공사', formula: '전선관 · 덕트 · 케이블 · 애자',
      intro: '공사 방법마다 지지점 거리와 굵기를 묻습니다. 규정의 숫자가 많이 나오는 단원입니다.',
      tip: '지지점은 합성수지관 1.5 m, 케이블과 라이팅덕트 2 m, 금속덕트 3 m입니다.' },
    { id: 'grounding', subject: 'facility', name: '접지와 보호장치', formula: '전압 구분 · TN/TT/IT · 접지 · 피뢰',
      intro: '감전과 화재를 막는 규정을 묻습니다. 규정은 개정될 수 있으니 시험 전에 최신 기준을 꼭 확인하세요.',
      tip: '고압 이상의 접지극 깊이는 0.75 m입니다. 구리 접지도체는 저압 6 mm², 고압 이상이나 피뢰시스템 접속은 16 mm²입니다.' },
    { id: 'service-line', subject: 'facility', name: '인입선과 배전선', formula: '인입선 높이 · 전주 · 지지선',
      intro: '전봇대에서 건물까지 전기가 오는 길을 묻습니다.',
      tip: '저압 인입선 높이는 도로 5 m, 철도 6.5 m입니다. 이웃 연결 인입선은 100 m와 폭 5 m입니다.' },
    { id: 'panel', subject: 'facility', name: '배전반과 수변전설비', formula: 'CT · PT · 차단기 · 피뢰기',
      intro: '큰 건물이 고압 전기를 받아 나누는 설비를 묻습니다. 영어 약호와 역할을 짝지으세요.',
      tip: 'CT 2차는 단락, 정격 5 A입니다. PT 2차는 110 V입니다.' },
    { id: 'hazard', subject: 'facility', name: '특수장소 공사', formula: '먼지 · 가스 · 화약류 · 공연장',
      intro: '폭발하거나 사람이 몰리는 곳은 배선 방법이 더 까다롭습니다.',
      tip: '폭연성 먼지는 금속관과 케이블만 됩니다. 가연성 먼지는 합성수지관도 됩니다.' },
    { id: 'application', subject: 'facility', name: '조명과 전기응용', formula: '조명 용어 · 점멸기 · 가열 · 용접',
      intro: '조명의 단위와 스위치 설치, 전기로 열을 만드는 방법을 묻습니다.',
      tip: '타임스위치는 호텔 객실 1분, 주택 현관 3분입니다.' },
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

  // 단원의 '외우는 법'이 직접 도움이 되지 않는 문제들 (틀려도 팁을 띄우지 않습니다)
  var NO_TIP = ['ohm-change', 'r-ratio', 'p-resistor', 'kwh', 'joule', 'c-charge', 'c-energy', 'ac-rms', 'ac-freq', 'ac-xl',
    'im-f2', 'tr-v', 'tr-reg', 'dc-torque', 'l-lux'];

  // ---------- 바깥에서 쓰는 기능 ----------

  var topicById = Object.create(null);
  TOPICS.forEach(function (t) { topicById[t.id] = t; });

  var ITEMS = Object.create(null);
  GENERATORS.forEach(function (g) { ITEMS[g.id] = { id: g.id, topic: g.topic, kind: 'calc', make: g.make }; });
  CONCEPTS.forEach(function (c) { ITEMS[c[0]] = { id: c[0], topic: c[1], kind: 'concept', std: c[2], data: c }; });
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
      var correct = item.data[4][0];
      out.q = item.data[3];
      out.choices = rng.shuffle(item.data[4]);
      out.answer = out.choices.indexOf(correct);
      out.steps = [item.data[5]];
      out.std = item.std;
      out.ref = item.data[6] || '';
    }
    return out;
  }

  function idsOf(filter) {
    return IDS.filter(function (id) {
      var t = topicById[ITEMS[id].topic];
      return (!filter.topic || t.id === filter.topic) && (!filter.subject || t.subject === filter.subject);
    });
  }

  // 개념문제를 섞되, 출제기준 항목이 골고루 나오도록 항목마다 하나씩 돌아가며 늘어놓습니다.
  function spread(rng, ids) {
    var groups = Object.create(null);
    rng.shuffle(ids).forEach(function (id) { (groups[ITEMS[id].std] = groups[ITEMS[id].std] || []).push(id); });
    var lists = rng.shuffle(Object.keys(groups)).map(function (k) { return groups[k]; }), out = [];
    while (out.length < ids.length) lists.forEach(function (l) { if (l.length) out.push(l.shift()); });
    return out;
  }

  // plan: 과목마다 [계산문제 수, 개념문제 수]. 한 세트 안에서 같은 문제는 겹치지 않습니다.
  function buildSet(seed, plan) {
    var rng = makeRng(seed), out = [];
    Object.keys(plan).forEach(function (subject) {
      var ids = idsOf({ subject: subject });
      var calc = ids.filter(function (id) { return ITEMS[id].kind === 'calc'; });
      var concept = ids.filter(function (id) { return ITEMS[id].kind === 'concept'; });
      var picked = rng.shuffle(calc).slice(0, plan[subject][0]).concat(spread(rng, concept).slice(0, plan[subject][1]));
      rng.shuffle(picked).forEach(function (id) { out.push(build(id, Math.floor(rng.next() * 4294967296))); });
    });
    return out;
  }

  // 모의고사 종류. full은 실제 필기시험과 같은 60문항, 60분입니다.
  // 계산과 개념의 비율은 공식 자료가 없어 과목의 성격에 맞춰 정했습니다.
  var EXAMS = {
    full: { name: '실전 모의고사', count: 60, minutes: 60, plan: { theory: [10, 10], machine: [6, 14], facility: [3, 17] } },
    mini: { name: '미니 모의고사', count: 20, minutes: 20, plan: { theory: [3, 4], machine: [2, 5], facility: [1, 5] } }
  };

  // 한국 날짜 'YYYY-MM-DD'
  function kstDate(now) {
    return new Date((now === undefined ? Date.now() : now) + 9 * 3600 * 1000).toISOString().slice(0, 10);
  }

  return {
    SUBJECTS: SUBJECTS, TOPICS: TOPICS, STANDARDS: DATA.STANDARDS, EXAMS: EXAMS, IDS: IDS,
    topic: function (id) { return topicById[id] || null; },
    build: build, idsOf: idsOf, hash: hash, fmt: fmt, kstDate: kstDate,
    daily: function (date) { return buildSet(hash('daily:' + date), { theory: [1, 1], machine: [1, 1], facility: [0, 1] }); },
    exam: function (seed, kind) { return buildSet(seed, EXAMS[kind].plan); }
  };
});
