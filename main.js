{
const $ = i => document.getElementById(i), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
let tt; window.toast = m => { $('toast').textContent = m; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => $('toast').hidden = true, 3500); };
const ask = t => new Promise(r => { $('askT').textContent = t; const d = $('askDlg'); let v = false; $('askY').onclick = () => { v = true; d.close(); }; $('askN').onclick = () => d.close(); d.onclose = () => r(v); d.showModal(); });
window.askKey = (again, code = '') => new Promise(r => { const d = $('keyDlg'); let v = null; $('keyT').textContent = again ? '기존 방 이어 열기' : '새 수업 방 만들기'; $('tkey').value = ''; $('tkey').placeholder = '교사 비밀번호'; $('tcode').value = code; $('tcodeL').hidden = !again; $('keyF').onsubmit = e => { e.preventDefault(); const c = $('tcode').value.replace(/\D/g, ''); if (!$('tkey').value) return $('tkey').focus(); if (again && c.length !== 6) return $('tcode').focus(); v = { key: $('tkey').value, ...(again && { code: c }) }; d.close(); }; $('kx').onclick = () => d.close(); d.onclose = () => { $('tkey').value = ''; r(v); }; d.showModal(); });
const view = v => { for (const i of ['start', 'teacher', 'student']) $(i).hidden = i !== v; Show.run(v !== 'student'); };
const busy = async (b, f) => { b.disabled = true; try { await f(); } catch (e) { console.warn(e); if (!e.silent) toast(/[가-힣]/.test(e.message) ? e.message : '연결하지 못했어요. 잠시 뒤 다시 해 주세요.'); } b.disabled = false; };
const setSeg = (id, f) => $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; $(id).querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); f(b.dataset.v); });
const flip = (id, f) => $(id).onclick = () => { const v = $(id).classList.toggle('on'); $(id).setAttribute('aria-pressed', v); f(v); };
$('note').hidden = $('tryS').hidden = !store.demo;

