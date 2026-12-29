const $ = i => document.getElementById(i), NAME = { waiting: '확인 기다림', live: '공개됨', hidden: '내려감' }, WHY = { copy: '베낌', adult: '선정·잔인', hate: '혐오', scam: '속임수', broken: '안 됨', other: '기타' };
let key = '';
const call = async (method, path, body) => { const r = await fetch('/api/admin' + path, { method, headers: { 'x-admin-key': key, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }); if (!r.ok) throw new Error(r.status === 401 ? '열쇠가 맞지 않아요' : '오류 ' + r.status); return r.json(); };
const el = (tag, text, props = {}) => Object.assign(document.createElement(tag), { textContent: text }, props);
async function show() {
  const { games } = await call('GET', '');
  $('list').replaceChildren(...(games.length ? games : []).map(g => {
    const box = el('section', ''), t = g.title.any || g.title.ko, code = el('textarea', '', { rows: 10, hidden: true, readOnly: true });
    const act = (name, ok) => el('button', name, { className: 'btn ' + (ok ? 'yellow' : 'line'), onclick: async () => { try { await call('POST', '/review', { id: g.id, ok }); show(); } catch (e) { alert(e.message); } } });
    const row = el('div', '', { className: 'row' });
    const open = el('a', '해 보기', { className: 'btn dark', href: '/g/' + g.id, target: '_blank' });
    row.append(...(g.status === 'hidden' ? [] : [open]), el('button', '코드 보기', { className: 'btn line', onclick: async () => { code.value = (await call('GET', '/code/' + g.id)).code; code.hidden = !code.hidden; } }), ...(g.status === 'live' && g.checked && !g.reports.length ? [] : [act('공개', true)]), ...(g.status === 'hidden' ? [] : [act('내리기', false)]));
    box.append(el('h2', t), el('p', `${NAME[g.status]} · ${g.how.any || ''} · ${g.made || '표시 없음'} · ${g.size.toLocaleString()}자 · ${g.players}명` + (g.reports.length ? ' · 신고: ' + g.reports.map(r => WHY[r.why] + ' ' + r.n).join(', ') : '')), row, code);
    return box;
  }));
  if (!games.length) $('list').append(el('p', '아직 올라온 게임이 없어요.'));
}
$('f').onsubmit = async e => { e.preventDefault(); key = $('key').value; try { await show(); $('f').hidden = true; } catch (x) { alert(x.message); } };
