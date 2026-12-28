// 서버 없이 열리는 체험판을 dist/ 에 만듭니다.  실행: npm run build:static
// 각 페이지의 <main>을 한 파일에 모으고, 주소 대신 #이름 으로 화면을 바꿉니다.
var fs = require('fs');
var path = require('path');
var app = require('../app');
var bank = require('../public/js/question-bank');

var ROOT = path.join(__dirname, '..'), DIST = path.join(ROOT, 'dist');
var urls = ['/', '/today', '/practice', '/simulator', '/exam', '/wrong'].concat(bank.TOPICS.map(function (t) { return '/practice/' + t.id; }));
function nameOf(url) { return url === '/' ? 'home' : url.slice(1).replace(/\//g, '-'); }
function relink(html) { return html.replace(/href="(\/[^"]*)"/g, function (_, u) { return 'href="#' + nameOf(u) + '"'; }).replace(/src="\//g, 'src="'); }

var server = app.listen(0, async function () {
  try {
    var base = 'http://127.0.0.1:' + server.address().port, views = '', header, nav, wires;
    for (var u of urls) {
      var html = await (await fetch(base + u)).text();
      if (u === '/') {
        header = html.match(/<header[\s\S]*?<\/header>/)[0];
        nav = html.match(/<nav class="bottom"[\s\S]*?<\/nav>/)[0];
        wires = html.match(/<div class="wires"[\s\S]*?<\/div>/)[0];
      }
      views += '<section class="view" id="' + nameOf(u) + '"' + (u === '/' ? '' : ' hidden') + '>' + html.match(/<main>([\s\S]*)<\/main>/)[1] + '</section>\n';
    }
    var out = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>합격회로 체험판</title>
<meta name="claude:search" content="전기기능사 필기를 연습하는 학습 앱 체험판입니다. 숫자가 매번 바뀌는 계산문제, 오늘의 5문제, 60문항 모의고사, 오답노트가 있습니다. 버튼을 눌러 움직이는 시퀀스 회로(래더) 시뮬레이터로 자기유지, 인터록, Y-Δ 기동을 볼 수 있습니다. 파란색과 노란색의 퀴즈 앱입니다.">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;600;700&display=swap">
<link rel="stylesheet" href="stylesheets/style.css">
</head>
<body>
${relink(header)}
<main>
${relink(views)}</main>
<footer class="site">${wires}<div class="foot"><p>합격회로 체험판입니다. 기록은 지금 쓰는 브라우저에만 저장됩니다.</p><p>직접 만든 연습문제이며 실제 기출문제가 아닙니다. 한국산업인력공단이나 큐넷과 관련이 없습니다.</p><p>규정은 바뀔 수 있습니다. 시험 전에는 큐넷과 한국전기설비규정(KEC)의 최신 내용을 확인하세요.</p></div></footer>
${relink(nav)}
<script>window.HAPGYEOK_PREVIEW = true;</script>
<script src="js/concepts.js"></script>
<script src="js/question-bank.js"></script>
<script src="js/app.js"></script>
<script src="js/sim-core.js"></script>
<script src="js/sim.js"></script>
<script>
{
  const views = [...document.querySelectorAll('.view')];
  const show = () => {
    const name = location.hash.slice(1), view = views.find(v => v.id === name) || views[0];
    views.forEach(v => { v.hidden = v !== view; });
    view.querySelectorAll('[data-view]').forEach(n => n.dispatchEvent(new Event('refresh')));
    document.querySelectorAll('header.site nav a, nav.bottom a').forEach(a => {
      const on = view.id === a.hash.slice(1) || view.id.startsWith(a.hash.slice(1) + '-');
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    scrollTo(0, 0);
  };
  addEventListener('hashchange', show);
  // 문제 화면이 만든 '/practice/ohm' 같은 주소도 #이름 으로 바꿉니다.
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="/"]');
    if (a) { e.preventDefault(); location.hash = a.getAttribute('href').slice(1).replace(/\\//g, '-') || 'home'; }
  });
  show();
}
</script>
</body>
</html>
`;
    fs.rmSync(DIST, { recursive: true, force: true });
    for (var f of ['js/concepts.js', 'js/question-bank.js', 'js/app.js', 'js/sim-core.js', 'js/sim.js', 'stylesheets/style.css', 'icon.svg']) {
      fs.mkdirSync(path.dirname(path.join(DIST, f)), { recursive: true });
      fs.copyFileSync(path.join(ROOT, 'public', f), path.join(DIST, f));
    }
    fs.writeFileSync(path.join(DIST, 'index.html'), out);
    console.log('dist/ 생성: 화면 ' + urls.length + '개, index.html ' + Math.round(out.length / 1024) + 'KB');
  } catch (e) { console.error(e); process.exitCode = 1; } finally { server.close(); server.closeAllConnections(); }
});
