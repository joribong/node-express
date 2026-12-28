// 서버와 이야기하는 부분. 체험판(scripts/trial.js)은 이 파일 대신 trial-api.js를 씁니다.
window.API = {
  async call(method, path, body) {
    let r;
    try { r = await fetch('/api' + path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) }); }
    catch { throw Object.assign(new Error('net'), { code: 'net' }); }
    const out = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(out.error), { code: out.error });
    return out;
  },
  load: (frame, id) => { frame.src = '/raw/' + encodeURIComponent(id) + '?t=' + Date.now(); },
  thumb: id => '/thumb/' + encodeURIComponent(id) + '.jpg',
  path: () => location.pathname,
  go(path, replace) { history[replace ? 'replaceState' : 'pushState']({}, '', path); dispatchEvent(new Event('popstate')); },
  href: path => path
};
