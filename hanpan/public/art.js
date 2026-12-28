// 게임마다 접은 딱지 하나를 그려 줍니다. 올린 사람이 그림을 준비하지 않아도 표지가 생깁니다.
{
  const PAIRS = [['#2f6fe0', '#ffd23f'], ['#1f9d63', '#ffb3cf'], ['#ffd23f', '#e8371f'], ['#ff7fa8', '#1c1a2b'], ['#7b4be0', '#7fe0c0'], ['#ff8a1f', '#2456b8'], ['#12a5b8', '#fff1c4'], ['#1c1a2b', '#ff6b5a']];
  const ICON = {
    half: ['#ff7fa8', '#1c1a2b', '<path d="M47 24a27 27 0 0 0-5 53z" fill="#ffd23f"/><path d="M55 23a27 27 0 0 1 5 53z" fill="#ffd23f"/><path d="M58 14 41 87" stroke="#fff" stroke-width="4" stroke-dasharray="7 5"/>'],
    stack: ['#2f6fe0', '#ffd23f', '<path d="M30 66h40v13H30z" fill="#fff"/><path d="M34 51h40v13H34z" fill="#ff6b5a"/><path d="M29 36h40v13H29z" fill="#3fbf7f"/><path d="M43 18h36v13H43z" fill="#ffd23f" transform="rotate(9 61 24)"/>'],
    ten: ['#ffd23f', '#e8371f', '<circle cx="50" cy="53" r="26" fill="#fff"/><path d="M45 18h10v9H45z" fill="#1c1a2b"/><path d="M50 53V35M50 53l11 8" stroke="#1c1a2b" stroke-width="5" stroke-linecap="round"/>'],
    odd: ['#1f9d63', '#ffb3cf', ...[[0]].map(() => [0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => `<rect x="${26 + i % 3 * 17}" y="${26 + (i / 3 | 0) * 17}" width="14" height="14" rx="3" fill="${i === 5 ? '#ffd23f' : '#fff'}"/>`).join(''))],
    rope: ['#ff8a1f', '#2456b8', '<path d="M18 46c6 46 58 46 64 0" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/><circle cx="50" cy="29" r="11" fill="#ffe0bd"/><path d="M39 42h22v18H39z" fill="#e8371f"/><path d="m44 60-6 10M56 60l6 10" stroke="#1c1a2b" stroke-width="6" stroke-linecap="round"/>'],
    echo: ['#7b4be0', '#7fe0c0', '<path d="M24 42v22c0 16 52 16 52 0V42z" fill="#e8371f"/><ellipse cx="50" cy="42" rx="26" ry="11" fill="#fff"/><path d="m62 14-14 25M78 20 58 40" stroke="#1c1a2b" stroke-width="5" stroke-linecap="round"/>']
  };
  const svgText = s => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  window.ddakji = (id, title) => {
    let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const own = Object.hasOwn(ICON, id) && ICON[id], [a, b] = own || PAIRS[h % PAIRS.length], first = (/[\p{L}\p{N}]/u.exec(title) || ['?'])[0];
    // 네 날개가 서로 물린 딱지 접기. 빛은 왼쪽 위에서 옵니다.
    const wing = (r, c, shade) => `<g transform="rotate(${r} 50 50)"><path d="M3 3H97L66 34H34z" fill="${c}"/><path d="M3 3H97L66 34H34z" fill="#000" opacity="${shade}"/></g>`;
    return `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M7 8h93v92H7z" fill="#000" opacity=".16"/><path d="M3 3h94v94H3z" fill="${a}"/>${wing(0, a, 0)}${wing(90, b, .1)}${wing(180, a, .2)}${wing(270, b, 0)}<path d="M3 3 97 97M97 3 3 97" stroke="#000" stroke-opacity=".18" stroke-width="1"/>` +
      `<path d="M22 22h56v56H22z" fill="${a}" transform="rotate(${own ? 0 : 45} 50 50)"/>${own ? own[2] : `<text x="50" y="65" text-anchor="middle" font-size="42" font-family="'Black Han Sans',sans-serif" fill="#fff" stroke="#1c1a2b" stroke-width="6" paint-order="stroke" stroke-linejoin="round">${svgText(first)}</text>`}</svg>`;
  };
}
