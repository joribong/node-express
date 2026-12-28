// 서버 로그에서 날짜별 사용 횟수와 오류 신고를 셉니다.  실행: npm run events -- 로그파일.txt
var fs = require('fs');
var bank = require('../public/js/question-bank');

function count(text) {
  var days = {}, reports = {};
  text.split('\n').forEach(function (line) {
    var m = line.match(/\b(EVENT|REPORT) (\{.*?\})/), d;
    if (!m) return;
    try { d = JSON.parse(m[2]); } catch (_) { return; }
    if (m[1] === 'REPORT') { reports[d.id] = (reports[d.id] || 0) + 1; return; }
    var day = bank.kstDate(Date.parse(d.at)), row = days[day] || (days[day] = {});
    row[d.name] = (row[d.name] || 0) + 1;
  });
  return { days: days, reports: reports };
}

if (require.main === module) {
  if (!process.argv[2]) { console.error('로그 파일을 적어 주세요. 예: npm run events -- 로그파일.txt'); process.exit(1); }
  var out = count(fs.readFileSync(process.argv[2], 'utf8'));
  console.table(out.days);
  console.log('문제 오류 신고'); console.table(out.reports);
}
module.exports = count;
