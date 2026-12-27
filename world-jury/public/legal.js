// 약관은 한국어와 영어로만 있습니다. 한국어를 쓰지 않는 사람에게는 영어를 먼저 보여 줍니다.
{
  let l; try { l = JSON.parse(localStorage.getItem('wj.lang')); } catch {}
  if (!/^ko/.test(l || navigator.language)) {
    const en = document.querySelector('main div[lang=en]'), line = document.querySelector('main hr'), box = en.parentNode;
    box.prepend(en, line); document.documentElement.lang = 'en';
    [...box.children].forEach(n => { if (n !== en && n !== line && n.id !== 'operator') n.lang = 'ko'; });
  }
}
fetch('/api/plans').then(r => r.json()).then(d => {
  const box = document.getElementById('operator'), list = [d.operator, d.business, d.contact].filter(Boolean); if (!list.length) return;
  const h = document.createElement('h2'); h.textContent = '운영자 Operator'; box.append(h, ...list.map(x => { const p = document.createElement('p'); p.textContent = x; return p; }));
}).catch(() => {});
