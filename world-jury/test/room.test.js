// 모임용 실시간 방 시험. Polar는 같은 형식으로 답하는 가짜 서버로 대신합니다.
const http = require('node:http');
const crypto = require('node:crypto');
const test = require('node:test');
const assert = require('node:assert/strict');

const SECRET = 'polar_whs_' + crypto.randomBytes(12).toString('hex');
Object.assign(process.env, { NODE_ENV: 'test', DATABASE_URL: process.env.TEST_DATABASE_URL || '', SECRET: 'x'.repeat(40), ADMIN_KEY: 'admin-key-for-tests', CLIENT_IP_HEADER: 'x-test-ip', POLAR_TOKEN: 'tok', POLAR_WEBHOOK_SECRET: SECRET, POLAR_PRODUCT_ROOM: 'prod_room', ROOM_FREE_PEOPLE: '10' });
let base, server, fake, db, asked = [], seq = 0;
class Person {
  constructor(ip = '10.3.0.1') { this.ip = ip; this.cookie = ''; } // 모두 같은 주소: 한 사무실에서 함께 쓰는 상황
  async go(path, body, method, headers = {}) {
    const res = await fetch(base + path, { redirect: 'manual', method: method || (body ? 'POST' : 'GET'), headers: { 'x-country': 'KR', 'x-test-ip': this.ip, cookie: this.cookie, ...(body && { 'content-type': 'application/json' }), ...headers }, body: body && JSON.stringify(body) });
    const c = res.headers.get('set-cookie'); if (c) this.cookie = c.split(';')[0];
    const type = res.headers.get('content-type') || '';
    return { status: res.status, headers: res.headers, body: type.includes('json') ? await res.json() : await res.text() };
  }
  room(code, what, body = {}) { return this.go('/api/room/' + code + (what ? '/' + what : ''), what ? body : undefined); }
  async open(deck = 'mix') { const r = await this.go('/api/room', { deck }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.code; }
  async step(code) { const s = (await this.room(code)).body; return (await this.room(code, 'go', { phase: s.phase, at: s.at, game: s.game })).body; }
  async pick(code, side) { const s = (await this.room(code)).body; return this.room(code, 'pick', { game: s.game, at: s.at, side }); }
}
const joinMany = (code, n) => Promise.all(Array.from({ length: n }, async () => { const p = new Person(); p.last = await p.room(code, 'join', { name: '손님' + ++seq }); return p; }));
const event = (type, data) => {
  const id = 'evt_' + crypto.randomUUID(), at = Math.floor(Date.now() / 1000), body = JSON.stringify({ type, data });
  return fetch(base + '/webhooks/polar', { method: 'POST', headers: { 'webhook-id': id, 'webhook-timestamp': String(at), 'webhook-signature': 'v1,' + crypto.createHmac('sha256', SECRET).update(id + '.' + at + '.' + body).digest('base64') }, body });
};
const paid = (order, over) => ({ id: 'po_' + order, product_id: 'prod_room', net_amount: 1200, metadata: { order }, ...over });
const buy = async (host, code) => { asked = []; const r = await host.room(code, 'buy'); assert.equal(r.status, 200, JSON.stringify(r.body)); return asked[0].body.metadata.order; };
const row = async code => (await db.q('select * from rooms where code = $1', [code]))[0];

test.before(async () => {
  fake = http.createServer(async (req, res) => { let s = ''; for await (const c of req) s += c; asked.push({ url: req.url, body: JSON.parse(s) }); res.writeHead(201, { 'content-type': 'application/json' }); res.end(JSON.stringify({ id: 'x', url: 'https://polar.example/checkout/1' })); });
  await new Promise(ok => fake.listen(0, ok)); require('../server/config').polar.api = 'http://127.0.0.1:' + fake.address().port;
  db = require('../server/db');
  if (process.env.TEST_DATABASE_URL) { assert.match(process.env.TEST_DATABASE_URL, /test/); await db.q('drop schema public cascade'); await db.q('create schema public'); }
  server = await require('../server').start(0); base = 'http://127.0.0.1:' + server.address().port;
});
test.after(async () => { require('../server/room').hangUp(); server.closeAllConnections(); server.close(); fake.close(); await db.close(); });

test('한 판: 결과가 열리기 전에는 답을 숨기고, 끝나면 닮은 사람을 알려 줌', async () => {
  const host = new Person(), code = await host.open('food'), [a, b, c] = await joinMany(code, 3);
  let s = (await a.room(code)).body; assert.equal(s.phase, 'lobby'); assert.equal(s.people, 3); for (const k of ['key', 'names', 'q', 'missed']) assert.ok(!(k in s), k);
  s = (await host.room(code)).body; assert.equal(s.names.length, 3); assert.ok(s.key); assert.doesNotMatch(JSON.stringify(s), /[0-9a-f]{8}-[0-9a-f]{4}-/, '사람 번호는 보내지 않음');
  assert.equal((await a.room(code, 'go', { phase: 'lobby', at: 0, game: 1 })).status, 403);
  const plan = [[0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 1, 0]];
  s = await host.step(code); assert.equal(s.phase, 'ask');
  for (let i = 0; i < s.of; i++) {
    const p = plan[i] || [0, 0, 1];
    assert.equal((await a.pick(code, 1)).status, 200); for (const [k, x] of [a, b, c].entries()) assert.equal((await x.pick(code, p[k])).status, 200);
    const mid = (await host.room(code)).body; assert.equal(mid.answered, 3); assert.ok(!('result' in mid)); assert.ok(!('result' in (await a.room(code)).body)); assert.equal((await a.room(code)).body.me.pick, p[0], '바꾼 답이 남음');
    s = await host.step(code); assert.deepEqual(s.result, [p.filter(x => !x).length, p.filter(x => x).length]); assert.equal((await a.pick(code, 1)).body.error, 'late');
    s = await host.step(code);
  }
  assert.equal(s.phase, 'end'); assert.equal(s.list.length, 10); assert.equal(s.best.same, 9); assert.equal(s.best.of, 10);
  s = (await a.room(code)).body; assert.equal(s.me.near.same, 9); assert.equal(s.me.far.same, 1); assert.ok(!('names' in s));
  s = (await host.room(code, 'deck', { deck: 's.island' })).body; assert.deepEqual([s.phase, s.game, s.of, s.people], ['lobby', 2, 5, 3]);
});
test('두 번 눌러도 한 단계만 가고, 화면이 옛 단계를 보고 있으면 움직이지 않음', async () => {
  const host = new Person(), code = await host.open(); await joinMany(code, 1); const go = () => host.room(code, 'go', { phase: 'lobby', at: 0, game: 1 });
  await Promise.all([go(), go(), go()]); const s = (await host.room(code)).body; assert.deepEqual([s.phase, s.at], ['ask', 0]);
});
test('무료는 10명까지, 동시에 들어와도 넘지 않고, 내보내면 자리가 남', async () => {
  const host = new Person(), code = await host.open(), all = await joinMany(code, 14), inside = all.filter(p => p.last.status === 200), out = all.filter(p => p.last.status !== 200);
  assert.equal(inside.length, 10); assert.ok(out.every(p => p.last.body.error === 'full')); let s = (await host.room(code)).body; assert.equal(s.missed, 4); assert.equal(s.people, 10);
  assert.equal((await inside[0].room(code, 'join', { name: '새 이름' })).status, 200, '이미 들어온 사람은 이름만 바뀜');
  assert.equal((await inside[1].room(code, 'kick', { no: 1 })).status, 403); await host.room(code, 'kick', { no: s.names.at(-1).no });
  s = (await host.room(code)).body; assert.equal(s.people, 9); const results = await Promise.all(inside.map(p => p.room(code, 'join', { name: '다시' }))); assert.deepEqual(results.filter(r => r.status !== 200).map(r => r.body.error), ['removed']);
  assert.equal((await out[0].room(code, 'join', { name: '이제' })).status, 200);
});
test('이용권: 결제가 확인되면 100명, 연습은 시간을 쓰지 않고, 10명을 넘겨 시작하면 24시간', async () => {
  const host = new Person(), code = await host.open(); await joinMany(code, 10);
  assert.equal((await new Person().room(code, 'buy')).status, 403); const order = await buy(host, code); assert.deepEqual(asked[0].body.products, ['prod_room']); assert.ok(asked[0].body.success_url.endsWith('/room/' + code + '?paid=1'));
  assert.equal((await new Person().room(code, 'join', { name: '밖' })).body.error, 'full', '결제 전에는 그대로');
  await event('order.paid', paid(order)); let r = await row(code); assert.equal(r.cap, 100); assert.ok(r.closes_at - Date.now() > 89 * 86400e3);
  await host.step(code); assert.equal((await row(code)).started_at, null); await host.room(code, 'deck', { deck: 'mix' });
  assert.ok((await joinMany(code, 90)).every(p => p.last.status === 200)); assert.equal((await new Person().room(code, 'join', { name: '101' })).body.error, 'full');
  await host.step(code); r = await row(code); assert.ok(r.started_at); const left = r.closes_at - Date.now(); assert.ok(left > 23.9 * 3600e3 && left <= 24 * 3600e3);
  assert.equal((await host.room(code, 'buy')).body.error, 'have');
  await event('order.refunded', paid(order, { refunded_amount: 1200 })); r = await row(code); assert.equal(r.paid, false); assert.equal(r.cap, 10);
  const dash = await new Person().go('/api/admin', undefined, 'GET', { 'x-admin-key': 'admin-key-for-tests' }); assert.equal(dash.status, 200); assert.ok(dash.body.room.rooms >= 1); assert.equal(dash.body.orders_[0].plan, 'room');
});
test('금액이 다르거나, 두 번 샀거나, 방이 사라졌으면 돌려줌', async () => {
  const host = new Person('10.3.1.1'), code = await host.open(), state = async o => (await db.q('select status from orders where id = $1', [o]))[0].status;
  const low = await buy(host, code); await event('order.paid', paid(low, { net_amount: 100 })); assert.equal(await state(low), 'refund_due'); assert.equal((await row(code)).cap, 10);
  const one = await buy(host, code), two = await buy(host, code); await event('order.paid', paid(one)); await event('order.paid', paid(two)); assert.equal(await state(one), 'delivered'); assert.equal(await state(two), 'refund_due');
  const other = await host.open(), lost = await buy(host, other); await db.q('delete from rooms where code = $1', [other]); await event('order.paid', paid(lost)); assert.equal(await state(lost), 'refund_due');
  asked = []; await require('../server/store').sweep(); assert.equal(asked.filter(x => x.url === '/v1/refunds/').length, 3);
  assert.equal((await new Person().go('/api/r/' + (await db.q('select key from orders where id = $1', [one]))[0].key)).status, 404);
});
test('상품을 넣지 않으면 가격이 보이지 않고 살 수 없음', async () => {
  const pass = require('../server/config').room.pass, was = pass.product, host = new Person('10.3.1.2'); pass.product = '';
  try { const code = await host.open(); assert.equal((await host.go('/api/room')).body.pass, null); assert.equal((await host.room(code)).body.pass, null); assert.equal((await host.room(code, 'buy')).body.error, 'shut'); } finally { pass.product = was; }
});
test('실시간 연결: 바뀌면 화면마다 자기 상태가 옴', async () => {
  const host = new Person(), code = await host.open(), [a] = await joinMany(code, 1), stop = new AbortController(), got = [];
  const res = await fetch(base + '/api/room/' + code + '/live', { headers: { cookie: a.cookie, 'x-test-ip': a.ip }, signal: stop.signal }); assert.match(res.headers.get('content-type'), /event-stream/);
  (async () => { let s = ''; for await (const c of res.body) { s += Buffer.from(c).toString(); const parts = s.split('\n\n'); s = parts.pop(); parts.filter(x => x.startsWith('data: ')).forEach(x => got.push(JSON.parse(x.slice(6)))); } })().catch(() => {});
  const until = async f => { for (let i = 0; i < 40 && !got.some(f); i++) await new Promise(ok => setTimeout(ok, 50)); assert.ok(got.some(f), JSON.stringify(got.at(-1))); };
  await until(s => s.phase === 'lobby' && s.me); await host.step(code); await until(s => s.phase === 'ask'); await a.pick(code, 1); await until(s => s.answered === 1 && s.me.pick === 1); assert.ok(got.every(s => !s.key)); stop.abort();
});
test('진행 열쇠, 없는 방, 닫힌 방, 지우기', async () => {
  const host = new Person(), code = await host.open(), other = new Person(), key = (await host.room(code)).body.key;
  assert.equal((await other.room(code, 'host', { key: 'x' })).status, 403); assert.equal((await other.room(code, 'host', { key })).body.host, true); assert.equal((await other.room(code.toLowerCase())).body.host, true);
  for (const name of ['', '  ', 'ㄱ'.repeat(21), null]) assert.equal((await other.room(code, 'join', { name })).body.error, 'name');
  for (const deck of ['none', 's.none', 'm.none', '__proto__', undefined]) assert.equal((await host.go('/api/room', { deck })).body.error, 'deck');
  await db.q(`update rooms set closes_at = now() - interval '1 minute' where code = $1`, [code]); assert.equal((await other.room(code)).body.phase, 'closed'); assert.equal((await other.room(code, 'join', { name: '늦음' })).body.error, 'closed'); assert.equal((await host.room(code, 'go', { phase: 'lobby', at: 0, game: 1 })).body.error, 'closed');
  await db.q(`update rooms set closes_at = now() - interval '8 days' where code = $1`, [code]); await require('../server/room').tidy(); assert.equal(await row(code), undefined);
  const spy = new Person('66.6.6.6'); let last; for (let i = 0; i < 41; i++) last = await spy.room('ABCDE' + 'FGHJ'[i % 4]); assert.equal(last.status, 429, '없는 방 번호를 자꾸 넣어 보면 막힘');
  const mine = await host.open(); await host.go('/api/me', undefined, 'DELETE'); assert.equal(await row(mine), undefined, '내 기록을 지우면 무료 방도 사라짐');
});
test('내가 만든 질문은 확인을 거친 내 것만 쓸 수 있음', async () => {
  const host = new Person(), q = Array.from({ length: 5 }, (_, i) => ({ text: i + 1 + '번 질문', a: { photo: 'lion', label: '사자' }, b: { photo: i ? 'panda' : 'lion', label: '판다' } }));
  const { id } = (await host.go('/api/make/send', { lang: 'ko', title: '우리 팀 이야기', q, picks: [0, 0, 0, 0, 0] })).body;
  assert.equal((await host.go('/api/room', { deck: 'm.' + id })).body.error, 'deck'); await new Person().go('/api/admin/set', { id, ok: true }, undefined, { 'x-admin-key': 'admin-key-for-tests' });
  assert.equal((await host.go('/api/room')).body.sets[0].title, '우리 팀 이야기'); assert.equal((await new Person().go('/api/room', { deck: 'm.' + id })).body.error, 'deck');
  const code = await host.open('m.' + id); await joinMany(code, 1); const s = await host.step(code); assert.equal(s.q.text, '1번 질문'); assert.deepEqual(s.q.sides, ['/make/p/lion.jpg', '/make/p/lion.jpg']); assert.equal(s.q.same, true);
});
test('화면: 13개 언어의 문구가 빠짐없고, 방 주소는 검색에 나오지 않음', async () => {
  const { ROOM } = require('../public/room-words'), { WORDS } = require('../public/words'), holes = s => (s.match(/\{\w+\}/g) || []).sort().join();
  assert.deepEqual(Object.keys(ROOM.guest).sort(), Object.keys(WORDS).sort());
  for (const [l, w] of Object.entries(ROOM.guest)) for (const [k, v] of Object.entries(ROOM.guest.en)) assert.equal(holes(w[k] || '{빠짐}'), holes(v), l + '.' + k);
  const flat = o => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? flat(v) : [k + holes(v)])); assert.deepEqual(flat(ROOM.host.ko), flat(ROOM.host.en));
  const p = new Person(), code = await p.open(); assert.match((await p.go('/room?l=ko')).body, /<title>모임용 실시간 방/); assert.doesNotMatch((await p.go('/room')).body, /noindex/); assert.match((await p.go('/room/' + code)).body, /noindex/);
  assert.match((await p.go('/room/' + code + '/qr.svg')).body, /<svg/); assert.equal((await p.go('/room/bad/qr.svg')).status, 404);
});
