// 서버를 빈 포트에 잠깐 띄워 실제로 접속해 봅니다.
var test = require('node:test');
var assert = require('node:assert');
var app = require('../app');
var bank = require('../public/js/question-bank');

var server, base;
test.before(() => new Promise(done => { server = app.listen(0, () => { base = 'http://127.0.0.1:' + server.address().port; done(); }); }));
test.after(() => server.close());

test('모든 페이지가 열리고 제목과 설명이 있음', async () => {
  var urls = ['/', '/today', '/practice', '/simulator', '/exam', '/wrong', '/pass', '/contact', '/privacy'].concat(bank.TOPICS.map(t => '/practice/' + t.id));
  var titles = new Set();
  for (var u of urls) {
    var r = await fetch(base + u), html = await r.text();
    assert.strictEqual(r.status, 200, u);
    assert.match(html, /<meta name="description" content="[^"]{10,}/, u);
    titles.add(html.match(/<title>(.*?)<\/title>/)[1]);
  }
  assert.strictEqual(titles.size, urls.length, '제목이 겹치는 페이지가 있습니다');
});

test('없는 주소는 404이고 검색엔진에 올리지 않음', async () => {
  for (var u of ['/none', '/practice/none', '/practice/constructor']) {
    var r = await fetch(base + u);
    assert.strictEqual(r.status, 404, u);
    assert.match(await r.text(), /noindex/);
  }
});

test('sitemap에 모든 단원이 있음', async () => {
  var xml = await (await fetch(base + '/sitemap.xml')).text();
  bank.TOPICS.forEach(t => assert.ok(xml.includes('/practice/' + t.id + '<'), t.id));
});

test('이벤트는 정해진 이름만 받음', async () => {
  var send = body => fetch(base + '/api/event', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body });
  assert.strictEqual((await send('{"name":"share"}')).status, 204);
  assert.strictEqual((await send('{"name":"hack"}')).status, 400);
  assert.strictEqual((await send('{broken')).status, 400);
});

test('광고 코드는 ADSENSE_CLIENT를 넣었을 때만 나감', async () => {
  assert.ok(!(await (await fetch(base + '/')).text()).includes('googlesyndication'));
  assert.strictEqual((await fetch(base + '/ads.txt')).status, 404);
  process.env.ADSENSE_CLIENT = 'ca-pub-1234567890';
  try {
    assert.ok((await (await fetch(base + '/')).text()).includes('client=ca-pub-1234567890'));
    assert.match(await (await fetch(base + '/ads.txt')).text(), /pub-1234567890/);
  } finally { delete process.env.ADSENSE_CLIENT; }
});

test('문제 오류 신고는 있는 문제 번호만 받음', async () => {
  var send = body => fetch(base + '/api/report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  assert.strictEqual((await send({ id: bank.IDS[0], seed: 7 })).status, 204);
  for (var bad of [{ id: 'none', seed: 7 }, { id: bank.IDS[0], seed: -1 }, { id: bank.IDS[0], seed: 'x' }, {}]) assert.strictEqual((await send(bad)).status, 400);
});

test('연락 메일은 CONTACT_EMAIL이 메일 모양일 때만 나감', async () => {
  var get = async () => (await fetch(base + '/contact')).text();
  assert.ok(!(await get()).includes('mailto:'));
  try {
    process.env.CONTACT_EMAIL = 'help@example.com';
    assert.ok((await get()).includes('href="mailto:help@example.com"'));
    process.env.CONTACT_EMAIL = '아직 안 정함';
    assert.ok(!(await get()).includes('mailto:'));
  } finally { delete process.env.CONTACT_EMAIL; }
});

test('로그에서 날짜별 방문과 신고를 셈', () => {
  var out = require('../scripts/count-events')([
    'x EVENT {"name":"visit_new","at":"2026-12-27T14:59:00.000Z"}',
    'x EVENT {"name":"visit_new","at":"2026-12-27T15:00:00.000Z"}',
    'EVENT {"name":"visit_new","at":"2026-12-27T16:00:00.000Z"}', 'EVENT {깨진 줄', 'GET / 200',
    'REPORT {"id":"ohm-i","seed":7,"at":"2026-12-27T16:00:00.000Z"}'].join('\n'));
  assert.deepStrictEqual(out, { days: { '2026-12-27': { visit_new: 1 }, '2026-12-28': { visit_new: 2 } }, reports: { 'ohm-i': 1 } });
});
