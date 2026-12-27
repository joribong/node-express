/* 사업자용: 예시 보고서를 보여 주고 주문을 받습니다. */
{
  'use strict';
  const { $, el, btn, t, words, api, oops, num, day, money, land } = WJ;
  const draft = { a: '', b: '', cat: 'shop', plan: 'deep', countries: [] };
  // 예시용으로 지어낸 숫자입니다. 화면에도 그렇게 적습니다.
  const demo = { art: 'logo', sides: [0, 1], result: { a: 71, b: 129, n: 200, countries: [{ c: 'US', a: 18, b: 44 }, { c: 'KR', a: 27, b: 21 }, { c: 'BR', a: 9, b: 27 }, { c: 'DE', a: 10, b: 20 }, { c: 'JP', a: 7, b: 17 }] },
    verdict: { low: 0.292, high: 0.423, sure: true }, reasons: [{ reason: 'bold', pick: 1, n: 46 }, { reason: 'color', pick: 1, n: 31 }, { reason: 'clean', pick: 0, n: 28 }, { reason: 'trust', pick: 0, n: 17 }, { reason: 'trust', pick: 1, n: 12 }] };
  let info;
  const load = async () => { info = await api('/plans?countries=' + draft.countries.join(',')); };

  function paint() {
    document.title = t('name') + ' | ' + t('biz');
    const top = WJ.stage(demo, { title: t('bizT'), letters: true }), hero = el('section', 'hero'), sheet = el('section', 'sheet'), form = el('section', 'form'), foot = el('footer'), body = el('div', 'wide two');
    top.classList.add('poster'); top.append(el('span', 'sample', t('example'))); setTimeout(() => top.score(demo.result.a, demo.result.b, true), WJ.calm ? 0 : 500);
    hero.append(el('p', 'lead', t('bizP')));
    if (info.people >= 100) hero.append(el('p', 'note', t('stats', { n: num(info.people) })));
    const orders = WJ.get('orders', []);
    if (orders.length) { const o = el('div'); o.append(el('h2', '', t('orders'))); orders.slice(0, 5).forEach(x => { const a = el('a', '', day(x.at) + ' · ' + t('openR')); a.href = '/r/' + x.key; const p = el('p', 'links'); p.append(a); o.append(p); }); hero.append(o); }
    sheet.append(el('p', 'note', t('sample')), WJ.report(demo));

    const plans = el('fieldset', 'plans'), warn = el('p', 'warn'), where = el('div', 'form'), go = btn('go', '', order), ok = WJ.agree(check);
    warn.setAttribute('role', 'status'); plans.append(el('legend', '', t('plan')));
    const cards = el('fieldset');
    info.plans.forEach(p => {
      const l = el('label', 'plan'), r = el('input'); r.type = 'radio'; r.name = 'plan'; r.id = 'plan-' + p.id; r.checked = draft.plan === p.id; r.onchange = () => { draft.plan = p.id; where.hidden = !p.countries; check(); };
      const price = el('strong', '', money(p.price)); price.append(el('small', '', 'USD'));
      l.append(r, el('b', '', t('p_' + p.id)), price, el('span', '', t('real', { n: num(p.votes) })), el('small', '', t('f_' + p.id))); if (!p.open) l.append(el('small', 'warn', t('shut'))); cards.append(l);
    });
    plans.append(cards);
    const picked = el('div', 'picked'), add = WJ.select('where', [['', t('addLand')], ...WJ.lands()], '', c => { add.value = ''; if (c && !draft.countries.includes(c) && draft.countries.length < 20) { draft.countries.push(c); again(); } });
    draft.countries.forEach(c => { const b = btn('tiny', land(c) + ' ×', () => { draft.countries = draft.countries.filter(x => x !== c); again(); }); b.setAttribute('aria-label', land(c) + ', ' + t('del')); picked.append(b); });
    const label = el('label', 'field'); label.append(el('span', '', t('where')), add); where.append(label, picked); where.hidden = draft.plan !== 'deep';
    const agreed = $('agree') && $('agree').checked; if (agreed) ok.querySelector('input').checked = true;
    form.append(plans, where, WJ.slots(draft, check, warn), WJ.chips(['cat', t('about')], Object.entries(words().cats), draft.cat, k => { draft.cat = k; }), ok, warn, go, el('p', 'note', t('payNote', { n: info.deliverDays })), el('p', 'note', t('payNote2')));
    const links = el('p', 'links'); [['/terms', 'terms'], ['/privacy', 'privacy']].forEach(([h, k]) => { const x = el('a', '', t(k)); x.href = h; links.append(x); });
    foot.append(links); [info.operator, info.business, info.contact].filter(Boolean).forEach(x => foot.append(el('p', 'note', x)));
    body.append(hero, sheet, form, foot); $('main').replaceChildren(top, body); check();

    async function again() { const y = scrollY; try { await load(); } catch (e) { warn.textContent = oops(e); return; } paint(); scrollTo(0, y); }
    function check() { const p = info.plans.find(x => x.id === draft.plan), full = draft.a && draft.b; go.disabled = !p.open || !full || !ok.ok(); go.textContent = !p.open ? t('shut') : full ? t('pay', { p: money(p.price) }) : t('need'); }
    async function order() {
      go.disabled = true; warn.textContent = '';
      try {
        const r = await api('/order', { body: { plan: draft.plan, cat: draft.cat, countries: draft.countries, photos: [draft.a, draft.b] } });
        WJ.set('orders', [{ key: r.key, at: Date.now() }, ...WJ.get('orders', [])].slice(0, 30)); location.href = r.url;
      } catch (e) { warn.textContent = oops(e); check(); }
    }
  }
  WJ.label(); WJ.top(paint);
  load().then(paint, e => $('main').replaceChildren(el('p', 'warn', oops(e))));
}