/* 교사 */
let works = [], known = new Set(), first = true, turn = 0, mode = 'fire', timer = 0, code = '', offs = [], cache = new Map();
const playable = () => { const a = works.filter(w => w.status === 'approved'); return a.length ? a : PX.samples(); };
const next = () => { const a = playable(); return a[turn++ % a.length]; };
const url = () => location.href.split('#')[0] + '#join-' + code;
const openStage = (b, again) => busy(b, async () => {
  Show.sound.wake(); code = await store.openRoom(again); $('bcode').textContent = $('code').textContent = code; $('link').textContent = store.demo ? '체험판에서는 아래 막대의 ‘학생 화면 체험’을 누르면 바로 들어갈 수 있어요. 학생 기기로 접속하려면 인터넷에 올려야 해요.' : url();
  $('qr').hidden = store.demo; if (!store.demo) { if (!window.qrcode) await loadJS(window.QR_SRC || 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js'); const q = qrcode(0, 'M'); q.addData(url()); q.make(); $('qr').innerHTML = q.createSvgTag({ scalable: true, margin: 0 }); }
  view('teacher'); offs.forEach(f => f()); first = true; known = new Set();
  offs = [store.watchMembers(n => $('bn').textContent = `학생 ${n}명`), store.watchWorks(ws => { works = ws; list(); for (const w of ws) if (!known.has(w.id)) { known.add(w.id); if (!first && w.status === 'pending' && !$('teacher').hidden) toast(`${w.name}의 작품이 도착했어요.`); } first = false; })];
  $('roomDlg').showModal();
});
$('asTeacher').onclick = e => openStage(e.currentTarget, false); $('asResume').onclick = e => openStage(e.currentTarget, true); $('asResume').hidden = store.demo;
$('badge').onclick = () => $('roomDlg').showModal(); $('roomGo').onclick = () => $('roomDlg').close();
$('endRoom').onclick = async () => { $('roomDlg').close(); if (!await ask('작품을 모두 지우고 수업을 끝낼까요? 지운 작품은 되돌릴 수 없어요.')) return; busy($('endRoom'), async () => { offs.forEach(f => f()); offs = []; await store.endRoom(); works = []; list(); setAuto(0); $('auto').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === '0')); view('start'); }); };
function card(w) {
  const r = el('div', 'w'), c = el('canvas'); PX.paint(c, w); const i = el('div'), b = el('div'); i.append(el('b', '', w.title), el('small', '', `${w.name}, ${w.size}칸`), b);
  const btn = (t, cls, f) => { const x = el('button', cls, t); x.onclick = () => busy(x, async () => f()); b.append(x); };
  if (w.status === 'pending') { btn('승인', 'ok', () => store.setStatus(w, 'approved')); btn('돌려보내기', '', () => store.setStatus(w, 'returned')); }
  else { btn('띄우기', 'go', () => play(w)); if (!w.sample) btn('삭제', '', async () => { if (await ask(`‘${w.title}’ 작품을 지울까요?`)) await store.remove(w); }); }
  r.append(c, i); return r;
}
function list() {
  const p = works.filter(w => w.status === 'pending'), a = works.filter(w => w.status === 'approved'), L = $('list'), top = L.scrollTop; $('cnt').textContent = p.length; L.textContent = '';
  const h = el('h3', '', `기다리는 작품 ${p.length}`); if (p.length > 1) { const b = el('button', 'ok', '모두 승인'); b.onclick = () => busy(b, () => Promise.all(p.map(w => store.setStatus(w, 'approved')))); h.append(b); }
  L.append(h); p.length ? L.append(...p.map(card)) : L.append(el('p', 'empty', '새 작품이 오면 여기에 나타나요.'));
  L.append(el('h3', '', a.length ? `승인한 작품 ${a.length}` : '예시 작품')); if (!a.length) L.append(el('p', 'empty', '승인한 작품이 생기면 예시 대신 학생 작품이 떠요.')); L.append(...(a.length ? a : PX.samples()).map(card)); L.scrollTop = top;
}
$('expo').onclick = e => busy(e.currentTarget, async () => { await store.refresh?.(); const a = works.filter(w => w.status === 'approved'); if (!a.length) return toast('승인한 작품이 아직 없어요.'); const u = URL.createObjectURL(new Blob([JSON.stringify({ works: a.map(({ name, title, size, palette, pixels }) => ({ name, title, size, palette, pixels })) })], { type: 'application/json' })), l = el('a'); l.href = u; l.download = `픽셀 작품 ${a.length}개.json`; l.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); toast(`승인한 작품 ${a.length}개를 파일로 저장했어요.`); });
$('openBox').onclick = () => { $('box').hidden = !$('box').hidden; }; $('closeBox').onclick = () => $('box').hidden = true;
const play = (w, o) => { Show.sound.wake(); Show[mode](w, o); };
setSeg('mode', v => { festEnd(); mode = v; Show.sound.song(v); if (v === 'fire') Show.land(); else Show.clear(); });
$('one').onclick = () => play(next());
const setAuto = s => { clearInterval(timer); timer = 0; if (s) { let k = 0; const go = () => { if ($('teacher').hidden) return; play(next(), mode === 'fire' && s < 6 ? { slot: [0, 1, 2][k++ % 3] - 1, hold: 2.4 } : {}); }; go(); timer = setInterval(go, s * 1000); } };
setSeg('auto', v => setAuto(+v));
// 피날레 시간표: 승인한 작품을 모두 한 번씩. 무대와 영상이 같은 시간표를 쓴다
const plan = kind => {
  const a = playable(), jobs = [], at = (t, f) => jobs.push([t, f]);
  if (kind === 'fire') {
    const n = Math.max(6, a.length); for (let i = 0; i < n; i++) at(i * 1500, () => Show.fire(a[i % a.length], { slot: i % 3 - 1, hold: 2 }));
    for (let i = 0; i < n * 3; i++) at(300 + i * 500, () => Show.burst()); for (let i = 0; i < 9; i++) at(n * 1500 + 600 + i * 130, () => Show.burst(true)); return { jobs, total: n * 1500 + 6500 };
  } // 드론은 한 작품씩 변신하며 이어지고, 마지막에 마을로 내려간다
  const n = Math.max(4, a.length); for (let i = 0; i < n; i++) at(i ? 1000 + i * 5000 : 0, () => Show.drone(a[i % a.length])); at(n * 5000 + 2200, () => Show.land()); return { jobs, total: n * 5000 + 6000 };
};
let festJobs = [], lent = false;
const festEnd = () => { festJobs.forEach(clearTimeout); festJobs = []; $('fest').disabled = false; if (lent && $('mus').classList.contains('on')) $('mus').click(); lent = false; };
const calm = kind => { setAuto(0); $('auto').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === '0')); if (mode !== kind) $('mode').querySelector(`[data-v=${kind}]`).click(); festEnd(); };
const finale = kind => {
  Show.sound.wake(); calm(kind); const p = plan(kind); $('fest').disabled = true; if (kind === 'drone' && !$('mus').classList.contains('on')) { $('mus').click(); lent = true; }
  festJobs = [...p.jobs, [p.total, festEnd]].map(([t, f]) => setTimeout(f, t)); return p.total;
};
const chooseFinale = rec => new Promise(r => { const d = $('finDlg'), t = k => { const s = Math.round(plan(k).total / 1000); return s < 60 ? `약 ${s}초` : `약 ${Math.floor(s / 60)}분 ${s % 60}초`; }; let v = ''; $('finT').textContent = rec ? '어떤 피날레를 저장할까요?' : '어떤 피날레로 할까요?'; const ok = works.filter(w => w.status === 'approved').length, wait = works.filter(w => w.status === 'pending').length; $('finP').textContent = `${ok ? `승인한 작품 ${ok}개가 모두 나와요.` : '승인한 작품이 없어서 예시 작품이 나와요.'}${wait ? ` 아직 승인하지 않은 ${wait}개는 빠져요.` : ''} 길이: 불꽃놀이 ${t('fire')}, 드론쇼 ${t('drone')}`; $('finM').hidden = !(rec && Show.canFilm()); $('finMus').checked = true; $('finF').onclick = () => { v = 'fire'; d.close(); }; $('finD').onclick = () => { v = 'drone'; d.close(); }; $('finX').onclick = () => d.close(); d.onclose = () => r(v); d.showModal(); });
$('fest').onclick = async () => { const k = await chooseFinale(false); if (k) finale(k); };
// 피날레 영상 저장: 한 장면씩 그려 완성하고, 끝나면 미리 보고 내려받는다
let recStop = null, vurl = '';
const showFilm = (f, kind) => { if (!f.size) throw new Error('empty'); if (vurl) URL.revokeObjectURL(vurl); vurl = URL.createObjectURL(f); const d = new Date(), z = n => String(n).padStart(2, '0'); $('vid').src = vurl; $('vdl').href = vurl; $('vdl').download = `픽셀 밤하늘 축제 ${kind === 'fire' ? '불꽃놀이' : '드론쇼'} ${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}.${f.type.includes('mp4') ? 'mp4' : 'webm'}`; $('vidDlg').showModal(); };
$('rec').onclick = async () => {
  if (recStop) return recStop(); if ($('fest').disabled) return toast('피날레가 끝난 뒤 눌러 주세요.'); try { await store.refresh?.(); } catch (e) { console.warn(e); return toast('작품을 다 불러오지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.'); } const kind = await chooseFinale(true); if (!kind) return; $('box').hidden = true;
  if (!Show.canFilm()) return recordLive(kind);
  calm(kind); const p = plan(kind), d = $('filmDlg'), t0 = Date.now(); let stop = false; $('filmX').onclick = () => { stop = true; }; d.oncancel = e => { e.preventDefault(); stop = true; };
  const progress = (v, note) => { $('filmB').value = v; const s = (Date.now() - t0) / 1000, left = v > .03 ? Math.ceil(s / v - s) : 0; $('filmP').textContent = note ? `${Math.floor(v * 100)}%, ${note}` : `${Math.floor(v * 100)}%${left ? `, 약 ${left < 60 ? left + '초' : Math.ceil(left / 60) + '분'} 남음` : ''}`; };
  const guard = e => { e.preventDefault(); e.returnValue = ''; }; addEventListener('beforeunload', guard); // 만드는 중에 실수로 닫히지 않게 묻는다
  progress(0); d.showModal(); let f = null, err = null; try { f = await Show.film({ kind, music: $('finMus').checked, jobs: p.jobs, total: p.total, progress, stopped: () => stop }); } catch (e) { console.warn(e); err = e; }
  removeEventListener('beforeunload', guard); d.close(); try { if (f) showFilm(f, kind); else if (err) toast('영상을 만들지 못했어요. 크롬에서 다시 해 주세요.'); } catch (e) { console.warn(e); toast('영상을 만들지 못했어요. 다시 해 주세요.'); }
};
// 한 장면씩 만들 수 없는 옛 브라우저에서만 쓰는 실시간 녹화. 한 번 더 누르면 거기까지 저장한다
const recordLive = async kind => {
  Show.sound.wake(); Show.reset(); let r; try { r = Show.record(); } catch (e) { console.warn(e); return toast('이 브라우저에서는 영상을 저장할 수 없어요. 크롬에서 열어 주세요.'); }
  const total = finale(kind), t0 = Date.now(), b = $('rec'); b.classList.add('live'); toast('녹화를 시작했어요. 끝날 때까지 이 탭을 그대로 두세요.');
  const tick = () => b.textContent = `녹화 중 ${Math.max(0, Math.ceil((total - Date.now() + t0) / 1000))}초`; tick(); const iv = setInterval(tick, 500);
  await new Promise(ok => { const t = setTimeout(ok, total); recStop = () => { clearTimeout(t); ok(); }; });
  clearInterval(iv); recStop = null; b.disabled = true; b.textContent = '저장 준비 중';
  try { const f = await r.stop(); festEnd(); showFilm(f, kind); } catch (e) { console.warn(e); toast('영상을 만들지 못했어요. 한 번 더 해 주세요.'); }
  b.disabled = false; b.classList.remove('live'); b.textContent = '피날레 영상 저장';
};
$('vx').onclick = () => $('vidDlg').close(); $('vidDlg').onclose = () => $('vid').pause();
setSeg('label', v => Show.label(+v)); flip('snd', v => Show.sound.fx(v)); flip('mus', v => Show.sound.music(v)); flip('hq', v => Show.quality(v));
$('full').onclick = () => { const d = document; (d.fullscreenElement ? d.exitFullscreen() : d.documentElement.requestFullscreen?.() || Promise.reject()).catch(() => toast('이 화면에서는 전체 화면을 쓸 수 없어요. F11을 눌러 보세요.')); };
let idle; const wake = () => { $('teacher').classList.remove('quiet'); clearTimeout(idle); idle = setTimeout(() => { if (document.fullscreenElement && $('box').hidden && !document.querySelector('dialog[open]')) $('teacher').classList.add('quiet'); }, 4000); };
for (const e of ['pointermove', 'pointerdown', 'keydown']) addEventListener(e, wake);

