/*
 * 시퀀스 회로 계산부 (화면과 분리되어 있어 테스트할 수 있습니다)
 *
 * PLC와 같은 순서로 동작합니다.
 *   1) 입력(버튼)을 읽고  2) 위 줄부터 차례로 계산하고  3) 출력(MC, 타이머)을 바꿉니다.
 *
 * 한 줄(rung) = groups를 직렬로 연결한 것. group 안의 접점끼리는 병렬(OR)입니다.
 *   { v: 'MC' }           a접점: MC가 켜지면 통함
 *   { v: 'PB2', nc: true } b접점: PB2가 꺼져 있을 때 통함
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SimCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var a = function (v) { return { v: v }; };
  var b = function (v) { return { v: v, nc: true }; };

  var CIRCUITS = {
    direct: {
      name: '버튼만 있는 회로',
      about: '누르는 동안만 돕니다. 자기유지가 없으면 어떻게 되는지 먼저 확인해 보세요.',
      buttons: [{ id: 'PB1', name: '운전', color: 'on' }],
      rungs: [{ groups: [[a('PB1')], [b('THR')]], coil: 'MC' }],
      motor: function (o) { return o.MC ? { dir: 1, speed: 'fast' } : null; },
      missions: [
        { text: '운전 버튼(PB1)을 누르고 있어 보세요.', ok: function (i, o) { return i.PB1 && o.MC; }, why: 'PB1이 닫혀 MC에 전기가 갑니다.' },
        { text: '손을 떼 보세요.', ok: function (i, o) { return !i.PB1 && !o.MC; }, why: '길이 PB1 하나뿐이라 손을 떼면 바로 멈춥니다. 이런 운전을 촌동이라고 합니다.' }
      ]
    },
    hold: {
      name: '자기유지 회로',
      about: '손을 떼도 계속 도는 가장 기본적인 전동기 회로입니다.',
      buttons: [{ id: 'PB1', name: '운전', color: 'on' }, { id: 'PB2', name: '정지', color: 'off' }],
      rungs: [{ groups: [[a('PB1'), a('MC')], [b('PB2')], [b('THR')]], coil: 'MC' }],
      motor: function (o) { return o.MC ? { dir: 1, speed: 'fast' } : null; },
      missions: [
        { text: '운전 버튼(PB1)을 누르세요.', ok: function (i, o) { return i.PB1 && o.MC; }, why: 'PB1을 지나 MC에 전기가 갔습니다. 동시에 아래쪽 MC 접점도 닫혔습니다.' },
        { text: '버튼에서 손을 떼세요.', ok: function (i, o) { return !i.PB1 && o.MC; }, why: 'PB1은 열렸지만 MC 접점이 대신 길을 이어 줍니다. 이것이 자기유지입니다.' },
        { text: '정지 버튼(PB2)으로 멈추세요.', ok: function (i, o) { return i.PB2 && !o.MC; }, why: 'PB2는 b접점이라 누르면 열립니다. MC가 꺼지면서 자기유지도 함께 풀립니다.' },
        { text: '다시 운전시킨 뒤 과부하를 일으켜 보세요.', ok: function (i, o, was) { return i.THR && was.MC && !o.MC; }, why: '열동계전기(THR)가 전동기를 보호했습니다. 복귀시켜도 저절로 돌지 않아 안전합니다.' }
      ]
    },
    interlock: {
      name: '정·역 운전과 인터록',
      about: '두 방향이 동시에 켜지면 합선됩니다. 서로를 막아 주는 회로입니다.',
      buttons: [{ id: 'PB1', name: '정회전', color: 'on' }, { id: 'PB2', name: '역회전', color: 'on' }, { id: 'PB3', name: '정지', color: 'off' }],
      rungs: [
        { groups: [[a('PB1'), a('MC1')], [b('PB3')], [b('THR')], [b('MC2')]], coil: 'MC1' },
        { groups: [[a('PB2'), a('MC2')], [b('PB3')], [b('THR')], [b('MC1')]], coil: 'MC2' }
      ],
      motor: function (o) { return o.MC1 ? { dir: 1, speed: 'fast' } : o.MC2 ? { dir: -1, speed: 'fast' } : null; },
      missions: [
        { text: '정회전 버튼(PB1)을 눌렀다 떼세요.', ok: function (i, o) { return !i.PB1 && o.MC1; }, why: 'MC1이 자기유지됩니다. 둘째 줄의 MC1 b접점이 열린 것을 보세요.' },
        { text: '도는 중에 역회전 버튼(PB2)을 눌러 보세요.', ok: function (i, o) { return i.PB2 && o.MC1 && !o.MC2; }, why: '켜지지 않습니다. MC1의 b접점이 둘째 줄을 끊고 있습니다. 이것이 인터록입니다.' },
        { text: '정지(PB3)한 다음 역회전시켜 보세요.', ok: function (i, o) { return o.MC2 && !i.PB2; }, why: '먼저 멈춰야 반대로 돌 수 있습니다. 전동기가 반대로 도는 것을 확인하세요.' }
      ]
    },
    wyedelta: {
      name: 'Y-Δ 기동',
      about: '처음 3초는 Y로 약하게 출발하고, 타이머가 Δ로 바꿔 줍니다.',
      buttons: [{ id: 'PB1', name: '운전', color: 'on' }, { id: 'PB2', name: '정지', color: 'off' }],
      timers: { T: 3 },
      rungs: [
        { groups: [[a('PB1'), a('MC1')], [b('PB2')], [b('THR')]], coil: 'MC1' },
        { groups: [[a('MC1')]], coil: 'T' },
        { groups: [[a('MC1')], [b('T')], [b('MC2')]], coil: 'MC3', note: 'Y' },
        { groups: [[a('MC1')], [a('T')], [b('MC3')]], coil: 'MC2', note: 'Δ' }
      ],
      motor: function (o) { return o.MC2 ? { dir: 1, speed: 'fast' } : o.MC3 ? { dir: 1, speed: 'slow' } : null; },
      missions: [
        { text: '운전 버튼(PB1)을 눌렀다 떼세요.', ok: function (i, o) { return o.MC1 && o.MC3; }, why: 'MC1과 MC3이 켜져 Y로 기동합니다. 기동전류가 1/3로 줄어듭니다.' },
        { text: '3초를 기다리세요.', ok: function (i, o) { return o.MC2 && !o.MC3; }, why: '타이머 T가 MC3을 끄고 MC2를 켰습니다. 이제 Δ로 제 힘을 냅니다.' },
        { text: '정지 버튼(PB2)으로 멈추세요.', ok: function (i, o) { return i.PB2 && !o.MC1; }, why: 'MC1이 꺼지면 타이머도 0으로 돌아가, 다음에도 Y부터 시작합니다.' }
      ]
    }
  };

  // out: 출력과 타이머 접점의 켜짐 상태, acc: 타이머가 켜져 있던 시간(초)
  function init(circuit) {
    var out = {}, acc = {};
    circuit.rungs.forEach(function (r) { out[r.coil] = false; });
    Object.keys(circuit.timers || {}).forEach(function (t) { acc[t] = 0; });
    return { out: out, acc: acc, coil: {} };
  }

  function closed(contact, input, out) {
    var on = !!(contact.v in out ? out[contact.v] : input[contact.v]);
    return contact.nc ? !on : on;
  }

  // dt초가 지난 뒤의 상태를 계산합니다. 원래 state는 바꾸지 않습니다.
  function step(circuit, state, input, dt) {
    var timers = circuit.timers || {};
    var out = Object.assign({}, state.out), acc = Object.assign({}, state.acc), coil = Object.assign({}, state.coil);
    Object.keys(timers).forEach(function (t) {
      if (coil[t]) acc[t] = Math.min(timers[t], acc[t] + (dt || 0));
    });
    for (var scan = 0; scan < 10; scan++) {
      var changed = false;
      circuit.rungs.forEach(function (r) {
        var power = r.groups.every(function (g) {
          return g.some(function (c) { return closed(c, input, out); });
        });
        coil[r.coil] = power;
        var next = power;
        if (r.coil in timers) {
          if (!power) acc[r.coil] = 0;
          next = power && acc[r.coil] >= timers[r.coil] - 1e-9;
        }
        if (out[r.coil] !== next) { out[r.coil] = next; changed = true; }
      });
      if (!changed) break;
    }
    return { out: out, acc: acc, coil: coil };
  }

  // 그림에서 전기가 흐르는 부분: 줄마다 [접점별 통전 여부], 그리고 몇 번째 묶음까지 도달했는지
  function flow(circuit, state, input) {
    return circuit.rungs.map(function (r) {
      var reach = [true];
      var groups = r.groups.map(function (g, i) {
        var lit = g.map(function (c) { return reach[i] && closed(c, input, state.out); });
        reach.push(lit.some(Boolean));
        return lit;
      });
      return { groups: groups, reach: reach, shut: r.groups.map(function (g) { return g.map(function (c) { return closed(c, input, state.out); }); }) };
    });
  }

  return { CIRCUITS: CIRCUITS, init: init, step: step, flow: flow };
});
