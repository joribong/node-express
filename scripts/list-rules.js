// 규정을 근거로 한 문제를 조항 순서로 보여 줍니다. 원문과 대조할 때 씁니다.  실행: npm run rules
var CONCEPTS = require('../public/js/concepts').CONCEPTS;

CONCEPTS.filter(function (c) { return c[6]; })
  .sort(function (a, b) { return a[6].localeCompare(b[6], 'ko', { numeric: true }); })
  .forEach(function (c) { console.log([c[6], c[0], c[3], '정답: ' + c[4][0], c[5]].join(' | ')); });
