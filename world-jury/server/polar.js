// Polar 결제. 형식은 공식 SDK(@polar-sh/sdk)의 2026-10 버전에 맞췄습니다.
const crypto = require('crypto');
const { polar, siteUrl, plans } = require('./config');

const live = () => !!(polar.token && polar.webhookSecret);
const ready = () => !!(live() && Object.values(plans).some(p => p.product));

async function call(path, body) {
  const res = await fetch(polar.api + path, {
    method: 'POST', signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + polar.token, 'Polar-Version': '2026-10' },
    body: JSON.stringify(body)
  });
  if (!res.ok) throw new Error('Polar ' + path + ' ' + res.status + ' ' + (await res.text().catch(() => '')).slice(0, 300));
  return res.json();
}

const checkout = (order, { product, success, back } = { product: plans[order.plan].product, success: '/r/' + order.key, back: '/business' }) => call('/v1/checkouts/', {
  products: [product], metadata: { order: order.id }, allow_discount_codes: false,
  success_url: siteUrl + success, return_url: siteUrl + back
});
// amount는 세금을 뺀 금액입니다. 세금은 Polar가 함께 돌려줍니다.
const refund = (polarOrder, amount, comment) => call('/v1/refunds/', { order_id: polarOrder, amount, reason: 'service_disruption', comment });

// 웹훅이 정말 Polar에서 왔는지 서명으로 확인합니다. raw는 받은 그대로의 Buffer입니다.
function verify(raw, headers, now = Date.now()) {
  const id = headers['webhook-id'], at = Number(headers['webhook-timestamp']), sent = String(headers['webhook-signature'] || '');
  if (!polar.webhookSecret || !id || !Number.isFinite(at) || Math.abs(now / 1000 - at) > 300) return null;
  const secret = polar.webhookSecret, keys = [Buffer.from(secret, 'utf8'), Buffer.from(secret.replace(/^whsec_/, ''), 'base64')].filter(k => k.length);
  const body = Buffer.concat([Buffer.from(id + '.' + Math.floor(at) + '.'), raw]);
  const good = sent.split(' ').some(part => {
    const [v, sig] = part.split(',');
    if (v !== 'v1' || !sig) return false;
    const got = Buffer.from(sig, 'base64');
    return keys.some(k => { const want = crypto.createHmac('sha256', k).update(body).digest(); return got.length === want.length && crypto.timingSafeEqual(got, want); });
  });
  if (!good) return null;
  try { return { id, ...JSON.parse(raw.toString('utf8')) }; } catch { return null; }
}
module.exports = { live, ready, checkout, refund, verify };
