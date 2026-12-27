/* 시뮬레이터 화면: <div data-sim="hold"></div> 를 찾아 회로를 그립니다. */
(function () {
  'use strict';
  var S = window.SimCore, NS = 'http://www.w3.org/2000/svg';

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function svg(tag, attrs, parent) {
    var n = document.createElementNS(NS, tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }

  function mount(root) {
    var names = root.dataset.sim.split(' '), name, circuit, state, input, was, mission, timer = null, last;

    root.textContent = '';
    var tabs = el('div', 'sim-tabs'); tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', '회로 선택');
    var about = el('p', 'sim-about');
    var body = el('div', 'sim-body');
    var panel = el('div', 'panel'), top = el('div', 'panel-top'), lamps = el('div', 'lamps'), motorBox = el('div', 'motor'), keys = el('div', 'keys');
    var side = el('div', 'sim-side'), ladder = svg('svg', { class: 'ladder', role: 'img' });
    var task = el('div', 'task'), taskText = el('p', 'task-text'), why = el('p', 'task-why');
    why.setAttribute('aria-live', 'polite');
    task.append(taskText, why);
    motorBox.innerHTML = '<svg viewBox="0 0 120 96" aria-hidden="true"><path d="M20 90h80v6H20z" fill="#3b4046"/><path d="M34 78h52v12H34z" fill="#5a6169"/><circle cx="60" cy="44" r="40" fill="#737b84"/><circle cx="60" cy="44" r="33" fill="#2a2e33"/><g class="fan"><path d="M60 44C48 30 50 16 60 13c8 5 8 18 0 31zM60 44c14-8 27-3 28 7-7 7-19 3-28-7zM60 44c-3 16-14 24-23 19-1-10 9-17 23-19z" fill="#e9edf0"/><circle cx="60" cy="44" r="6" fill="#ffd400"/></g></svg>';
    var motorText = el('p', 'motor-text'); motorBox.appendChild(motorText);
    top.append(lamps, motorBox); panel.append(top, keys);
    side.append(ladder, task); body.append(panel, side);
    if (names.length > 1) {
      names.forEach(function (n) {
        var t = el('button', 'tab', S.CIRCUITS[n].name); t.type = 'button';
        t.addEventListener('click', function () { load(n); });
        t.dataset.name = n; tabs.appendChild(t);
      });
      root.append(tabs, about);
    }
    root.appendChild(body);

    function load(n) {
      name = n; circuit = S.CIRCUITS[n]; state = S.init(circuit); input = {}; mission = 0; was = state.out;
      stop();
      about.textContent = circuit.about; why.textContent = '';
      tabs.querySelectorAll('.tab').forEach(function (t) { t.setAttribute('aria-pressed', String(t.dataset.name === n)); });
      keys.textContent = '';
      circuit.buttons.forEach(function (b) { keys.appendChild(pushButton(b)); });
      keys.appendChild(tripSwitch());
      act();
    }

    // 누르고 있는 동안만 켜지는 버튼. 마우스, 터치, 키보드(스페이스/엔터) 모두 지원합니다.
    function pushButton(b) {
      var box = el('div', 'key'), n = el('button', 'push ' + b.color); n.type = 'button';
      n.setAttribute('aria-label', b.name + ' 버튼 ' + b.id);
      box.append(n, el('span', 'key-name', b.name), el('span', 'key-id', b.id));
      function set(v) { if (!!input[b.id] === v) return; input[b.id] = v; n.classList.toggle('down', v); act(); if (v) track(); }
      n.addEventListener('pointerdown', function (e) { if (e.button) return; try { n.setPointerCapture(e.pointerId); } catch (_) {} set(true); });
      ['pointerup', 'pointercancel', 'lostpointercapture', 'blur'].forEach(function (t) { n.addEventListener(t, function () { set(false); }); });
      n.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); set(true); } });
      n.addEventListener('keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') set(false); });
      n.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      return box;
    }
    function tripSwitch() {
      var box = el('div', 'key'), n = el('button', 'trip'); n.type = 'button';
      n.setAttribute('aria-pressed', 'false'); n.setAttribute('aria-label', '과부하 THR');
      var label = el('span', 'key-name', '과부하');
      n.addEventListener('click', function () {
        input.THR = !input.THR; n.setAttribute('aria-pressed', String(input.THR)); label.textContent = input.THR ? '복귀' : '과부하'; act(); track();
      });
      box.append(n, label, el('span', 'key-id', 'THR'));
      return box;
    }
    var tracked = false;
    function track() { if (!tracked && window.App) { tracked = true; window.App.track('sim_play'); } }

    function stop() { if (timer) { clearInterval(timer); timer = null; } }
    function act(dt) {
      was = state.out; state = S.step(circuit, state, input, dt || 0);
      // 타이머가 가고 있을 때만 시계를 돌립니다.
      var running = Object.keys(circuit.timers || {}).some(function (t) { return state.coil[t] && !state.out[t]; });
      if (running && !timer) { last = performance.now(); timer = setInterval(function () { var now = performance.now(), d = (now - last) / 1000; last = now; act(d); }, 100); }
      if (!running) stop();
      var m = circuit.missions[mission];
      if (m && m.ok(input, state.out, was)) { why.textContent = m.why; mission++; }
      draw();
    }

    function draw() {
      var o = state.out, motor = circuit.motor(o);
      lamps.innerHTML = '';
      [['운전', 'red', !!motor], ['정지', 'green', !motor && !input.THR], ['과부하', 'yellow', !!input.THR]].forEach(function (l) {
        var box = el('div', 'lamp ' + l[1] + (l[2] ? ' lit' : '')); box.append(el('i'), el('span', '', l[0])); lamps.appendChild(box);
      });
      motorBox.className = 'motor' + (motor ? ' ' + motor.speed + (motor.dir < 0 ? ' rev' : '') : '');
      motorText.textContent = !motor ? '정지' : motor.dir < 0 ? '역회전 중' : name === 'interlock' ? '정회전 중' : motor.speed === 'slow' ? 'Y 기동 중' : name === 'wyedelta' ? 'Δ 운전 중' : '운전 중';
      var m = circuit.missions[mission];
      task.classList.toggle('done', !m);
      taskText.textContent = m ? (mission + 1) + '/' + circuit.missions.length + '  ' + m.text : '모두 확인했습니다. 자유롭게 눌러 보세요.';
      drawLadder();
    }

    // 사다리 그림. 화면 폭에 맞춰 칸 너비를 정합니다.
    function drawLadder() {
      var W = Math.max(280, ladder.clientWidth || 480), f = S.flow(circuit, state, input);
      var cols = Math.max.apply(null, circuit.rungs.map(function (r) { return r.groups.length; }));
      var left = 6, right = W - 6, coilW = 74, cell = (right - left - coilW) / cols, rowH = circuit.rungs.length === 1 ? 72 : 54, y = 34;
      ladder.textContent = '';
      ladder.setAttribute('aria-label', circuit.name + ' 래더 그림. 켜진 출력: ' + (Object.keys(state.coil).filter(function (k) { return state.coil[k]; }).join(', ') || '없음'));
      var wires = svg('g', {}, ladder), parts = svg('g', {}, ladder);
      function line(x1, y1, x2, y2, on) { svg('path', { d: 'M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2, class: on ? 'w on' : 'w' }, on ? parts : wires); }
      function label(x, yy, t, cls) { svg('text', { x: x, y: yy, class: cls || '' }, parts).textContent = t; }

      circuit.rungs.forEach(function (r, ri) {
        var rows = Math.max.apply(null, r.groups.map(function (g) { return g.length; })), fr = f[ri];
        r.groups.forEach(function (g, gi) {
          var x = left + gi * cell, mid = x + cell / 2;
          g.forEach(function (c, ci) {
            var yy = y + ci * rowH, on = fr.groups[gi][ci], live = fr.reach[gi], x0 = ci ? x + 8 : x, x1 = ci ? x + cell - 6 : x + cell;
            line(x0, yy, mid - 7, yy, live); line(mid + 7, yy, x1, yy, on);
            if (ci) { line(x0, y, x0, yy, live); line(x1, yy, x1, y, on); }
            var k = on ? 'c on' : 'c';
            if (fr.shut[gi][ci]) svg('rect', { x: mid - 7, y: yy - 11, width: 14, height: 22, class: on ? 'fill on' : 'fill' }, parts);
            svg('path', { d: 'M' + (mid - 7) + ' ' + (yy - 11) + 'v22M' + (mid + 7) + ' ' + (yy - 11) + 'v22', class: k }, parts);
            if (c.nc) svg('path', { d: 'M' + (mid - 11) + ' ' + (yy + 12) + 'L' + (mid + 11) + ' ' + (yy - 12), class: k }, parts);
            label(mid, yy - 17, c.v);
          });
          // 병렬 가지로 들어온 전기가 윗줄로 합쳐진 뒤의 짧은 구간
          if (g.length > 1 && fr.reach[gi + 1]) line(x + cell - 6, y, x + cell, y, true);
        });
        var xe = left + r.groups.length * cell, cx = right - 32, on = fr.reach[r.groups.length];
        line(xe, y, cx - 16, y, on); line(cx + 16, y, right, y, on);
        svg('circle', { cx: cx, cy: y, r: 16, class: on ? 'coil on' : 'coil' }, parts);
        label(cx, y + 5, r.coil, on ? 'in on' : 'in');
        if (r.coil in (circuit.timers || {})) label(cx, y + 34, state.acc[r.coil].toFixed(1) + ' / ' + circuit.timers[r.coil] + '초', 'small');
        if (r.note) label(cx, y + 34, r.note + ' 결선', 'small');
        y += rows * rowH + 14;
      });
      var H = y - 24;
      svg('path', { d: 'M' + left + ' 8V' + H + 'M' + right + ' 8V' + H, class: 'rail' }, ladder);
      ladder.setAttribute('viewBox', '0 0 ' + W + ' ' + (H + 6)); ladder.style.height = H + 6 + 'px';
    }

    load(names[0]);
    var width = 0, ro = new ResizeObserver(function () { if (ladder.clientWidth && ladder.clientWidth !== width) { width = ladder.clientWidth; drawLadder(); } });
    ro.observe(ladder);
  }

  document.querySelectorAll('[data-sim]').forEach(mount);
})();
