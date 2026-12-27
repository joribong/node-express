// 서버를 빈 포트에 잠깐 띄워 실제로 접속해 봅니다.
var test = require('node:test');
var assert = require('node:assert');
var app = require('../app');
var bank = require('../public/js/question-bank');

var server, base;
test.before(() => new Promise(done => { server = app.listen(0, () => { base = 'http://127.0.0.1:' + server.address().port; done(); }); }));
test.after(() => server.close());

test('모든 페이지가 열리고 제목과 설명이 있음', async () => {
  var urls = ['/', '/today', '/practice', '/simulator', '/exam', '/wrong', '/pass', '/privacy'].concat(bank.TOPICS.map(t => '/practice/' + t.id));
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