/* 학생 */
let me = '', offMine;
const enter = () => { $('jerr').textContent = ''; $('joinDlg').showModal(); };
$('asStudent').onclick = enter; $('jx').onclick = () => $('joinDlg').close();
const joined = () => { view('student'); $('who').textContent = `${me}의 그림판`; $('back').hidden = !(store.demo && code); offMine?.(); offMine = store.watchMine(ws => { const m = $('mine'); m.textContent = ''; if (!ws.length) m.append(el('span', '', '아직 보낸 작품이 없어요.')); for (const w of ws) { const d = el('div'); d.append(el('span', '', w.title), el('b', '', { pending: '기다리는 중', approved: '하늘에 떠요', returned: '고쳐서 다시 보내요' }[w.status])); m.append(d); } }); };
$('joinF').onsubmit = async e => { e.preventDefault(); const c = $('jcode').value.replace(/\D/g, ''), n = $('jname').value.trim(), b = e.submitter || $('joinF').querySelector('.go'); $('jerr').textContent = ''; if (c.length !== 6) return $('jerr').textContent = '코드는 숫자 6자리예요.'; if (!n) return $('jerr').textContent = '별명을 적어 주세요.';
  b.disabled = true; try { await store.join(c, n); me = n; try { sessionStorage.setItem('pixel-night-me', n); } catch {} $('joinDlg').close(); joined(); } catch (x) { console.warn(x); $('jerr').textContent = /[가-힣]/.test(x.message) ? x.message : '연결하지 못했어요. 다시 해 주세요.'; } b.disabled = false; };
