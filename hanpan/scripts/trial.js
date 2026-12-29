// 서버 없이 한 파일로 돌아가는 체험판을 dist/trial.html 로 만듭니다.
const fs = require('fs'), path = require('path');
const at = f => path.join(__dirname, '..', f), read = f => fs.readFileSync(at(f), 'utf8');
const games = require('../games/list').map(g => ({ made: '', ...g, kind: 'ours', status: 'live', pic: g.thumb && 'data:image/webp;base64,' + fs.readFileSync(at(`public/thumb/${g.id}.webp`), 'base64'), code: read(`games/${g.id}.html`) }));
const pics = Object.fromEntries(fs.readdirSync(at('public/img')).filter(f => f.endsWith('.webp')).map(f => [f, 'data:image/webp;base64,' + fs.readFileSync(at('public/img/' + f), 'base64')]));
const js = f => `<script>\n${read(f).replace(/<\/script/gi, '<\\/script')}</script>`;
const note = `<p id="note"></p><script>document.getElementById('note').textContent=/^ko/i.test(navigator.language)?'체험판이에요. 올린 게임과 점수는 이 브라우저에만 남아요.':'This is a trial. Games and scores stay in this browser only.'</script>`;
fs.mkdirSync(at('dist'), { recursive: true });
fs.writeFileSync(at('dist/trial.html'), `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>딱지파크 체험판</title>
<meta name="claude:search" content="Trial of a game sharing site in Korean and English. Play a set of one-minute touch games, get a score, see the challenge a friend would receive, or paste the HTML of a game made with an AI and test it. Red, yellow and folded-paper tiles, like a small arcade or itch.io for phones. Data stays in the browser.">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Black+Han+Sans&family=Noto+Sans+KR:wght@400;700&display=swap">
<style>${read('public/style.css')}#note{margin:0;padding:8px 16px;text-align:center;background:#1c1a2b;color:#fff;font-size:14px}</style></head>
<body>${note}<div id="app"></div><div id="toast" role="status"></div>
<script>window.PICS = ${JSON.stringify(pics)}</script>
<script type="application/json" id="games">${JSON.stringify(games).replace(/</g, '\\u003c')}</script>
${['public/words.js', 'public/lists.js', 'public/lines.js', 'public/wrap.js', 'public/art.js', 'scripts/trial-api.js', 'public/app.js'].map(js).join('\n')}
</body></html>`);
console.log('dist/trial.html');
