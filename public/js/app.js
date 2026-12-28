/* 퀴즈, 모의고사, 오답노트 화면. 기록은 서버로 보내지 않고 이 브라우저에만 저장합니다. */
(function () {
  'use strict';
  var B = window.QuestionBank, KEY = 'hapgyeok.v1';

  // ---------- 저장소 ----------
  var memory = null;
  function load() {
    if (memory) return memory;
    var d = null;
    try { d = JSON.parse(localStorage.getItem(KEY)); } catch (_) {}
    d = d && typeof d === 'object' ? d : {};
    memory = { wrong: Array.isArray(d.wrong) ? d.wrong.filter(function (w) { return w && B.IDS.indexOf(w.id) >= 0; }) : [], stats: d.stats || {}, days: d.days || {}, exam: d.exam || null, visit: d.visit || null };
    return memory;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch (_) {} }
  // 다른 탭에서 바뀌면 다음 읽기 때 새로 가져옵니다.
  window.addEventListener('storage', function (e) { if (e.key === KEY) memory = null; });

  function record(q, right) {
    var d = load(), s = d.stats[q.topic] || (d.stats[q.topic] = { c: 0, t: 0 });
    s.t++; if (right) s.c++;
    d.wrong = d.wrong.filter(function (w) { return w.id !== q.id; });
    if (!right) d.wrong.unshift({ id: q.id, seed: q.seed });
    save();
  }
  function streak() {
    var days = load().days, t = Date.now(), n = 0;
    if (!(B.kstDate(t) in days)) t -= 864e5; // 오늘 아직 안 풀었어도 어제까지의 기록은 유지
    while (B.kstDate(t) in days) { n++; t -= 864e5; }
    return n;
  }

  // ---------- 도구 ----------
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function button(cls, text, onClick) { var b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', onClick); return b; }
  function link(cls, text, href) { var a = el('a', cls, text); a.href = href; return a; }
  function newSeed() { return Math.floor(Math.random() * 4294967296); }
  // 하루에 한 번만, 처음 온 날부터 며칠째인지에 따라 이름만 보냅니다. 날짜는 이 브라우저에만 남습니다.
  function countVisit() {
    var d = load(), today = B.kstDate(Date.now()), v = d.visit;
    if (v && v.last === today) return;
    var days = v ? Math.round((Date.parse(today) - Date.parse(v.first)) / 864e5) : 0;
    d.visit = { first: v ? v.first : today, last: today }; save();
    try { if (JSON.parse(localStorage.getItem(KEY)).visit.last !== today) return; } catch (_) { return; } // 저장이 안 되면 매번 새 방문으로 세게 되므로 보내지 않음
    track(!v ? 'visit_new' : days <= 7 ? 'visit_return_week' : 'visit_return_later');
  }
  function track(name) {
    if (window.HAPGYEOK_PREVIEW) return;
    try { fetch('/api/event', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: name }), keepalive: true }).catch(function () {}); } catch (_) {}
  }

  // ---------- 문제 한 장 ----------
  // opts.onAnswer(right)  답을 고른 뒤 / opts.actions  해설 아래에 놓을 버튼들
  function card(q, opts) {
    var root = el('article', 'question'), done = false;
    root.appendChild(el('p', 'q-meta', q.subjectName + ' · ' + q.topicName));
    root.appendChild(el('h2', 'q-text', q.q));
    var list = el('div', 'choices');
    var buttons = q.choices.map(function (c, i) {
      var b = button('choice', '', function () { choose(i); });
      b.append(el('span', 'no', String(i + 1)), el('span', 'label', c));
      list.appendChild(b);
      return b;
    });
    root.appendChild(list);
    function choose(i) {
      if (done) return;
      done = true;
      var right = i === q.answer;
      buttons.forEach(function (b, j) {
        b.disabled = true;
        if (j === q.answer) b.classList.add('right');
        else if (j === i) b.classList.add('wrong');
      });
      record(q, right);
      root.appendChild(solution(q, right ? '맞았습니다' : '정답은 ' + (q.answer + 1) + '번, ' + q.choices[q.answer], right));
      if (opts.actions) { var row = el('div', 'actions'); opts.actions(right).forEach(function (n) { row.appendChild(n); }); root.appendChild(row); }
      if (opts.onAnswer) opts.onAnswer(right);
    }
    root.choose = choose;
    return root;
  }
  function solution(q, title, right) {
    var box = el('div', 'solution ' + (right ? 'ok' : 'no-ok'));
    box.setAttribute('role', 'status');
    box.appendChild(el('p', 'sol-title', title));
    if (q.kind === 'calc') {
      var ol = el('ol', 'steps'); q.steps.forEach(function (s) { ol.appendChild(el('li', '', s)); }); box.appendChild(ol);
    } else box.appendChild(el('p', '', q.steps[0]));
    if (q.ref) box.appendChild(el('p', 'ref', '근거: ' + q.ref + ' (개정될 수 있으니 시험 전에 최신 조항을 확인하세요)'));
    if (q.tip && !right) box.appendChild(el('p', 'tip', q.tip));
    if (!window.HAPGYEOK_PREVIEW) box.appendChild(reporter(q));
    return box;
  }
  // 문제 번호만 서버로 보냅니다. 자세한 내용은 CONTACT_EMAIL이 있을 때 메일로 받습니다.
  function reporter(q) {
    var box = el('p', 'report'), b = button('linklike', '이 문제 오류 신고', function () {
      b.disabled = true;
      fetch('/api/report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: q.id, seed: q.seed }) })
        .then(function (r) { if (!r.ok) throw new Error(r.status); done(); })
        .catch(function () { b.disabled = false; b.textContent = '보내지 못했습니다. 다시 누르기'; });
    });
    function done() {
      var mail = document.body.dataset.contact;
      box.textContent = '신고를 받았습니다. 확인해 보겠습니다.';
      if (mail) box.append(' 무엇이 이상한지 ', link('', mail, 'mailto:' + mail + '?subject=' + encodeURIComponent('합격회로 문제 오류 ' + q.id + '-' + q.seed)), '로 알려 주시면 더 빨리 고칠 수 있습니다.');
    }
    box.appendChild(b);
    return box;
  }
  // 숫자키 1~4로 답 고르기 (화면에 보이는 문제에만)
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || !/^[1-4]$/.test(e.key) || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    var cards = Array.prototype.filter.call(document.querySelectorAll('.question'), function (c) { return c.choose && c.offsetParent; });
    if (cards.length === 1) cards[0].choose(+e.key - 1);
  });

  // ---------- 오늘의 5문제 ----------
  function mountDaily(root) {
    var date = B.kstDate(), set = B.daily(date), marks = [], label = +date.slice(5, 7) + '월 ' + +date.slice(8) + '일';
    var saved = load().days[date];
    if (Array.isArray(saved) && saved.length === set.length) { marks = saved; result(false); } else show(0);

    function dots(now) {
      var row = el('div', 'dots'); row.setAttribute('aria-label', set.length + '문제 중 ' + (now + 1) + '번째');
      set.forEach(function (_, i) { row.appendChild(el('i', marks[i] === 1 ? 'ok' : marks[i] === 0 ? 'ng' : i === now ? 'now' : '')); });
      return row;
    }
    function show(i) {
      root.textContent = '';
      var d = dots(i);
      root.append(d, card(set[i], {
        onAnswer: function (right) { if (i === 0) track('daily_start'); marks[i] = right ? 1 : 0; d.replaceWith(d = dots(i)); },
        actions: function () { return [button('btn primary', i + 1 < set.length ? '다음 문제' : '결과 보기', function () { if (i + 1 < set.length) show(i + 1); else result(true); focusTop(root); })]; }
      }));
    }
    function result(fresh) {
      if (fresh) { load().days[date] = marks; save(); track('daily_done'); }
      var score = marks.filter(Boolean).length, days = streak();
      var text = '합격회로 ' + label + '\n' + marks.map(function (m) { return m ? '🟩' : '🟥'; }).join('') + ' ' + score + '/' + marks.length + (window.HAPGYEOK_PREVIEW ? '' : '\n' + location.origin + '/today');
      root.textContent = '';
      var box = el('div', 'result');
      box.append(dots(-1), el('p', 'big', score + ' / ' + marks.length), el('p', '', label + ' 문제를 마쳤습니다. ' + (days > 1 ? days + '일째 이어서 풀고 있습니다.' : '내일 새 문제가 나옵니다.')));
      var row = el('div', 'actions'), copied = button('btn primary', '결과 복사하기', function () {
        track('share');
        if (navigator.share && !window.HAPGYEOK_PREVIEW) { navigator.share({ text: text }).catch(function () {}); return; }
        try { navigator.clipboard.writeText(text).then(function () { copied.textContent = '복사했습니다'; }, function () { copied.textContent = '복사할 수 없는 브라우저입니다'; }); } catch (_) { copied.textContent = '복사할 수 없는 브라우저입니다'; }
      });
      if (navigator.share && !window.HAPGYEOK_PREVIEW) copied.textContent = '결과 공유하기';
      row.append(copied); box.appendChild(row); root.appendChild(box);
      var wrong = set.filter(function (_, i) { return !marks[i]; });
      if (wrong.length) {
        root.appendChild(el('h2', '', '틀린 문제 다시 보기'));
        wrong.forEach(function (q) { root.appendChild(review(q)); });
      }
    }
  }
  function review(q, picked) {
    var box = el('article', 'question review');
    box.append(el('p', 'q-meta', q.subjectName + ' · ' + q.topicName), el('h3', 'q-text', q.q));
    box.appendChild(solution(q, '정답 ' + q.choices[q.answer] + (picked === undefined ? '' : picked === null ? ' (답을 고르지 않음)' : ' (고른 답 ' + q.choices[picked] + ')'), false));
    var row = el('div', 'actions'); row.appendChild(link('btn', q.topicName + ' 연습하기', '/practice/' + q.topic)); box.appendChild(row);
    return box;
  }
  function focusTop(root) { root.scrollIntoView({ block: 'start' }); }

  // ---------- 단원 연습 (끝없이) ----------
  function mountPractice(root) {
    var ids = B.idsOf({ topic: root.dataset.topic }), queue = [], right = 0, total = 0;
    var score = el('p', 'score', '풀면 바로 채점하고 풀이를 보여 줍니다.'), slot = el('div');
    root.textContent = ''; root.append(score, slot);
    next();
    function next() {
      if (!queue.length) queue = ids.slice().sort(function () { return Math.random() - 0.5; });
      show(B.build(queue.shift(), newSeed()));
    }
    function show(q) {
      slot.textContent = '';
      slot.appendChild(card(q, {
        onAnswer: function (ok) { total++; if (ok) right++; if (total === 1) track('practice'); score.textContent = total + '문제 중 ' + right + '문제 정답'; },
        actions: function () {
          var out = [button('btn primary', '다음 문제', next)];
          if (q.kind === 'calc') out.push(button('btn', '숫자만 바꿔 다시', function () {
            var n; do n = B.build(q.id, newSeed()); while (n.q === q.q);
            show(n);
          }));
          return out;
        }
      }));
    }
  }

  // ---------- 오답노트 ----------
  function mountWrong(root) {
    render();
    // 체험판처럼 화면이 한 페이지에 모여 있을 때, 다시 열면 새로 그립니다.
    root.addEventListener('refresh', render);
    function render() {
      var list = load().wrong;
      root.textContent = '';
      if (!list.length) {
        root.append(el('p', 'empty', '틀린 문제가 아직 없습니다. 틀린 문제는 여기에 저절로 모이고, 다시 맞히면 사라집니다.'), link('btn primary', '오늘의 5문제 풀기', '/today'));
        return;
      }
      root.append(el('p', 'score', '다시 풀 문제 ' + list.length + '개. 계산문제는 숫자가 바뀌어 나옵니다.'));
      var slot = el('div'); root.appendChild(slot);
      show(list[0]);
      function show(w) {
        var q = B.build(w.id, newSeed());
        slot.textContent = '';
        slot.appendChild(card(q, { actions: function (ok) { return [button('btn primary', ok ? '다음 오답' : '계속하기', function () {
          var l = load().wrong;
          // 방금 또 틀린 문제는 맨 뒤로 보냅니다.
          if (!ok && l.length > 1) { l.push(l.shift()); save(); }
          render(); focusTop(root);
        })]; } }));
      }
    }
  }

  // ---------- 모의고사 ----------
  function examMs(e) { return B.EXAMS[e.kind].minutes * 60000; }
  function mountExam(root) {
    var tick = null, d = load();
    var e = d.exam, kind = e && B.EXAMS[e.kind];
    if (kind && Array.isArray(e.a) && e.a.length === kind.count && Date.now() - e.at < examMs(e)) run(e); else intro();

    function intro() {
      root.textContent = '';
      root.append(el('p', '', '실전 모의고사는 실제 필기시험처럼 60문항을 60분 동안 풉니다. 시간이 없으면 20문항만 풀어 보세요. 둘 다 100점 만점에 60점 이상이면 합격선입니다.'));
      var row = el('div', 'actions');
      Object.keys(B.EXAMS).forEach(function (kind) {
        var x = B.EXAMS[kind];
        row.appendChild(button(kind === 'full' ? 'btn primary' : 'btn', x.name + ' ' + x.count + '문항, ' + x.minutes + '분', function () {
          var e = { kind: kind, seed: newSeed(), at: Date.now(), a: new Array(x.count).fill(null) };
          load().exam = e; save(); track('exam_start'); run(e); focusTop(root);
        }));
      });
      root.appendChild(row);
    }
    function run(e) {
      var set = B.exam(e.seed, e.kind), at = 0, asked = false;
      root.textContent = '';
      var clock = el('p', 'clock'), nav = el('div', 'nums'), slot = el('div'), foot = el('div', 'actions'), note = el('p', 'score');
      note.setAttribute('role', 'status');
      root.append(clock, slot, foot, note, nav); // 번호판은 60칸이라 휴대폰에서 문제를 가리지 않게 아래에 둡니다
      set.forEach(function (_, i) { nav.appendChild(button('num', String(i + 1), function () { show(i); })); });
      foot.append(button('btn', '이전', function () { show(Math.max(0, at - 1)); }), button('btn primary', '다음', function () { show(Math.min(set.length - 1, at + 1)); }), button('btn', '채점하기', submit));
      show(Math.max(0, e.a.indexOf(null))); time(); tick = setInterval(time, 500); // 이어서 풀 때는 안 푼 문제부터

      function time() {
        var ms = Math.max(0, e.at + examMs(e) - Date.now());
        clock.textContent = '남은 시간 ' + Math.floor(ms / 60000) + '분 ' + String(Math.floor(ms / 1000) % 60).padStart(2, '0') + '초';
        if (!ms) finish();
      }
      function show(i) {
        at = i; asked = false; note.textContent = '';
        var q = set[i], art = el('article', 'question'), list = el('div', 'choices');
        art.append(el('p', 'q-meta', (i + 1) + '번 · ' + q.subjectName), el('h2', 'q-text', q.q), list);
        q.choices.forEach(function (c, j) {
          var b = button('choice', '', function () { art.choose(j); });
          b.append(el('span', 'no', String(j + 1)), el('span', 'label', c));
          list.appendChild(b);
        });
        art.choose = function (j) { e.a[i] = j; save(); paint(); };
        function paint() { Array.prototype.forEach.call(list.children, function (b, j) { b.setAttribute('aria-pressed', String(e.a[i] === j)); }); marks(); }
        slot.textContent = ''; slot.appendChild(art); paint();
      }
      function marks() {
        Array.prototype.forEach.call(nav.children, function (b, j) { b.className = 'num' + (e.a[j] !== null ? ' filled' : '') + (j === at ? ' now' : ''); b.setAttribute('aria-label', (j + 1) + '번' + (e.a[j] !== null ? ' 답함' : ' 안 풂')); });
      }
      function submit() {
        var left = e.a.filter(function (x) { return x === null; }).length;
        if (left && !asked) { asked = true; note.textContent = '아직 ' + left + '문제가 남았습니다. 그래도 채점하려면 한 번 더 누르세요.'; return; }
        finish();
      }
      function finish() {
        clearInterval(tick); load().exam = null;
        var by = {}, right = 0;
        set.forEach(function (q, i) {
          var ok = e.a[i] === q.answer, s = by[q.subject] || (by[q.subject] = { name: q.subjectName, c: 0, t: 0 });
          s.t++; if (ok) { s.c++; right++; }
          record(q, ok);
        });
        save(); track('exam_done');
        var need = Math.ceil(set.length * 0.6), score = Math.floor(right / set.length * 100);
        root.textContent = '';
        var box = el('div', 'result');
        box.append(el('p', 'big', score + '점'), el('p', '', set.length + '문제 중 ' + right + '문제를 맞혔습니다. ' + (right >= need ? '합격선 60점을 넘었습니다.' : '합격선까지 ' + (need - right) + '문제 남았습니다.')));
        Object.keys(by).forEach(function (k) {
          var s = by[k], row = el('div', 'bar'), track_ = el('span', 'bar-track'), fill = el('i'); fill.style.width = s.c / s.t * 100 + '%';
          track_.appendChild(fill); row.append(el('span', '', s.name), track_, el('span', '', s.c + ' / ' + s.t)); box.appendChild(row);
        });
        var acts = el('div', 'actions'); acts.appendChild(button('btn primary', '새 문제로 다시 보기', function () { intro(); focusTop(root); })); box.appendChild(acts);
        root.appendChild(box);
        var wrong = set.map(function (q, i) { return [q, e.a[i]]; }).filter(function (p) { return p[1] !== p[0].answer; });
        if (wrong.length) { root.appendChild(el('h2', '', '틀린 문제 ' + wrong.length + '개')); wrong.forEach(function (p) { root.appendChild(review(p[0], p[1])); }); }
        focusTop(root);
      }
    }
  }

  // ---------- 첫 화면의 내 기록 ----------
  function mountRecord(root) {
    function render() {
      var d = load(), days = streak(), topics = Object.keys(d.stats).filter(function (k) { return B.topic(k) && d.stats[k].t >= 3; });
      if (!Object.keys(d.stats).length) { root.hidden = true; return; }
      topics.sort(function (x, y) { return d.stats[x].c / d.stats[x].t - d.stats[y].c / d.stats[y].t; });
      root.hidden = false; root.textContent = '';
      var parts = [];
      if (days) parts.push(days + '일 연속');
      parts.push('다시 풀 오답 ' + d.wrong.length + '개');
      var weak = topics[0], p = el('p', '', '내 기록: ' + parts.join(', ') + '. ');
      if (weak && d.stats[weak].c / d.stats[weak].t < 0.8) p.append('가장 약한 단원은 ', link('', B.topic(weak).name, '/practice/' + weak), '입니다.');
      root.appendChild(p);
    }
    render(); root.addEventListener('refresh', render);
  }

  // ---------- 가격 의향 조사 ----------
  function mountPrice(root) {
    root.querySelectorAll('button[data-event]').forEach(function (b) {
      b.addEventListener('click', function () {
        track(b.dataset.event);
        root.querySelectorAll('button').forEach(function (x) { x.disabled = true; x.setAttribute('aria-pressed', String(x === b)); });
        root.querySelector('[role=status]').textContent = '의견 고맙습니다. 가격을 정할 때 참고하겠습니다.';
      });
    });
  }

  window.App = { track: track };
  var MOUNT = { daily: mountDaily, practice: mountPractice, wrong: mountWrong, exam: mountExam, record: mountRecord, price: mountPrice };
  countVisit();
  document.querySelectorAll('[data-view]').forEach(function (n) { MOUNT[n.dataset.view](n); });
})();
