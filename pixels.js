// 픽셀 그림 데이터: 칸마다 색 번호 한 글자('.'은 빈칸), 색은 최대 64가지
const PX = (() => {
  const CH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const SIZES = [12, 16, 24, 32, 48, 64, 96, 128];
  const PAL = ['#ffffff','#c9d3ee','#8794bd','#4a5580','#1c2340','#000000','#ff4d4d','#ff8a3c','#ffc93c','#fff07a','#a8e05f','#3fb86b','#1f7a5a','#5fe0d0','#4db8ff','#2f6bff','#5a3fd6','#a05cf0','#ff6fc4','#ffb3d6','#ffd9b8','#d99a66','#8f5a3a','#5a3426'];
  const hex = c => '#' + c.toString(16).padStart(6, '0');
  const num = h => parseInt(h.slice(1), 16);

  // 색 줄이기(median cut)
  function reduce(cells, max) {
    const m = new Map(); for (const c of cells) if (c >= 0) m.set(c, (m.get(c) || 0) + 1);
    if (m.size <= max) return cells;
    let boxes = [[...m].map(([c, n]) => [c >> 16, c >> 8 & 255, c & 255, n, c])];
    const span = b => { let best = [0, 0]; for (let k = 0; k < 3; k++) { let lo = 255, hi = 0; for (const p of b) { lo = Math.min(lo, p[k]); hi = Math.max(hi, p[k]); } if (hi - lo > best[0]) best = [hi - lo, k]; } return best; };
    while (boxes.length < max) {
      let bi = -1, bs = 0, bk = 0;
      boxes.forEach((b, i) => { const [s, k] = span(b), v = s * Math.sqrt(b.length); if (b.length > 1 && v > bs) { bs = v; bi = i; bk = k; } });
      if (bi < 0) break;
      const b = boxes[bi].sort((p, q) => p[bk] - q[bk]); const tot = b.reduce((s, p) => s + p[3], 0);
      let a = 0, i = 0; while (i < b.length - 1 && a + b[i][3] <= tot / 2) a += b[i++][3];
      i = Math.max(1, i); boxes.splice(bi, 1, b.slice(0, i), b.slice(i));
    }
    const to = new Map();
    for (const b of boxes) { const n = b.reduce((s, p) => s + p[3], 0), v = k => Math.round(b.reduce((s, p) => s + p[k] * p[3], 0) / n); const c = v(0) << 16 | v(1) << 8 | v(2); for (const p of b) to.set(p[4], c); }
    return cells.map(c => c < 0 ? -1 : to.get(c));
  }
  function encode(cells, size) {
    cells = reduce(cells, 64); const idx = new Map(); let s = '';
    for (const c of cells) { if (c < 0) { s += '.'; continue; } if (!idx.has(c)) idx.set(c, idx.size); s += CH[idx.get(c)]; }
    return { size, palette: [...idx.keys()].map(c => hex(c).slice(1)).join(','), pixels: s };
  }
  function decode(w) {
    const pal = String(w.palette).split(',').map(h => parseInt(h, 16) || 0), out = new Int32Array(w.size * w.size).fill(-1);
    for (let i = 0; i < out.length; i++) { const k = CH.indexOf(w.pixels[i]); if (k >= 0 && k < pal.length) out[i] = pal[k]; }
    return out;
  }
  function resize(cells, a, b) {
    const o = new Int32Array(b * b);
    for (let y = 0; y < b; y++) for (let x = 0; x < b; x++) o[y * b + x] = cells[Math.floor((y + .5) * a / b) * a + Math.floor((x + .5) * a / b)];
    return o;
  }
  function paint(cv, w) {
    const c = w.cells || decode(w); cv.width = cv.height = w.size; const g = cv.getContext('2d'), im = g.createImageData(w.size, w.size);
    for (let i = 0; i < c.length; i++) if (c[i] >= 0) { im.data[i * 4] = c[i] >> 16; im.data[i * 4 + 1] = c[i] >> 8 & 255; im.data[i * 4 + 2] = c[i] & 255; im.data[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0);
  }
  // 예시 작품
  const art = (title, size, fn) => { const c = new Int32Array(size * size).fill(-1); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const v = fn(x, y); if (v) c[y * size + x] = num(v); } return { id: 'ex-' + title, uid: 'ex', name: '예시', title, status: 'approved', ts: 0, sample: true, ...encode(c, size) }; };
  const rows = (title, map, t) => art(title, t.length, (x, y) => map[(t[y] || '')[x]]);
  const samples = () => [
    rows('졸린 고양이', { o: '#ff9d3c', d: '#d96b1f', w: '#fff3df', k: '#3a2a5a', p: '#ff8fb8' }, [
      '................','..o..........o..','..oo........oo..','..opo......opo..','..oppoooooopppo.'.slice(0,14)+'..','..oooodddoooooo.'.slice(0,14)+'..','.oooooodooooooo.','.oooooooooooooo.','.okkkooooookkko.','.oookoooooookoo.'.replace('oookooooooo','ookkooooook'),'.oowwwwppwwwwoo.','.dowwwwwwwwwwod.','.ooowwkwwkwwooo.','..ooowwkkwwooo..','...oooooooooo...','................']),
    art('두근두근', 12, (x, y) => { const a = (x - 5.5) / 5.2, b = (5 - y) / 5.2 + .12, v = (a * a + b * b - .72) ** 3 - a * a * b ** 3 * 1.5; return v < 0 ? (x < 5 && x > 1 && y < 5 && y > 2 && x + y < 7 ? '#ffd0dd' : y > 7 ? '#d92f62' : '#ff4d7d') : null; }),
    art('눈사람', 24, (x, y) => { const d = (a, b) => Math.hypot(x - a, y - b); if (y >= 1 && y <= 4 && x >= 8 && x <= 15) return y === 4 ? '#ff4d4d' : '#5a3fd6'; if (y === 5 && x >= 6 && x <= 17) return '#5a3fd6'; if ((x === 9 || x === 14) && y === 8) return '#4a5580'; if (y === 10 && x >= 11 && x <= 14) return '#ff8a3c'; if (y >= 12 && y <= 13 && x > 6 && x < 17 || x >= 14 && x <= 15 && y > 13 && y < 18) return '#ff4d4d'; if (x === 11 && (y === 16 || y === 19)) return '#4a5580'; if (d(11.5, 9) < 5 || d(11.5, 17.2) < 6.4) return x > 15 || y > 21 ? '#b7c8f5' : '#ffffff'; if (y === 15 && (x < 5 && x > 0 || x > 18 && x < 23)) return '#d99a66'; }),
    art('고리 행성', 64, (x, y) => { const a = x - 31.5, b = y - 31.5, r = Math.hypot(a, b), u = a * .94 + b * .34, v = -a * .34 + b * .94, e = Math.hypot(u / 30, v / 7), ring = e < 1 && e > .72, col = e > .9 ? '#ffe9a8' : e > .8 ? '#ffc93c' : '#ff9d6b'; if (ring && v > 0) return col; if (r < 18) { const s = v + Math.sin(u * .25) * 1.5, l = a + b; return l > 15 ? '#5a3fd6' : (s + 40) % 9 < 3 ? '#ff6fc4' : (s + 40) % 9 < 5 ? '#ffb3d6' : '#a05cf0'; } if (ring) return col; if ((x * 37 + y * 91) % 211 === 7) return '#fff07a'; }),
    art('겨울 나무', 32, (x, y) => { const a = Math.abs(x - 15.5); if (y < 5) return Math.abs(y - 2) + a < 3 ? '#fff07a' : null; if (y > 27) return y < 31 && a < 3 ? '#8f5a3a' : null; const k = (y - 5) % 8, w = 2 + k * 1.05 + Math.floor((y - 5) / 8) * 2.4; if (a > w) return null; if ((x * 5 + y * 3) % 17 === 0) return ['#ff4d4d', '#ffc93c', '#4db8ff', '#ff6fc4'][(x + y) % 4]; return k === 7 ? '#ffffff' : x > 17 ? '#1f7a5a' : '#3fb86b'; }),
  ];
  return { SIZES, PAL, hex, num, reduce, encode, decode, resize, paint, samples };
})();
