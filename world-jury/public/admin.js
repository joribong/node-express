/* 운영 화면 (한국어). 열쇠는 이 탭에서만 기억합니다. */
{
  'use strict';
  const { $, el, btn, api, money, words } = WJ; WJ.setLang('ko'); WJ.label();
  let key = sessionStorage.getItem('wj.admin') || ''; const main = $('main'), urls = [];
  const headers = () => ({ 'X-Admin-Key': key });
  const when = d => (d ? new Date(d).toLocaleString('ko', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }) : '-');
  const STATE = { paid: '투표 중', delivered: '완료', refund_due: '환불 처리 중', refunded: '환불함' };
  function login(msg) {
    const f = el('form', 'form'), i = el('input', 'text'), b = el('button', 'go', '들어가기'), l = el('label', 'field'); i.type = 'password'; i.id = 'key'; i.autocomplete = 'current-password'; l.append(el('span', '', '운영자 열쇠'), i);
    f.onsubmit = e => { e.preventDefault(); key = i.value; load(); }; f.append(el('h1', '', '운영 화면'), l, el('p', 'warn', msg || ''), b); main.replaceChildren(f);
  }
  async function image(id, side) { const im = el('img'); im.alt = side ? 'B' : 'A'; const r = await fetch(`/p/${id}/${side}.jpg`, { headers: headers() }); if (r.ok) { const u = URL.createObjectURL(await r.blob()); urls.push(u); im.src = u; } return im; }
  async function load() {
    let d; try { d = await api('/admin', { headers: headers() }); } catch (e) { return login(key && (e.code === 'admin' ? '열쇠가 맞지 않습니다.' : WJ.oops(e))); }
    try { sessionStorage.setItem('wj.admin', key); } catch {}
    urls.splice(0).forEach(u => URL.revokeObjectURL(u));
    const table = (head, rows) => { const w = el('div', 'report'), t = el('table'), h = el('tr'); head.forEach(x => h.append(el('th', '', x))); t.append(h); rows.forEach(r => { const tr = el('tr'); r.forEach(x => { const td = el('td'); td.append(x); tr.append(td); }); t.append(tr); }); w.append(t); return w; };
    const a = el('section', 'form'), b = el('section', 'form'), c = el('section', 'form');
    a.append(el('h1', '', '운영 화면'));
    if (!d.ipOk) a.append(el('p', 'warn', '방문자 주소를 받지 못하고 있습니다. CLIENT_IP_HEADER 설정을 확인하세요. 지금은 질문마다 표가 몇 개만 집계됩니다.'));
    if (!d.payments) a.append(el('p', 'warn', '결제가 꺼져 있습니다. Polar 설정값을 넣으면 켜집니다.'));
    if (d.sandbox) a.append(el('p', 'warn', '시험 결제 상태입니다. 실제 돈이 들어오지 않습니다. 연습이 끝나면 POLAR_ENV를 production으로 바꾸고 실제 Polar의 값을 넣으세요.'));
    a.append(table(['지금 상태', ''], [
      ['다음 날 다시 투표한 사람', d.cohort ? Math.round(d.back / d.cohort * 100) + '% (' + d.back + '/' + d.cohort + '명)' : '아직 없음'],
      ['최근 하루 투표', d.votes_day + '표'], ['최근 7일 투표', d.votes_week + '표'], ['최근 7일 공유 링크로 온 투표', d.links_week + '표'], ['최근 7일 새 투표자', d.people_week + '명'],
      ['7일 동안 5번 이상 투표한 사람', d.capacity.people + '명 (100명부터 9달러, 400명부터 29달러 상품이 열립니다)'], ['아직 채워야 할 유료 표', d.capacity.due + '표'],
      ['최근 30일 매출 (수수료 빼기 전)', money(d.money) + ', ' + d.orders + '건'], ['서버가 본 내 접속 주소', d.yourIp]]));
    // 어디에서 온 사람이 실제로 투표하고 다시 오는지. 글을 올릴 때 주소 끝에 ?from=reddit 처럼 적으면 여기에 나뉘어 나옵니다.
    const f = d.funnel, FROM = { friend: '친구가 보낸 링크', search: '검색', kakao: '카카오', instagram: '인스타그램', facebook: '페이스북', threads: '스레드', x: 'X', reddit: '레딧', youtube: '유튜브', tiktok: '틱톡', hackernews: '해커뉴스', geeknews: '긱뉴스', other: '그 밖의 사이트', direct: '주소를 바로 엶, 알 수 없음' };
    a.append(el('h2', '', '최근 30일, 어디에서 왔나'), f.sources.length ? table(['온 곳', '들어온 횟수', '투표한 사람', '5표 이상', '다른 날 또 투표'], f.sources.map(s => [FROM[s.source], s.in + '번', s.one + '명', s.five + '명', s.again + '명'])) : el('p', 'note', '아직 없습니다.'),
      el('p', 'note', `공유 단추를 누른 방문 ${f.steps.share}번 · 성격 재판을 연 방문 ${f.steps.trial}번, 판결까지 본 방문 ${f.steps.verdict}번. 내가 들어온 것도 함께 셉니다.`));
    if (f.countries.length) a.append(el('p', 'note', '투표한 사람의 나라: ' + f.countries.map(c => WJ.land(c.country) + ' ' + c.n + '명').join(', ')));
    b.append(el('h2', '', '확인할 사진 ' + d.queue.length + '건'), el('p', 'note', '얼굴이 나온 미성년자, 노출, 폭력, 다른 사람의 상표나 사진을 훔쳐 쓴 것은 거절하세요. 거절하면 사진이 지워지고, 유료 질문은 전액 환불됩니다.'));
    d.queue.forEach(q => {
      const post = el('article', 'post'), duo = el('div', 'stage flat'), pair = el('div', 'pair'), r = el('div', 'btns');
      [0, 1].forEach(async s => { const p = el('div', 'pick ' + 'ab'[s]), x = el('span', 'art'), k = el('span', 'cap'); k.append(el('b', 'letter', 'AB'[s])); p.append(x, k); pair.append(p); x.append(await image(q.id, s)); });
      duo.append(pair);
      const act = ok => async e => { [...r.children].forEach(x => { x.disabled = true; }); try { await api('/admin/review', { headers: headers(), body: { id: q.id, ok } }); load(); } catch (x) { e.target.textContent = WJ.oops(x); } };
      const no = btn('sub', '거절', e => { if (!no.dataset.sure) { no.dataset.sure = 1; no.textContent = q.kind === 'paid' ? '한 번 더 누르면 거절하고 환불' : '한 번 더 누르면 거절'; } else act(false)(e); });
      r.append(btn('go', '승인', act(true)), no); post.append(el('p', 'state', (q.kind === 'paid' ? '유료' : '무료') + ' · ' + words().cats[q.cat] + ' · ' + when(q.created_at) + (q.reports ? ' · 신고 ' + q.reports + '건' : '')), duo, r); b.append(post);
    });
    // AI 질문 만들기: 이번 달 비용과, 내 사진이 들어 있거나 신고된 묶음
    const m = d.maker, k = el('section', 'form'), usd = n => '$' + (n / 1e6).toFixed(3);
    k.append(el('h2', '', '방문자가 만든 질문 묶음 ' + m.queue.length + '건'), table(['AI 만들기 ' + (m.on ? '켜짐' : '꺼짐'), ''], [['글을 쓰는 AI', m.model], ['이번 달에 만든 묶음', m.made + '개'], ['이번 달 AI 비용 (어림)', usd(m.total)], ['그중 무료로 쓴 비용 / 한도', usd(m.spent) + ' / $' + m.budget]]));
    if (!m.on) k.append(el('p', 'note', 'Render의 Environment에 ANTHROPIC_API_KEY를 넣으면 켜집니다.'));
    if (m.lastError) k.append(el('p', 'warn', '마지막 AI 오류 (' + when(m.lastError.at) + '): ' + m.lastError.text));
    m.queue.forEach(s => {
      const post = el('article', 'post'), r = el('div', 'btns'), own = el('div', 'btns'), act = how => async e => { [...r.children].forEach(x => { x.disabled = true; }); try { await api('/admin/set', { headers: headers(), body: { id: s.id, ...how } }); load(); } catch (x) { e.target.textContent = WJ.oops(x); } };
      [...new Set(s.q.flatMap(q => [q.a.photo, q.b.photo]))].filter(x => /^own\d$/.test(x)).forEach(async x => { const res = await fetch('/make/own/' + s.id + '/' + x[3] + '.jpg', { headers: headers() }); if (!res.ok) return; const u = URL.createObjectURL(await res.blob()), im = el('img'); urls.push(u); im.src = u; im.alt = x; im.width = 160; own.append(im); });
      r.append(btn('go', s.share === 'ask' ? '승인하고 인기 순위에 공개' : '승인', act({ ok: true }))); if (s.share === 'ask' || (s.status === 'hidden' && s.share === 'yes')) r.append(btn('sub', '링크로만 허용', act({ linkOnly: true }))); r.append(btn('sub', '거절하고 닫기', act({ ok: false })));
      post.append(el('p', 'state', [s.status === 'hidden' ? '신고로 숨김' : s.share === 'ask' ? '공개 신청' : '링크 열기', s.hand ? '직접 씀' : 'AI로 만듦', s.lang].join(' · ')), el('p', 'state', s.title + ' · ' + when(s.created_at) + (s.reports ? ' · 신고 ' + s.reports + '건' : '')), ...s.q.map(q => el('p', 'note', q.text + ' (' + q.a.label + ' / ' + q.b.label + ')')), own, r); k.append(post);
    });
    const rm = d.room;
    c.append(el('h2', '', '모임용 실시간 방'), table(['최근 7일, 이용권 ' + (rm.open ? '판매 중' : '판매 꺼짐'), ''], [['만든 방', rm.rooms + '개'], ['세 명 이상 들어온 방', rm.used + '개'], ['자리가 모자랐던 방', rm.full_ + '개'], ['이용권을 산 방', rm.paid + '개']]));
    c.append(el('h2', '', '주문'));
    c.append(d.orders_.length ? table(['상품', '상태', '표', '기한', '보고서'], d.orders_.map(o => { const l = el('a', '', '열기'); l.href = o.plan === 'more' ? '/make' : o.plan === 'room' ? '/room/' + o.room : '/r/' + o.key; const note = o.note ? ' (' + o.note + (o.status === 'refund_due' && o.refund_tries >= 5 ? '. 자동 환불 실패, Polar에서 직접 환불하세요' : '') + ')' : ''; return [(o.plan === 'more' ? 'AI 추가 횟수' : o.plan === 'room' ? '모임용 방 이용권' : words()['p_' + o.plan]) + ' ' + money(o.price), STATE[o.status] + note, o.got + '/' + (o.target || '-'), when(o.deliver_by), l]; })) : el('p', '', '아직 주문이 없습니다.'));
    main.replaceChildren(a, b, k, c);
  }
  key ? load() : login();
}
