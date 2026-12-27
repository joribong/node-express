/* 주문한 사람이 보는 보고서. 투표가 들어오는 동안 저절로 새로 고칩니다. */
{
  'use strict';
  const { $, el, btn, t, api, oops, num, day } = WJ, key = location.pathname.split('/')[2]; let d, last = '';
  function paint() {
    document.title = t('name') + ' | ' + t('repT');
    const top = el('div', 'top'), box = el('div', 'hero'), state = d.status === 'refunded' ? 'r_refunded' : d.status === 'refund_due' ? 'r_refund' : d.status === 'pending' ? 'r_pending' : d.question === 'hidden' ? 'r_hidden' : d.question === 'review' ? 'r_review' : d.question === 'live' ? 'r_live' : 'r_done', n = d.result ? d.result.n : 0;
    top.append(el('h1', '', t('repT')));
    if (n) top.append(btn('sub noprint', t('print'), () => print()));
    const s = el('p', '', t(state, { n: num(n), t: num(d.target || 0) })); s.setAttribute('role', 'status'); box.append(top, s);
    if (state === 'r_live' && d.deliverBy) box.append(el('p', 'note', t('r_by', { d: day(d.deliverBy) })));
    box.append(el('p', 'note noprint', t('keepUrl')));
    const out = [box]; if (n) { const sheet = el('section', 'sheet'); sheet.append(WJ.report(d)); out.push(sheet); }
    $('main').replaceChildren(...out);
  }
  async function load() {
    try { d = await api('/r/' + encodeURIComponent(key)); const now = JSON.stringify(d); if (now !== last) { last = now; paint(); } } catch (e) { if (!d) $('main').replaceChildren(el('p', 'warn', oops(e))); if (e.code === 'gone') return; }
    if (!d || d.status === 'pending' || d.status === 'paid' || d.status === 'refund_due') setTimeout(load, d && d.status !== 'pending' ? 20000 : 4000);
  }
  WJ.label(); WJ.top(() => d && paint()); load();
}
