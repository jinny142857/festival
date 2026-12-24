// 방·작품 저장소. 인터넷에 올리면 Neon 서버, 파일로 열면 이 기기 안에서만 도는 체험판
const loadJS = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('인터넷 연결을 확인해 주세요.')); document.head.append(s); });
const newCode = () => String(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000);

const Demo = () => {
  const K = 'pixel-night-demo'; let mem = null; const subs = new Set();
  const bc = 'BroadcastChannel' in self ? new BroadcastChannel(K) : null;
  const get = () => { try { return JSON.parse(localStorage.getItem(K)) || mem; } catch { return mem; } };
  const put = d => { mem = d; try { d ? localStorage.setItem(K, JSON.stringify(d)) : localStorage.removeItem(K); } catch {} subs.forEach(f => f()); bc?.postMessage(1); };
  if (bc) bc.onmessage = () => subs.forEach(f => f());
  const sub = f => { subs.add(f); f(); return () => subs.delete(f); };
  return {
    demo: true,
    async openRoom() { let d = get(); if (!d) { d = { code: newCode(), members: {}, works: [] }; put(d); } return d.code; },
    watchWorks: cb => sub(() => cb(get()?.works || [])), watchMembers: cb => sub(() => cb(Object.keys(get()?.members || {}).length)),
    async setStatus(w, s) { const d = get(); d.works.forEach(x => { if (x.id === w.id) x.status = s; }); put(d); },
    async remove(w) { const d = get(); d.works = d.works.filter(x => x.id !== w.id); put(d); },
    async endRoom() { put(null); },
    async join(code, name) { const d = get(); if (!d || d.code !== code) throw new Error('그런 방이 없어요. 코드를 다시 확인해 주세요.'); d.members.me = name; put(d); },
    async submit(w) { const d = get(); if (!d) throw new Error('수업이 끝났어요.'); d.works.push({ ...w, id: 'w' + Date.now(), uid: 'me', status: 'pending', ts: Date.now() }); put(d); },
    watchMine: cb => sub(() => cb((get()?.works || []).filter(w => w.uid === 'me'))),
  };
};

const Neon = () => {
  const K = 'pixel-night-teacher', S = 'pixel-night-student';
  const load = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const keep = (k, v) => { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch {} };
  let me = null, works = [], subs = { w: null, m: null, mine: null }, timer = 0, mt = 0, touched = Date.now(), slept = false;
  const call = async (what, o = {}) => {
    const r = await fetch('api/room', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...me, ...o, do: what }) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'HTTP ' + r.status), { status: r.status }); return j;
  };
  // 교사 화면은 2.5초마다 새 작품을 확인한다. 탭을 가리거나 1시간 동안 쓰지 않으면 쉬어서 무료 사용량을 아낀다.
  let running = null;
  const pull = () => running ||= (async () => {
    try {
      const mine = me, last = () => works.reduce((a, w) => Math.max(a, w.id), 0); let r = await call('watch', { after: last() }); if (mine !== me) return;
      // 한 번에 60개까지 오므로, 더 있으면 끝까지 이어서 받은 뒤에 화면에 알린다
      const got = [...r.fresh]; while (r.fresh.length >= 60) { r = await call('watch', { after: r.fresh.at(-1).id }); if (mine !== me) return; got.push(...r.fresh); }
      const st = new Map(r.all), had = works.map(w => w.id + w.status).join(); works = [...works, ...got].filter(w => st.has(w.id)).map(w => ({ ...w, status: st.get(w.id) }));
      if (got.length) touched = Date.now(); if (works.map(w => w.id + w.status).join() !== had || !subs.sent) { subs.sent = true; subs.w?.(works.slice()); } subs.m?.(r.members);
    } finally { running = null; }
  })();
  const beat = async () => { clearTimeout(timer); if (!subs.w) return; if (document.hidden || Date.now() - touched > 36e5) { slept = true; return; } slept = false; try { await pull(); } catch (e) { console.warn(e); } if (subs.w) { clearTimeout(timer); timer = setTimeout(beat, 2500); } };
  const wake = () => { touched = Date.now(); if (slept) { slept = false; beat(); mineBeat(); } };
  for (const e of ['pointerdown', 'pointermove', 'keydown']) addEventListener(e, wake); document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  const mineBeat = async () => { clearTimeout(mt); if (!subs.mine) return; if (document.hidden) { slept = true; return; } let wait = false; try { const r = await call('mine'); subs.mine?.(r.works); wait = r.works.some(w => w.status === 'pending'); } catch (e) { console.warn(e); wait = e.status !== 403; } if (wait && subs.mine) mt = setTimeout(mineBeat, 6000); };
  const after = async p => { await p; if (running) await running.catch(() => {}); await pull(); };
  return {
    demo: false,
    async openRoom(again) {
      const old = load(K); works = []; subs.sent = false;
      if (!again && old && (await call('resume', old)).ok) { me = old; return me.code; }
      const a = await window.askKey(again, old?.code); if (!a) throw Object.assign(new Error('취소'), { silent: true });
      me = null; me = again ? await call('reopen', a) : await call('open', a); keep(K, me); return me.code;
    },
    watchMembers(cb) { subs.m = cb; return () => subs.m = null; },
    watchWorks(cb) { subs.w = cb; beat(); return () => { subs.w = null; clearTimeout(timer); }; },
    setStatus: (w, status) => after(call('status', { id: w.id, status })), remove: w => after(call('remove', { id: w.id })),
    refresh: () => after(Promise.resolve()),
    async endRoom() { await call('end'); keep(K, null); me = null; works = []; },
    async join(code, name) { const s = load(S), r = await call('join', { code, name, token: s?.code === code ? s.token : undefined }); me = { code, token: r.token }; keep(S, me); },
    async submit(w) { await call('submit', { title: w.title, size: w.size, palette: w.palette, pixels: w.pixels }); mineBeat(); },
    watchMine(cb) { subs.mine = cb; mineBeat(); return () => { subs.mine = null; clearTimeout(mt); }; },
  };
};
const store = window.USE_SERVER && location.protocol.startsWith('http') ? Neon() : Demo();