$('tryS').onclick = async () => { $('jcode').value = code; if (me) { joined(); return; } $('jname').value = '하늘이'; enter(); };
$('back').onclick = () => view('teacher');
$('send').onclick = () => { if (Draw.count() < 5) return toast('그림을 조금 더 그려 주세요.'); $('sendDlg').showModal(); $('wtitle').focus(); }; $('sx').onclick = () => $('sendDlg').close();
$('sendF').onsubmit = e => { e.preventDefault(); const t = $('wtitle').value.trim(); if (!t) return $('wtitle').focus(); busy(e.submitter || $('send'), async () => { await store.submit({ ...Draw.data(), name: me, title: t }); $('sendDlg').close(); $('wtitle').value = ''; toast('선생님께 보냈어요!'); }); };

const m = location.hash.match(/^#join-(\d{6})$/); if (m) { $('jcode').value = m[1]; try { $('jname').value = sessionStorage.getItem('pixel-night-me') || ''; } catch {} enter(); }
view('start');
// 첫 화면: 제목 양옆으로 예시 작품이 번갈아 떠오른다
Show.boot().then(() => { let k = 0; const go = () => { if (!$('start').hidden && !document.hidden && Show.wide()) Show.fire(PX.samples()[k % 5], { slot: k % 2 ? -1 : 1, hold: 4, quiet: true }); k++; }; go(); setInterval(go, 4500); });
}
