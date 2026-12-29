process.env.NODE_ENV = 'test'; process.env.CLIENT_IP_HEADER = 'x-test-ip'; process.env.PICK_HASH = require('crypto').createHash('sha256').update('test-pick').digest('hex');
const test = require('node:test'), assert = require('node:assert/strict');
const { start } = require('../server/index');
const db = require('../server/db');
const W = require('../public/wrap');
let server, base;
test.before(async () => { server = await start(0); base = 'http://localhost:' + server.address().port; });
test.after(async () => { server.close(); server.closeAllConnections(); await db.close(); });

let ip = 0;
const visitor = () => {
  let cookie = ''; const net = '10.0.0.' + ++ip;
  const f = async (method, path, body, headers = {}) => {
    const r = await fetch(base + path, { method, redirect: 'manual', headers: { cookie, 'x-test-ip': net, ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, body: body && JSON.stringify(body) });
    const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0];
    const text = await r.text(); let json = {}; try { json = JSON.parse(text); } catch { /* html */ }
    return { status: r.status, headers: r.headers, text, ...json };
  };
  f.api = (m, p, b, h) => f(m, '/api' + p, b, h); return f;
};
const CODE = n => `<!DOCTYPE html><html><head></head><body><script>let n=${n}</script></body></html>`;
let n = 0;
const upload = async (v, code = CODE(++n)) => { const d = await v.api('POST', '/draft', { title: '<b>점프</b>', how: 'x', code, made: 'claude' }); assert.equal(d.status, 200, d.text); return d.id; };
const publish = async v => { const id = await upload(v); assert.equal((await v.api('POST', `/game/${id}/publish`, { agree: true })).status, 200); return id; };
const ADMIN = { 'x-admin-key': 'local-admin-key' };
const review = (id, ok) => visitor().api('POST', '/admin/review', { id, ok }, ADMIN);

test('올라온 게임은 격리된 채로만 나갑니다', async () => {
  const v = visitor(), id = await publish(v), r = await v('GET', '/raw/' + id), csp = r.headers.get('content-security-policy');
  assert.match(csp, /sandbox allow-scripts/); assert.doesNotMatch(csp, /allow-same-origin/); assert.match(csp, /default-src 'none'/); assert.match(csp, /connect-src data: blob:;/);
  const direct = await v('GET', '/raw/' + id, null, { 'sec-fetch-dest': 'document' });
  assert.equal(direct.status, 302); assert.equal(direct.headers.get('location'), '/g/' + id);
  assert.equal((await v.api('POST', `/game/${id}/play`, {}, { 'sec-fetch-site': 'cross-site' })).status, 403);
});
test('시험 중인 게임은 만든 사람만 보고, 확인 전에는 목록에 없습니다', async () => {
  const a = visitor(), b = visitor(), id = await upload(a);
  assert.equal((await a('GET', '/raw/' + id)).status, 200); assert.equal((await b('GET', '/raw/' + id)).status, 404);
  assert.equal((await b.api('POST', `/game/${id}/publish`, { agree: true })).status, 404);
  assert.equal((await a.api('POST', `/game/${id}/publish`, {})).error, 'agree');
  await a.api('POST', `/game/${id}/publish`, { agree: true });
  assert.equal((await b('GET', '/raw/' + id)).status, 200);
  assert.ok(!(await b.api('GET', '/home')).games.some(g => g.id === id));
  await review(id, true);
  assert.ok((await b.api('GET', '/home')).games.some(g => g.id === id));
  assert.equal((await b.api('GET', '/next')).id, id, '새 게임이 먼저 나와야 합니다');
  const html = (await b('GET', '/g/' + id)).text; assert.ok(!html.includes('<b>점프')); assert.ok(html.includes('&#60;b&#62;점프'));
  assert.equal((await b.api('DELETE', '/game/' + id)).status, 404); assert.equal((await a.api('DELETE', '/game/' + id)).status, 200);
});
test('신고 세 건이면 숨기고, 운영자가 확인한 게임은 신고로 내려가지 않습니다', async () => {
  const a = visitor(), id = await publish(a), same = visitor();
  for (let i = 0; i < 3; i++) await same.api('POST', `/game/${id}/report`, { why: 'copy' });
  assert.equal((await a('GET', '/raw/' + id)).status, 200);
  for (let i = 0; i < 2; i++) await visitor().api('POST', `/game/${id}/report`, { why: 'copy' });
  assert.equal((await a('GET', '/raw/' + id)).status, 404);
  await review(id, true);
  for (let i = 0; i < 4; i++) await visitor().api('POST', `/game/${id}/report`, { why: 'copy' });
  assert.equal((await a('GET', '/raw/' + id)).status, 200);
  await review(id, false); assert.equal((await a('GET', '/raw/' + id)).status, 404);
  assert.equal((await a.api('GET', '/admin')).status, 401);
});
test('점수, 순위, 도전장', async () => {
  const a = visitor(), b = visitor();
  const late = visitor(); assert.equal((await late.api('POST', '/game/ten/score', { value: 5 })).best, 5, '시작 알림이 빠져도 점수는 남아야 합니다');
  await a.api('POST', '/game/rope/play'); await b.api('POST', '/game/rope/play');
  await a.api('POST', '/game/rope/score', { value: 10 }); assert.equal((await a.api('POST', '/game/rope/score', { value: 7 })).best, 10);
  const r = await b.api('POST', '/game/rope/score', { value: 4 }); assert.deepEqual([r.rank, r.total], [2, 2]);
  assert.equal((await b.api('POST', '/game/rope/score', { value: '9' })).status, 400);
  const d = await a.api('POST', '/game/rope/duel', { name: '  수진<i> ' }), got = await b.api('GET', '/duel/' + d.id);
  assert.deepEqual([got.name, got.score, got.game], ['수진<i>', 10, 'rope']); assert.ok(!(await b('GET', '/c/' + d.id)).text.includes('<i>'));
});
test('잘못된 코드와 똑같은 게임은 받지 않습니다', async () => {
  const v = visitor();
  assert.equal((await v.api('POST', '/draft', { title: 'a', code: '안녕' })).error, 'code');
  assert.equal((await v.api('POST', '/draft', { title: ' ', code: CODE(1) })).error, 'title');
  assert.equal((await v.api('POST', '/draft', { title: 'a', code: CODE('"' + 'x'.repeat(600_000) + '"') })).error, 'big');
  const code = CODE('"같음"'), id = await upload(v, code); await v.api('POST', `/game/${id}/publish`, { agree: true });
  assert.equal((await visitor().api('POST', '/draft', { title: 'b', code: code + '\n ' })).error, 'same');
});
test('붙여 넣은 채팅에서 코드만 골라냅니다', () => {
  assert.equal(W.clean('여기요!\n```html\n<!DOCTYPE html><script>1</script>\n```\n즐기세요'), '<!DOCTYPE html><script>1</script>');
  assert.equal(W.clean(' <script>const a="```"</script> '), '<script>const a="```"</script>');
  assert.equal(W.clean('여기요\n<!DOCTYPE html><html><script>1</script></html>\n<El x/>'), '<!DOCTYPE html><html><script>1</script></html>');
  assert.match(W.wrap('<!doctype html><html><header>'), /^<!doctype html><script>/); assert.match(W.wrap('<html><head lang="x"><title>'), /^<html><head lang="x"><script>/);
});

