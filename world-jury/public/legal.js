fetch('/api/plans').then(r => r.json()).then(d => {
  const box = document.getElementById('operator'), list = [d.operator, d.business, d.contact].filter(Boolean); if (!list.length) return;
  const h = document.createElement('h2'); h.textContent = '운영자 Operator'; box.append(h, ...list.map(x => { const p = document.createElement('p'); p.textContent = x; return p; }));
}).catch(() => {});
