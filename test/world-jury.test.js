var test = require('node:test');
var assert = require('node:assert');
var J = require('../world-jury/jury');

test('배심원은 항상 100명이고 나라마다 10명이며 합계가 맞음', () => {
  for (var i = 0; i < 5000; i++) {
    var t = J.tally('q' + i);
    assert.strictEqual(t.a + t.b, 100);
    assert.strictEqual(t.percentA, t.a);
    var sum = 0;
    J.COUNTRIES.forEach(c => { assert.strictEqual(t.by[c].a + t.by[c].b, 10); sum += t.by[c].a; });
    assert.strictEqual(sum, t.a);
  }
});

test('표는 한 장씩 도착하고 이미 도착한 표는 바뀌지 않음', () => {
  var before = J.tally('x', 0);
  for (var n = 1; n <= 100; n++) {
    var now = J.tally('x', n);
    assert.strictEqual(now.n, n);
    assert.ok(now.a >= before.a && now.b >= before.b);
    before = now;
  }
  assert.deepStrictEqual(before, J.tally('x'));
});

test('나라와의 일치율은 고른 쪽 표의 비율과 같음', () => {
  var r = J.closeness({ q1: 0, q2: 1 }), a = J.tally('q1'), b = J.tally('q2');
  assert.strictEqual(r.world, Math.round((a.a + b.b) / 2));
  r.list.forEach(x => assert.strictEqual(x.percent, Math.round((a.by[x.c].a + b.by[x.c].b) / 20 * 100)));
});