test('주인만 게임을 고르고, 별로인 게임은 목록에서만 빠집니다', async () => {
  const v = visitor(), key = { 'x-pick-key': 'test-pick' }, ids = async () => (await v.api('GET', '/home')).games.map(g => g.id);
  assert.equal((await v.api('GET', '/picks')).status, 401); assert.equal((await v.api('POST', '/picks', { id: 'omok', v: -1 })).status, 401);
  const day = (await v.api('GET', '/home')).daily;
  for (const id of ['omok', day]) assert.equal((await v.api('POST', '/picks', { id, v: -1 }, key)).status, 200);
  assert.ok(!(await ids()).includes('omok')); assert.notEqual((await v.api('GET', '/home')).daily, day);
  assert.equal((await v('GET', '/raw/omok')).status, 200);
  await v.api('POST', '/picks', { id: 'omok', v: 1 }, key); assert.equal((await ids())[0], 'omok');
  assert.ok(Array.isArray((await v.api('GET', '/picks', null, key)).usage));
  await v.api('POST', '/picks', { id: 'omok', v: 0 }, key); assert.equal((await v.api('GET', '/picks', null, key)).picks.length, 1);
  assert.equal((await v.api('POST', '/picks', { id: 'nope', v: 1 }, key)).status, 404);
});

test('검색 로봇은 게임 이름과 목록을 글로 받고, 확인 전인 게임은 받지 않습니다', async () => {
  const v = visitor(), get = async p => (await v('GET', p)).text, id = await publish(v), map = await get('/sitemap.xml');
  assert.ok(!map.includes(id)); assert.match(await get('/g/' + id), /noindex/);
  assert.match(map, /\/g\/omok\?l=ko/); assert.match(await get('/robots.txt'), /Sitemap: /);
  assert.match(await get('/g/omok?l=ko'), /<h1>오목 한 판<\/h1>/); assert.match(await get('/?l=en'), /<li><a href="\/g\/omok">/); assert.match(await get('/g/nope'), /noindex/);
});
