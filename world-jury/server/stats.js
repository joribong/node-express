// 결과가 우연인지 진짜 차이인지 따집니다. (95% 윌슨 신뢰구간)
function verdict(a, b) {
  const n = a + b;
  if (!n) return { n, low: 0, high: 1, sure: false, more: null };
  const z = 1.96, p = a / n, d = 1 + z * z / n, mid = (p + z * z / (2 * n)) / d;
  const half = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
  const low = Math.max(0, mid - half), high = Math.min(1, mid + half), sure = low > 0.5 || high < 0.5;
  const gap = Math.abs(p - 0.5);
  // 지금 차이가 그대로라면 확실해질 때까지 더 필요한 표
  const need = gap > 0.01 ? Math.ceil(z * z * (0.25 / (gap * gap) - 1)) : null;
  return { n, low, high, sure, more: sure || need === null ? null : Math.max(1, need - n) };
}
module.exports = { verdict };
