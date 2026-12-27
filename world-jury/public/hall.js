/* 사람들이 만든 질문: 인기 순위와 새로 나온 것. 누르면 /m/번호 로 가서 다섯 개를 고릅니다. */
{
  'use strict';
  const { $, el, btn, api, oops, state, num } = WJ, t = (k, v) => WJ.fill(WJ.words().hall[k], v);
  const MEDAL = 3;
  let turn = 0;
  // 하트는 '내가 고른 사진'에만 씁니다. 묶음이 좋다는 표시는 엄지입니다.
  const thumb = () => { const s = el('span', 'thumb'); s.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11v9H3.5v-9zM7 11l4-8a2.5 2.5 0 0 1 2.8 2.6L13.3 9H19a2 2 0 0 1 2 2.3l-1.2 7a2 2 0 0 1-2 1.7H7"/></svg>'; return s; };
  const pics = srcs => { const d = el('span', 'duo'); srcs.forEach(x => { const i = el('img'); i.src = x; i.alt = ''; i.loading = 'lazy'; d.append(i); }); return d; };
  function row(s) {
    const a = el('a', 'hit' + (s.place && s.place <= MEDAL ? ' best' : '')), body = el('span', 'hit_'), info = el('span', 'meta'), h = el('b', '', s.title);
    a.href = '/m/' + s.id; h.dir = 'auto'; const like = thumb(); like.append(num(s.likes)); like.title = t('likes', { n: num(s.likes) });
    info.append(like, el('span', '', t('plays', { n: num(s.plays) }))); if (s.done || s.own) info.append(el('span', 'did', t(s.own ? 'own' : 'done')));
    body.append(h, info); if (s.place) a.append(el('span', 'rank', String(s.place))); a.append(pics(s.cover), body); return a;
  }
  // 올라온 질문이 적을 때 빈 화면만 보이지 않게, 기본 이야기 묶음도 아래에 보여 줍니다.
  function stories() {
    const box = el('div', 'hits'), show = self.SERIES.filter(s => self.QUESTIONS.find(q => q.id === s.ids[0]).topic !== 'issue').slice(0, 6);
    show.forEach(s => { const a = el('a', 'hit'), b = el('span', 'hit_'), first = { id: s.ids[0] }; a.href = '/q/' + s.ids[0]; b.append(el('b', '', s.t[state.lang])); a.append(pics([0, 1].map(i => self.artUrl(first, i))), b); box.append(a); });
    return box;
  }
  WJ.hallView = async () => {
    const v = $('hall'), my = ++turn, w = el('div', 'wrap hall'), sort = WJ.get('hall.sort') === 'new' ? 'new' : 'top', every = WJ.get('hall.all') === true, box = el('div'), bar = el('div', 'hallbar');
    const make = el('a', 'go make_', t('make')); make.href = '/make';
    const tabs = WJ.chips(['sort', t('head')], [['top', t('top')], ['new', t('fresh')]], sort, k => { WJ.set('hall.sort', k); WJ.hallView(); });
    const lang = WJ.select('hall-lang', [['', t('here')], ['all', t('all')]], every ? 'all' : '', k => { WJ.set('hall.all', k === 'all'); WJ.hallView(); }); lang.setAttribute('aria-label', t('langs'));
    bar.append(tabs, lang); w.append(el('h1', '', t('head')), el('p', 'lead', t('lead')), make, bar, box); v.replaceChildren(w); box.append(el('p', 'note', WJ.t('loading')));
    let r; try { r = await api('/hall?sort=' + sort + '&lang=' + (every ? '' : state.lang)); } catch (e) { if (my === turn) box.replaceChildren(el('p', 'warn', oops(e)), btn('sub small', WJ.t('retry'), WJ.hallView)); return; }
    if (my !== turn) return;
    const list = el('div', 'hits'); list.append(...r.list.map(row));
    box.replaceChildren(...(r.list.length ? [list] : [el('h2', '', t('none')), el('p', '', t('noneP'))])); if (r.list.length < 3) box.append(el('h2', 'more_', t('ready')), stories());
  };
}
