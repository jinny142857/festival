// 학생 그림판
const Draw = (() => {
  const $ = i => document.getElementById(i), cv = $('cv'), g = cv.getContext('2d'), off = document.createElement('canvas');
  const KEY = 'pixel-night-draft';
  let size = 24, cells = new Int32Array(576).fill(-1), tool = 'pen', brush = 1, color = PX.num('#ffc93c');
  let undo = [], redo = [], V = { s: 10, x: 0, y: 0 }, W = 0, H = 0;
  let photo = null, P = { s: 1, x: 0, y: 0, o: .55 }; // 사진 위치는 그림 한 변을 1로 본 값
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d) { size = d.size; cells = PX.decode(d); } } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(PX.encode(cells, size))); } catch {} };

  function fit() { const m = Math.min(W, H) * .94; V = { s: m / size, x: (W - m) / 2, y: (H - m) / 2 }; draw(); }
  function photoRect(n) { const r = photo.width / photo.height, w = (r > 1 ? r : 1) * P.s * n, h = (r > 1 ? 1 : 1 / r) * P.s * n; return [n / 2 + P.x * n - w / 2, n / 2 + P.y * n - h / 2, w, h]; }
  let q = 0; const draw = () => { if (!q) q = requestAnimationFrame(() => { q = 0; paint(); }); };
  function paint() {
    const d = devicePixelRatio || 1, n = size * V.s; g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#070d28'; g.fillRect(0, 0, W, H);
    g.save(); g.beginPath(); g.rect(V.x, V.y, n, n); g.clip(); g.fillStyle = '#111a45'; g.fillRect(V.x, V.y, n, n);
    if (photo) { const [x, y, w, h] = photoRect(n); g.globalAlpha = P.o; g.imageSmoothingEnabled = true; g.drawImage(photo, V.x + x, V.y + y, w, h); g.globalAlpha = 1; }
    PX.paint(off, { size, cells }); g.imageSmoothingEnabled = false; g.globalAlpha = tool === 'photo' ? .5 : 1; g.drawImage(off, V.x, V.y, n, n); g.globalAlpha = 1;
    if (V.s >= 5) { const ln = (step, c) => { g.strokeStyle = c; g.lineWidth = 1; g.beginPath(); for (let i = 0; i <= size; i += step) { const x = Math.round(V.x + i * V.s) + .5, y = Math.round(V.y + i * V.s) + .5; g.moveTo(x, V.y); g.lineTo(x, V.y + n); g.moveTo(V.x, y); g.lineTo(V.x + n, y); } g.stroke(); }; ln(1, '#ffffff1f'); ln(size % 8 ? 6 : 8, '#ffffff3d'); }
    g.restore(); g.strokeStyle = '#5b6cb0'; g.strokeRect(V.x, V.y, n, n);
    $('undo').disabled = !undo.length; $('redo').disabled = !redo.length;
  }
  const push = () => { undo.push([size, cells.slice()]); if (undo.length > 50) undo.shift(); redo = []; };
  const swap = (a, b) => { if (!a.length) return; b.push([size, cells]); const old = size; [size, cells] = a.pop(); marks(); old === size ? draw() : fit(); save(); };
  function dot(x, y) { const c = tool === 'erase' ? -1 : color, o = Math.floor((brush - 1) / 2); for (let j = 0; j < brush; j++) for (let i = 0; i < brush; i++) { const a = x + i - o, b = y + j - o; if (a >= 0 && b >= 0 && a < size && b < size) cells[b * size + a] = c; } }
  function line(a, b) { const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), 1); for (let i = 0; i <= n; i++) dot(Math.round(a[0] + (b[0] - a[0]) * i / n), Math.round(a[1] + (b[1] - a[1]) * i / n)); }
  function flood(x, y, to, tol) {
    const from = cells[y * size + x]; if (from === to) return; const near = c => c === from || tol && c >= 0 && from >= 0 && Math.hypot((c >> 16) - (from >> 16), (c >> 8 & 255) - (from >> 8 & 255), (c & 255) - (from & 255)) < tol;
    const seen = new Uint8Array(size * size), st = [y * size + x]; seen[st[0]] = 1;
    while (st.length) { const i = st.pop(), a = i % size; cells[i] = to; for (const j of [a ? i - 1 : -1, a < size - 1 ? i + 1 : -1, i - size, i + size]) if (j >= 0 && j < seen.length && !seen[j] && near(cells[j])) { seen[j] = 1; st.push(j); } }
  }
  // 색 뽑기: 그린 칸이 먼저, 빈칸이면 뒤에 보이는 사진의 색
  function colorAt(p, c) {
    if (!inside(c)) return -1; const v = cells[c[1] * size + c[0]]; if (v >= 0) return v; if (!photo || P.o <= 0) return -1;
    const [x, y, w, h] = photoRect(size * V.s), i = Math.floor((p[0] - V.x - x) / w * photo.width), j = Math.floor((p[1] - V.y - y) / h * photo.height);
    if (i < 0 || j < 0 || i >= photo.width || j >= photo.height) return -1;
    const d = photo.getContext('2d').getImageData(i, j, 1, 1).data; return d[3] < 40 ? -1 : d[0] << 16 | d[1] << 8 | d[2];
  }
  // 한 손가락은 그리기, 두 손가락은 확대·이동
  const pts = new Map(); let last = null, pin = null, stroke = false;
  const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const cell = p => [Math.floor((p[0] - V.x) / V.s), Math.floor((p[1] - V.y) / V.s)], inside = c => c[0] >= 0 && c[1] >= 0 && c[0] < size && c[1] < size;
  const pinch = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; };
  cv.onpointerdown = e => {
    if (e.button > 0) return; try { cv.setPointerCapture(e.pointerId); } catch {} const p = at(e); pts.set(e.pointerId, p);
    if (pts.size === 2) { if (stroke) { [size, cells] = undo.pop(); stroke = false; } last = null; pin = pinch(); draw(); return; }
    if (pts.size > 2) return; const c = cell(p);
    if (tool === 'photo') { last = p; return; }
    if (tool === 'pick') { const k = colorAt(p, c); if (k >= 0) { setColor(k); setTool('pen'); } else toast('그린 칸이나 사진 위를 눌러 주세요.'); return; }
    if (tool === 'fill' || tool === 'wipe') { if (inside(c)) { push(); flood(...c, tool === 'fill' ? color : -1, tool === 'wipe' ? 60 : 0); draw(); save(); } return; }
    push(); stroke = true; last = c; dot(...c); draw();
  };
  cv.onpointermove = e => {
    if (!pts.has(e.pointerId)) return; const p = at(e); pts.set(e.pointerId, p);
    if (pts.size === 2 && pin) { const n = pinch(), k = n.d / (pin.d || 1); if (tool === 'photo' && photo) { P.s = Math.min(4, Math.max(.3, P.s * k)); P.x += (n.x - pin.x) / (V.s * size); P.y += (n.y - pin.y) / (V.s * size); $('ps').value = P.s * 100; } else { zoom(k, pin.x, pin.y); V.x += n.x - pin.x; V.y += n.y - pin.y; } pin = n; draw(); return; }
    if (!last) return;
    if (tool === 'photo') { P.x += (p[0] - last[0]) / (V.s * size); P.y += (p[1] - last[1]) / (V.s * size); last = p; draw(); return; }
    for (const ev of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const c = cell(at(ev)); line(last, c); last = c; } draw();
  };
  const end = e => { if (!pts.delete(e.pointerId)) return; if (pts.size < 2) pin = null; if (!pts.size) { if (stroke) save(); stroke = false; last = null; } };
  cv.onpointerup = end; cv.onpointercancel = end;
  function zoom(k, x, y) { const base = Math.min(W, H) * .94 / size, s = Math.min(Math.max(60, base * 4), Math.max(base * .6, V.s * k)); k = s / V.s; V.x = x - (x - V.x) * k; V.y = y - (y - V.y) * k; V.s = s; draw(); }
  cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * .0015), ...at(e)); }, { passive: false });
  $('zi').onclick = () => zoom(1.5, W / 2, H / 2); $('zo').onclick = () => zoom(1 / 1.5, W / 2, H / 2); $('zf').onclick = fit;

  $('sizes').innerHTML = PX.SIZES.map(n => `<button data-v="${n}">${n}칸</button>`).join('');
  $('pal').innerHTML = PX.PAL.map(c => `<button data-v="${c}" style="background:${c}" aria-label="색 ${c}"></button>`).join('');
  const seg = (id, v) => $(id).querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === String(v)));
  const marks = () => { seg('sizes', size); seg('tools', tool); seg('brush', brush); seg('pal', PX.hex(color)); };
  const setTool = t => { tool = t; marks(); draw(); }, setColor = c => { color = c; $('mix').value = PX.hex(c); marks(); };
  const pick = (id, f) => $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (b) f(b.dataset.v); });
  pick('tools', setTool); pick('brush', v => { brush = +v; marks(); });
  pick('pal', v => { setColor(PX.num(v)); if (tool !== 'fill') setTool('pen'); });
  pick('sizes', v => { v = +v; if (v === size) return; push(); cells = PX.resize(cells, size, v); size = v; marks(); fit(); save(); });
  $('mix').oninput = e => { setColor(PX.num(e.target.value)); if (tool !== 'fill') setTool('pen'); };
  $('undo').onclick = () => swap(undo, redo); $('redo').onclick = () => swap(redo, undo);
  $('clear').onclick = () => { push(); cells.fill(-1); draw(); save(); };
  addEventListener('keydown', e => { if ($('student').hidden || e.target.matches('input[type=text]') || !(e.ctrlKey || e.metaKey)) return; const k = e.key.toLowerCase(); if (k === 'z') { e.preventDefault(); e.shiftKey ? swap(redo, undo) : swap(undo, redo); } if (k === 'y') { e.preventDefault(); swap(redo, undo); } });

  // 파일 선택 버튼은 화면의 input을 손가락이 직접 누른다(스크립트로 대신 누르면 막히는 기기가 있다)
  function usePhoto(im) {
    const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height; if (!iw || !ih) throw new Error('size');
    const k = Math.min(1, 1400 / Math.max(iw, ih)), c = document.createElement('canvas'); c.width = Math.max(1, iw * k); c.height = Math.max(1, ih * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    photo = c; Object.assign(P, { s: 1, x: 0, y: 0 }); $('ps').value = 100; $('conv').disabled = false;
    if (P.o < .3) { P.o = .55; $('op').value = 55; } // '픽셀로 바꾸기' 뒤에는 0이라 새 사진이 안 보였다
    if (cells.reduce((s, c) => s + (c >= 0), 0) > size * size / 2) { setTool('photo'); toast('사진이 그림 뒤에 들어왔어요. 그림을 비치게 보여 줄게요.'); } else { draw(); toast('사진을 불러왔어요.'); }
  }
  async function openPhoto(f) {
    if (!f) return; if (!f.size) return toast('사진이 아직 기기에 없어요. 사진 앱에서 한 번 열어 본 뒤 다시 해 주세요.'); toast('사진을 여는 중이에요.');
    const u = URL.createObjectURL(f);
    try { usePhoto(await new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = u; })); }
    catch { try { usePhoto(await createImageBitmap(f)); } catch { toast('이 파일은 열 수 없어요. 사진을 화면 캡처해서 캡처한 그림을 골라 주세요.'); } }
    URL.revokeObjectURL(u);
  }
  $('file').onchange = e => { const f = e.target.files[0]; openPhoto(f).finally(() => { e.target.value = ''; }); };
  addEventListener('paste', e => { if ($('student').hidden) return; const f = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith('image/')); if (f) { e.preventDefault(); openPhoto(f); } });
  $('op').oninput = e => { P.o = e.target.value / 100; draw(); }; $('ps').oninput = e => { P.s = e.target.value / 100; draw(); };
  $('conv').onclick = () => {
    const k = 8, n = size * k, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(photo, ...photoRect(n));
    const d = x.getImageData(0, 0, n, n).data; push(); let o = new Int32Array(size * size);
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { let r = 0, gg = 0, b = 0, a = 0; for (let v = 0; v < k; v++) for (let u = 0; u < k; u++) { const p = ((j * k + v) * n + i * k + u) * 4, w = d[p + 3]; r += d[p] * w; gg += d[p + 1] * w; b += d[p + 2] * w; a += w; } o[j * size + i] = a < 255 * k * k * .4 ? -1 : Math.round(r / a) << 16 | Math.round(gg / a) << 8 | Math.round(b / a); }
    cells = PX.reduce(o, size > 48 ? 40 : 24); P.o = 0; $('op').value = 0; draw(); save(); toast('바꿨어요. ‘배경 지우기’로 배경을 톡 누르면 모양만 남아요.');
  };
  new ResizeObserver(() => { const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1; if (!r.width) return; const first = !W, ow = W, oh = H; W = r.width; H = r.height; cv.width = W * d; cv.height = H * d; if (first || Math.abs(W - ow) > 2 || Math.abs(H - oh) > 2) fit(); else draw(); }).observe(cv);
  marks();
  return { count: () => cells.reduce((s, c) => s + (c >= 0), 0), data: () => PX.encode(cells, size) };
})();
