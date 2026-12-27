var test = require('node:test');
var assert = require('node:assert');
var S = require('../public/js/sim-core');

// 버튼을 순서대로 조작하는 도우미
function rig(name) {
  var c = S.CIRCUITS[name], state = S.init(c), input = {};
  return {
    c: c,
    set: function (v) { Object.assign(input, v); state = S.step(c, state, input, 0); return state.out; },
    wait: function (sec) { for (var t = 0; t < sec * 10; t++) state = S.step(c, state, input, 0.1); return state.out; },
    get out() { return state.out; }
  };
}

test('버튼만 있는 회로는 손을 떼면 멈춤', () => {
  var r = rig('direct');
  assert.strictEqual(r.set({ PB1: 1 }).MC, true);
  assert.strictEqual(r.set({ PB1: 0 }).MC, false);
});

test('자기유지: 손을 떼도 유지, 정지와 과부하로 꺼지고 저절로 다시 켜지지 않음', () => {
  var r = rig('hold');
  r.set({ PB1: 1 });
  assert.strictEqual(r.set({ PB1: 0 }).MC, true);
  assert.strictEqual(r.set({ PB2: 1 }).MC, false);
  assert.strictEqual(r.set({ PB2: 0 }).MC, false);
  r.set({ PB1: 1 }); r.set({ PB1: 0 });
  assert.strictEqual(r.set({ THR: 1 }).MC, false);
  assert.strictEqual(r.set({ THR: 0 }).MC, false);
  assert.strictEqual(r.set({ PB1: 1, PB2: 1 }).MC, false); // 정지 우선
});

test('인터록: 어떤 순서로 눌러도 MC1과 MC2가 동시에 켜지지 않음', () => {
  var r = rig('interlock');
  for (var i = 0; i < 5000; i++) {
    var n = (i * 2654435761) >>> 0;
    var o = r.set({ PB1: n >> 5 & 1, PB2: n >> 9 & 1, PB3: (n >> 13 & 7) === 0, THR: (n >> 17 & 15) === 0 });
    assert.ok(!(o.MC1 && o.MC2));
  }
});

test('Y-Δ: 3초 뒤에 전환되고 Y와 Δ는 동시에 켜지지 않으며 정지하면 타이머가 초기화', () => {
  var r = rig('wyedelta');
  r.set({ PB1: 1 }); r.set({ PB1: 0 });
  assert.deepStrictEqual([r.out.MC1, r.out.MC3, r.out.MC2], [true, true, false]);
  for (var t = 0; t < 28; t++) { r.wait(0.1); assert.ok(r.out.MC3 && !r.out.MC2); }
  r.wait(0.4);
  assert.deepStrictEqual([r.out.MC1, r.out.MC3, r.out.MC2], [true, false, true]);
  r.set({ PB2: 1 }); r.set({ PB2: 0 });
  assert.deepStrictEqual([r.out.MC1, r.out.MC3, r.out.MC2, r.out.T], [false, false, false, false]);
  r.set({ PB1: 1 }); r.set({ PB1: 0 });
  assert.ok(r.out.MC3 && !r.out.MC2);
});
