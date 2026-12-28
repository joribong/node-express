// 올라온 게임 코드 앞에 작은 도우미를 끼워 넣습니다. 서버와 체험판이 같이 씁니다.
// 여기 있는 것은 편의 기능일 뿐, 보안은 iframe의 sandbox와 서버의 CSP가 맡습니다.
(function (root) {
  function helper() {
    const send = (type, value) => parent.postMessage({ hanpan: type, value }, '*');
    // 격리된 화면에서는 localStorage를 부르는 순간 오류가 나서 게임이 멈춥니다. 잠깐만 기억하는 가짜를 넣어 줍니다.
    const store = () => { const m = new Map(); return { getItem: k => (m.has(String(k)) ? m.get(String(k)) : null), setItem: (k, v) => { m.set(String(k), String(v)); }, removeItem: k => { m.delete(String(k)); }, clear: () => m.clear(), key: i => [...m.keys()][i] ?? null, get length() { return m.size; } }; };
    for (const k of ['localStorage', 'sessionStorage']) { try { Object.defineProperty(window, k, { value: store(), configurable: true }); } catch (e) { /* 그대로 둡니다 */ } }
    // save(글)로 2만 글자까지 이 방문자의 브라우저에 남기고, load()로 다시 받습니다. 없으면 null입니다.
    const wait = []; addEventListener('message', e => { if (e.source === parent && e.data && e.data.hanpan === 'saved') { const v = typeof e.data.value === 'string' ? e.data.value : null; wait.splice(0).forEach(f => f(v)); } });
    Object.defineProperty(window, 'HANPAN', { value: Object.freeze({ score: v => { v = Number(v); if (Number.isFinite(v)) send('score', v); }, save: s => send('save', String(s).slice(0, 20000)), load: () => new Promise(r => { wait.push(r); send('load'); setTimeout(() => r(null), 1500); }) }) });
    addEventListener('error', e => send('error', String(e.message || (e.target && e.target.src) || 'error').slice(0, 200)), true);
    addEventListener('unhandledrejection', e => send('error', String(e.reason).slice(0, 200)));
    addEventListener('load', () => send('ready'));
  }
  const tag = '<script>(' + helper + ')()</' + 'script>';
  const api = {
    // 채팅에서 복사할 때 딸려 오는 ```html 표시를 떼어 냅니다.
    clean(code) { const s = String(code).trim(), m = /```(?:html)?[ \t]*\r?\n([\s\S]*?)```/i.exec(s); const body = m && /<(!doctype|html|script|body|canvas)/i.test(m[1]) ? m[1] : s;
      const from = body.search(/<!doctype html|<html[\s>]/i), to = body.toLowerCase().lastIndexOf('</html>'); // 앞뒤에 붙은 AI의 말을 떼어 냅니다.
      return (from >= 0 && to > from ? body.slice(from, to + 7) : body).trim(); },
    looksLikeGame: code => /<script[\s>]/i.test(code) && /<\/script/i.test(code),
    wrap(code) {
      const head = /<head(\s[^>]*)?>/i.exec(code), doc = /<!doctype[^>]*>/i.exec(code), at = head || doc;
      return at ? code.slice(0, at.index + at[0].length) + tag + code.slice(at.index + at[0].length) : '<!DOCTYPE html>' + tag + code;
    }
  };
  if (typeof module !== 'undefined') module.exports = api; else root.WRAP = api;
})(typeof window !== 'undefined' ? window : globalThis);
