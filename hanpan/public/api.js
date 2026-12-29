// 서버와 이야기하는 부분. 체험판(scripts/trial.js)은 이 파일 대신 trial-api.js를 씁니다.
window.API = {
  // 게임을 고르는 주인만 쓰는 열쇠. 주소의 # 뒤는 서버로 가지 않으며, 한 번 열면 이 브라우저에만 남깁니다.
  pick: (() => { try { const m = /^#me=([\w-]+)$/.exec(location.hash); if (m) { localStorage.setItem('pick', m[1]); history.replaceState({}, '', location.pathname); } return localStorage.getItem('pick') || ''; } catch { return ''; } })(),
  async call(method, path, body) {
    let r;
    try { r = await fetch('/api' + path, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(path === '/picks' ? { 'x-pick-key': this.pick } : {}) }, body: body && JSON.stringify(body) }); }
    catch { throw Object.assign(new Error('net'), { code: 'net' }); }
    const out = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(out.error), { code: out.error });
    return out;
  },
  load: (frame, id) => { frame.src = '/raw/' + encodeURIComponent(id) + '?t=' + Date.now(); },
  thumb: id => '/thumb/' + encodeURIComponent(id) + '.webp',
  pic: name => '/img/' + name,
  path: () => location.pathname,
  go(path, replace) { history[replace ? 'replaceState' : 'pushState']({}, '', path); dispatchEvent(new Event('popstate')); },
  href: path => path
};
