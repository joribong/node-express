/* 유료 투표 보고서. 사업자용 화면의 예시와 실제 보고서가 같은 코드를 씁니다. */
WJ.report = d => {
  'use strict';
  const { el, t, words, num, land, split, stage } = WJ;
  const box = el('div', 'report'), r = d.result, v = d.verdict, pair = stage({ sides: d.sides, art: d.art }, { letters: true }); pair.score(r.a, r.b);
  const pc = x => Math.round(x * 100), end = el('div'), h = el('h2', 'verdict'), p = el('p'); end.append(h, p);
  if (!r.n) { h.textContent = t('v_wait'); p.remove(); }
  else if (v.sure) { const a = v.low > 0.5; h.textContent = t('v_sure', { x: a ? 'A' : 'B' }); p.textContent = t('v_sureP', { x: a ? 'A' : 'B', l: pc(a ? v.low : 1 - v.high), h: pc(a ? v.high : 1 - v.low) }); }
  else { h.textContent = t('v_not'); p.textContent = t('v_notP', { l: pc(v.low), h: pc(v.high) }) + (v.more ? ' ' + t('v_more', { n: num(v.more) }) : ''); }
  box.append(end, pair);
  const table = (title, rows) => {
    const s = el('section'), tb = el('table'), head = el('tr');
    head.append(el('th', '', title), el('th')); ['a', 'b'].forEach(k => { const th = el('th'); th.append(el('i', 'key ' + k), k.toUpperCase()); head.append(th); }); tb.append(head);
    rows.forEach(([name, a, b]) => { const tr = el('tr'), bar = el('td', 'bar_'); bar.append(split(a, b)); tr.append(el('td', '', name), bar, el('td', '', num(a)), el('td', '', num(b))); tb.append(tr); });
    s.append(tb); return s;
  };
  if (r.n) {
    if (r.countries.length) { const by = {}; r.countries.forEach(c => { by[c.c] = c; }); const m = el('section'); m.append(WJ.map({ by }), el('p', 'note', t('mapNote'))); box.append(m); const s = table(t('byLand'), r.countries.map(c => [land(c.c), c.a, c.b])); if (r.countries.some(c => c.a + c.b < 20)) s.append(el('p', 'note', t('small_'))); box.append(s); }
    const why = Object.entries(words().reasons).map(([k, name]) => { const n = side => (d.reasons.find(x => x.reason === k && x.pick === side) || { n: 0 }).n; return [name, n(0), n(1)]; }).filter(x => x[1] + x[2]).sort((x, y) => y[1] + y[2] - x[1] - x[2]);
    if (why.length) box.append(table(t('byWhy'), why)); else box.append(el('p', 'note', t('whyNone')));
    box.append(el('p', 'note', t('who_')));
  }
  return box;
};
WJ.top = again => {
  const s = WJ.select('lang', WJ.LANGS, WJ.state.lang, l => { WJ.setLang(l); WJ.label(); again(); }); s.setAttribute('aria-label', 'Language'); document.querySelector('header .tools_').replaceChildren(s);
};
