// 겨울 마을 무대와 불꽃놀이·드론쇼 연출 (three.js)
const Show = (() => {
  const cvs = document.getElementById('sky'), tags = document.getElementById('tags'), FOV = 45, ZA = -20;
  let T, R, scene, cam, clock = 0, prev = 0, active = true, ready = false, labelMode = 2, dots = [], shows = [], fleet = null, flash = null, U = {}, hi = true, raf = 0;
  const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);

  /* ---------- 소리 ---------- */
  const sound = (() => {
    let film = null, ac, master, noise, on = true, mus = false, mt = 0, step = 0;
    const now = () => film ? film.t : ac.currentTime;
    const wake = () => { if (film) return; try { if (!ac) { ac = new (window.AudioContext || webkitAudioContext)(); master = ac.createDynamicsCompressor(); master.connect(ac.destination); noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } ac.resume(); } catch {} };
    const env = (v, t, a, d) => { const g = ac.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); g.connect(master); return g; };
    const hiss = (t, v, f, d, type = 'lowpass') => { const s = ac.createBufferSource(), q = ac.createBiquadFilter(); s.buffer = noise; q.type = type; q.frequency.setValueAtTime(f, t); if (type === 'lowpass') q.frequency.exponentialRampToValueAtTime(60, t + d); s.connect(q).connect(env(v, t, .005, d)); s.start(t, rnd(1)); s.stop(t + d + .1); };
    const tone = (t, f, f2, v, a, d, type = 'sine') => { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + a + d); o.connect(env(v, t, a, d)); o.start(t); o.stop(t + a + d + .1); };
    const ok = () => on && ac && (film || ac.state === 'running');
    // 배경음악 두 곡(모두 이 앱을 위해 만든 곡): 불꽃놀이는 오르골, 드론쇼는 신시사이저
    const N = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.7];
    const pad = (t, f, v, d) => { const o = ac.createOscillator(), q = ac.createBiquadFilter(), g = env(v, t, d * .35, d * .85); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = rnd(-8, 8); q.type = 'lowpass'; q.frequency.setValueAtTime(350, t); q.frequency.linearRampToValueAtTime(1100, t + d * .5); q.frequency.linearRampToValueAtTime(400, t + d * 1.2); o.connect(q).connect(g); o.start(t); o.stop(t + d * 1.25); };
    const SKY = [[220, 261.63, 329.63, 493.88], [174.61, 261.63, 329.63, 440], [196, 261.63, 329.63, 392], [196, 246.94, 293.66, 440]], ARP = [0, 2, 1, 3, 2, 3, 1, 2], TUNE = [659.25, 0, 0, 783.99, 0, 0, 880, 0, 0, 0, 783.99, 0, 659.25, 0, 587.33, 0];
    const songs = {
      fire: [.3, (k, t) => { const b = k % 16; if (b % 8 === 0) for (const f of [[261.6, 392], [220, 329.6], [174.6, 261.6], [196, 293.7]][Math.floor(k / 16) % 4]) tone(t, f, f, .035, .1, 2.6); if (b % 2 === 0 || Math.random() < .3) { const f = N[(k * 3 + Math.floor(rnd(3))) % 7]; tone(t, f, f, .05, .005, 1.1); tone(t, f * 2, f * 2, .014, .005, .6); } }],
      drone: [.136, (k, t) => { const b = k % 16, bar = Math.floor(k / 16), c = SKY[bar % 4];
        if (!b) for (const f of c) { pad(t, f, .022, 2.2); pad(t, f * 1.003, .016, 2.2); }
        const f = c[ARP[k % 8]] * (b > 7 ? 2 : 1) * 2; tone(t, f, f, b % 4 ? .022 : .034, .004, .32, 'triangle'); tone(t + .204, f, f, .009, .004, .3, 'triangle');
        if (b === 0 || b === 6 || b === 10) tone(t, c[0] / 2, c[0] / 2, .12, .01, .34);
        if (bar > 1) { if (b % 8 === 0) tone(t, 125, 44, .24, .003, .2); if (b % 4 === 2) hiss(t, .018, 7500, .05, 'highpass'); }
        if (bar > 3 && bar % 8 > 3 && TUNE[b]) { const m = TUNE[b] * (bar % 4 === 3 ? .75 : 1); tone(t, m, m, .05, .02, .7); tone(t + .27, m, m, .016, .02, .6); } }],
    };
    let song = 'fire', nextT = 0;
    const tick = () => { if (!(film ? film.music : mus) || !ac || !film && ac.state !== 'running') return; const [d, play] = songs[song], n = now(); if (nextT < n) nextT = n + .06; while (nextT < n + .35) { play(step++, nextT); nextT += d; } };
    return { wake,
      // 영상용: 소리를 실제로 틀지 않고 같은 시간표로 따로 계산한다
      film: (kind, music, secs) => {
        // 4초씩 나눠 계산해 이어 붙인다. 통째로 하면 작품 수에 따라 시간이 크게 늘어난다
        const SR = 48000, SEG = 4, TAIL = 5, old = { ac, master, song, step, nextT }, len = Math.ceil(secs * SR), mix = [new Float32Array(len), new Float32Array(len)], jobs = []; let base = 0;
        if (!noise) { noise = new AudioBuffer({ length: SR * 2, sampleRate: SR }); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
        const open = () => { ac = new OfflineAudioContext(2, (SEG + TAIL) * SR, SR); master = ac.destination; }, shut = () => { const at = base * SR; jobs.push(ac.startRendering().then(b => { for (let k = 0; k < 2; k++) { const d = b.getChannelData(k), m = mix[k], n = Math.min(d.length, len - at); for (let i = 0; i < n; i++) m[at + i] += d[i]; } })); jobs.at(-1).catch(() => {}); };
        song = kind; step = 0; nextT = 0; open(); film = { t: 0, music }; const end = () => { if (!film) return; film = null; ({ ac, master, song, step, nextT } = old); };
        return { at: t => { while (t >= base + SEG) { shut(); base += SEG; nextT -= SEG; open(); } film.t = t - base; tick(); }, end,
          render: async () => { shut(); end(); await Promise.all(jobs); const o = new OfflineAudioContext(2, len, SR), b = o.createBuffer(2, len, SR), q = o.createBufferSource(); mix.forEach((m, k) => b.copyToChannel(m, k)); q.buffer = b; q.connect(o.createDynamicsCompressor()).connect(o.destination); q.start(); return o.startRendering(); } };
      },
      tap: () => { const d = ac.createMediaStreamDestination(); master.connect(d); return [d.stream.getAudioTracks()[0], () => master.disconnect(d)]; }, fx: v => on = v, music: v => { mus = v; wake(); clearInterval(mt); step = 0; nextT = 0; if (v) mt = setInterval(() => film || tick(), 60); }, song: v => { if (v !== song) { song = v; step = 0; nextT = ac ? now() + .5 : 0; } },
      launch: () => ok() && tone(now(), 420, 1500, .035, .2, .9), boom: (v = 1) => { if (!ok()) return; const t = now(); hiss(t, .5 * v, 900, 1.1); tone(t, 110, 38, .5 * v, .005, .5); for (let i = 0; i < 16; i++) hiss(t + .5 + rnd(1.4), .05 * v, 4500, .03, 'highpass'); },
      hum: () => { if (!ok()) return; const t = now(); for (const f of [180, 183, 271]) tone(t, f * .7, f, .022, .8, 2.2, 'triangle'); } };
  })();

  /* ---------- 마을 ---------- */
  function village() {
    const G = T, add = (geo, mat, x = 0, y = 0, z = 0, p = scene) => { const m = new G.Mesh(geo, mat); m.position.set(x, y, z); p.add(m); return m; };
    const L = (c, o = {}) => new G.MeshLambertMaterial({ color: c, flatShading: true, ...o }), glow = c => new G.MeshBasicMaterial({ color: c, fog: false });
    // 하늘
    const sky = add(new G.PlaneGeometry(2, 2), new G.ShaderMaterial({ depthWrite: false, depthTest: false, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}',
      fragmentShader: 'varying vec2 v;void main(){float y=v.y;vec3 a=vec3(.56,.36,.58),b=vec3(.19,.22,.50),c=vec3(.055,.10,.32),d=vec3(.015,.03,.13);vec3 k=mix(a,b,smoothstep(.30,.50,y));k=mix(k,c,smoothstep(.46,.76,y));k=mix(k,d,smoothstep(.72,1.05,y));k*=1.-.35*pow(abs(v.x-.5)*2.,2.5);gl_FragColor=vec4(k,1.);}' })); sky.renderOrder = -10; sky.frustumCulled = false;
    scene.fog = new G.Fog('#3a3673', 45, 190);
    scene.add(new G.HemisphereLight('#8fa4ff', '#3b3a78', .95)); const moonL = new G.DirectionalLight('#c5d4ff', 1.5); moonL.position.set(-30, 40, 20); scene.add(moonL);
    flash = new G.PointLight('#fff', 0, 160, 1.1); flash.position.set(0, 18, 4); scene.add(flash);
    // 산: 뒤로 갈수록 밝게
    for (const [z, h, c, s] of [[-120, 17, '#4a4486', 1.3], [-85, 10, '#30316e', 4.1], [-55, 5, '#23285f', 8.2]]) { const sh = new G.Shape(); sh.moveTo(-170, -20); for (let x = -170; x <= 170; x += 5) sh.lineTo(x, h * (.55 + .45 * Math.sin(x * .035 + s) + .22 * Math.sin(x * .09 + s * 2))); sh.lineTo(170, -20); add(new G.ShapeGeometry(sh), new G.MeshBasicMaterial({ color: c, fog: false }), 0, 0, z); }
    // 눈밭
    const gg = new G.PlaneGeometry(260, 110, 60, 26); gg.rotateX(-Math.PI / 2); const gp = gg.attributes.position; for (let i = 0; i < gp.count; i++) gp.setY(i, Math.sin(gp.getX(i) * .13) * .35 + Math.sin(gp.getZ(i) * .21 + gp.getX(i) * .05) * .3); gg.computeVertexNormals(); add(gg, L('#aebdf2'), 0, -.4, -12);
    const snow = L('#e6edff'), win = glow('#ffd27a'), wood = L('#4a2f3d'), box = new G.BoxGeometry(1, 1, 1), ptc = [];
    const bulb = (x, y, z, c, s) => ptc.push([x, y, z, c, s]), C = ['#ff5a4d', '#ffd257', '#5fe08a', '#5cb8ff', '#ff86cf'];
    const M = (g, mat, sx, sy, sz, x, y, z) => { const m = add(box, mat, x, y, z, g); m.scale.set(sx, sy, sz); return m; };
    function house(x, z, w, h, d, ry, col, roof) {
      const g = new G.Group(); g.position.set(x, -.3, z); g.rotation.y = ry; scene.add(g); M(g, L(col), w, h, d, 0, h / 2, 0);
      const rh = w * .5, s = new G.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, rh); add(new G.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }), L(col), 0, h, -d / 2, g);
      const len = Math.hypot(w / 2, rh) + .7, a = Math.atan2(rh, w / 2);
      for (const k of [-1, 1]) { const r = M(g, L(roof), len, .22, d + 1, k * w * .27, h + rh * .46, 0); r.rotation.z = -k * a; const q = M(g, snow, len * .98, .26, d + 1.05, k * w * .27 + k * .12, h + rh * .46 + .22, 0); q.rotation.z = -k * a; }
      M(g, wood, .9, 1.7, .1, 0, .85, d / 2 + .03); M(g, win, .4, .4, .12, 0, 1.25, d / 2 + .05);
      const n = w > 5 ? 2 : 1; for (const k of [-1, 1]) for (let f = 0; f < (h > 4 ? 2 : 1); f++) { const X = k * w * .3, Y = 1.5 + f * 2; M(g, wood, 1.25, 1.25, .08, X, Y, d / 2 + .02); for (const i of [-1, 1]) for (const j of [-1, 1]) M(g, win, .46, .46, .1, X + i * .27, Y + j * .27, d / 2 + .05); M(g, snow, 1.4, .14, .3, X, Y - .68, d / 2 + .1); }
      const rw = add(new G.CircleGeometry(.42, 18), win, 0, h + rh * .38, d / 2 + .03, g); M(g, L('#6b4250'), .8, 1.9, .8, w * .26, h + rh * .85, -d * .15); M(g, snow, 1, .22, 1, w * .26, h + rh * .85 + 1, -d * .15);
      g.updateMatrixWorld(); const v = new G.Vector3(); for (const k of [-1, 1]) for (let i = 0; i <= 7; i++) { const t = i / 7; v.set(k * (w / 2 + .5) * (1 - t), h + rh * t - .5 * (1 - t) + .1, d / 2 + .62); g.localToWorld(v); bulb(v.x, v.y, v.z, C[(i + (k > 0 ? 2 : 0)) % 5], .62); }
      v.set(w * .26, h + rh * .85 + 1.3, -d * .15); g.localToWorld(v); return v.clone();
    }
    const H = [[-17, 9, 7, 4.4, 6, .35, '#7d3b45', '#4b3158'], [-8.5, 13, 5, 2.9, 5, .2, '#87604f', '#39305c'], [16, 9, 7, 3.2, 6, -.32, '#8c3f3f', '#4b3158'], [9, 14, 5, 2.7, 5, -.15, '#54618f', '#39305c'], [-9, -4, 4.6, 3, 4, .15, '#5c4a78', '#352c57'], [8.5, -4, 5, 4.4, 4, -.1, '#7d3b45', '#352c57'], [17.5, -7, 6, 3, 5, -.25, '#566393', '#352c57'], [-29, 6, 7, 4.4, 6, .5, '#54618f', '#39305c'], [29, 5, 7, 4.2, 6, -.5, '#87604f', '#39305c'], [-24, -9, 5, 3, 4, .3, '#8c3f3f', '#352c57']];
    const chim = H.map(h => house(...h));
    // 교회
    { const g = new G.Group(); g.position.set(-15.5, -.3, -10); scene.add(g); const w = L('#6d78ab'); M(g, w, 3, 7, 3, 0, 3.5, 0); const s = add(new G.ConeGeometry(2.4, 4.6, 4), L('#3a3468'), 0, 9.2, 0, g); s.rotation.y = Math.PI / 4; add(new G.CircleGeometry(.75, 24), glow('#fff1cf'), 0, 5.4, 1.53, g); M(g, wood, .1, .5, .05, 0, 5.6, 1.56); M(g, wood, .36, .1, .05, .16, 5.4, 1.56); for (const k of [-.6, .6]) M(g, win, .5, 1.5, .08, k, 2.4, 1.52); }
    // 전나무 숲
    const spots = []; let sd = 7; const sr = () => (sd = sd * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 130; i++) { const x = (sr() - .5) * 150, z = -46 + sr() * 30; spots.push([x, z, 1 + sr() * 1.1]); } for (const s of [[-24, 13, 1.1], [-36, 10, 1.5], [24, 12, 1.2], [37, 9, 1.5], [-22, -2, 1.2], [24, -1, 1.2], [-33, -3, 1.5], [36, -4, 1.4], [4.5, -11, 1], [-4, -13, 1.1]]) spots.push(s);
    const o = new G.Object3D(); for (let k = 0; k < 3; k++) for (const top of [0, 1]) { const im = new G.InstancedMesh(new G.ConeGeometry(top ? 1.02 - k * .24 : 1.75 - k * .42, top ? 1.1 : 2.1, 7), top ? snow : L('#23507a'), spots.length); spots.forEach(([x, z, s], i) => { o.position.set(x, (1.3 + k * 1.25 + (top ? .52 : 0)) * s - .3, z); o.scale.setScalar(s); o.rotation.y = i; o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); scene.add(im); }
    // 광장의 큰 트리
    { const X = 0, Z = 0; M(scene, wood, 1.1, 1.6, 1.1, X, .5, Z); for (let k = 0; k < 5; k++) { const r = 3.7 - k * .68, y = 1.9 + k * 1.45; add(new G.ConeGeometry(r, 2.6, 12), L('#1f6a55'), X, y, Z); } for (let i = 0; i < 150; i++) { const t = i / 150, y = .9 + t * 8, a = i * 2.4, r = 3.75 * (1 - t) + .12; bulb(X + Math.cos(a) * r, y, Z + Math.sin(a) * r, C[i % 5], i % 6 ? .55 : .95); }
      const s = new G.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .42 : 1; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } add(new G.ShapeGeometry(s), glow('#ffe9a0'), X, 9.5, Z + .1); bulb(X, 9.5, Z + .3, '#ffd257', 5); }
    // 가로등
    for (const [x, z] of [[-4.6, 9], [4.6, 9], [-12.5, 3], [12.5, 3], [-22.5, 16], [22.5, 16]]) { M(scene, wood, .16, 3.2, .16, x, 1.3, z); M(scene, win, .42, .55, .42, x, 3.1, z); M(scene, snow, .6, .16, .6, x, 3.46, z); bulb(x, 3.1, z, '#ffb65c', 5.2); bulb(x, .1, z + .3, '#ff9d4a', 3); }
    for (const [x, z] of [[-7.5, 5.5], [7.5, 5.5]]) { const l = new G.PointLight('#ffa552', 26, 16, 1.6); l.position.set(x, 3, z); scene.add(l); }
    // 눈사람
    { for (const [r, y] of [[.95, .4], [.66, 1.65], [.46, 2.55]]) add(new G.SphereGeometry(r, 12, 9), snow, -3.6, y, 12); M(scene, L('#e9523c'), 1.05, .2, 1.05, -3.6, 2.12, 12); const n = add(new G.ConeGeometry(.09, .5, 6), glow('#ff8a3c'), -3.6, 2.55, 12.6); n.rotation.x = Math.PI / 2; for (const k of [-1, 1]) add(new G.SphereGeometry(.07, 6, 6), L('#111'), -3.6 + k * .17, 2.7, 12.42); }
    // 달
    { const p = ray(-.56, .6, -115); add(new G.CircleGeometry(4.2, 48), glow('#fff6de'), p.x, p.y, -115); bulb(p.x, p.y, -114, '#8fa0e8', 46); }
    pts(ptc.map(p => p.slice(0, 3)), ptc.map(p => p[3]), ptc.map(p => p[4]), 1);
    const st = [...Array(650)].map(() => { const p = ray(rnd(-1.1, 1.1), rnd(-.25, 1), -118); return [p.x, p.y, p.z]; }); pts(st, st.map(() => ['#fff', '#cfdcff', '#ffe8c4'][Math.floor(rnd(3))]), st.map(() => Math.random() < .06 ? 2.6 : rnd(.5, 1.2)), 2);
    // 연기와 눈
    const sm = []; for (const c of chim) for (let i = 0; i < 12; i++) sm.push([c.x, c.y, c.z]); pts(sm, sm.map(() => '#aab4e6'), sm.map((_, i) => .5 + i % 12 / 12), 3);
    const fl = [...Array(520)].map(() => [rnd(-45, 45), rnd(0, 40), rnd(-30, 28)]); pts(fl, fl.map(() => '#fff'), fl.map(() => rnd(.18, .42)), 4);
  }
  const ray = (nx, ny, z) => { const v = new T.Vector3(nx, ny, .5).unproject(cam).sub(cam.position); return v.multiplyScalar((z - cam.position.z) / v.z).add(cam.position); };
  const FRAG = 'varying vec4 vC;void main(){float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;float h=1.-d,k=smoothstep(.62,.42,d);gl_FragColor=vec4(vC.rgb*(k+h*h*.4*(1.-k))+vec3(smoothstep(.3,0.,d)*.12),k)*vC.a;}';
  const SOFT = 'varying vec4 vC;void main(){float h=max(0.,1.-length(gl_PointCoord-.5)*2.);gl_FragColor=vec4(vC.rgb*h*h*vC.a,1.);}';
  function mat(vs, fs, u) { return new T.ShaderMaterial({ uniforms: { uT: U.t, uPx: U.px, ...u }, vertexShader: 'uniform float uT,uPx;varying vec4 vC;' + vs, fragmentShader: fs, transparent: true, depthWrite: false, ...(fs === FRAG ? { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor } : { blending: T.AdditiveBlending }) }); }
  const attr = (g, n, a, k) => g.setAttribute(n, new T.BufferAttribute(a, k));
  const cloud = (g, m) => { const p = new T.Points(g, m); p.frustumCulled = false; p.renderOrder = 5; scene.add(p); return p; };
  const drop = p => { scene.remove(p); p.geometry.dispose(); p.material.dispose(); };
  // 종류: 1 전구 2 별 3 연기 4 눈송이
  function pts(pos, col, sz, kind) {
    const n = pos.length, g = new T.BufferGeometry(), c = new Float32Array(n * 3), k = new T.Color(); col.forEach((h, i) => { k.set(h); k.convertLinearToSRGB(); c.set([k.r, k.g, k.b], i * 3); });
    attr(g, 'position', new Float32Array(pos.flat()), 3); attr(g, 'aC', c, 3); attr(g, 'aS', new Float32Array(sz), 1);
    const body = { 1: 'a=.8+.2*sin(uT*2.+position.x*7.+position.y*5.);s*=1.25;if(aS>2.)a=.5;', 2: 'a=.55+.45*sin(uT*1.3+position.x*3.+position.y);', 3: 'float f=fract(aS*2.+uT*.07);p.y+=f*6.;p.x+=sin(f*5.+position.x+uT*.3)*.5*f+f*1.2;s=.7+f*2.;a=.17*sin(f*3.14);', 4: 'p.y=mod(p.y-uT*(.7+aS*2.),40.);p.x+=sin(uT*.6+position.z)*.8;a=.7;' }[kind];
    cloud(g, mat(`attribute vec3 aC;attribute float aS;void main(){vec3 p=position;float a=1.,s=aS;${body}vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=max(1.5,s*uPx/-m.z);vC=vec4(aC,a);}`, kind === 1 || kind === 2 ? SOFT.replace('h*h*vC.a', '(h*h*.8+smoothstep(.55,1.,h))*vC.a') : SOFT));
  }

  /* ---------- 그림을 입자로 ---------- */
  // 어두운 색은 밤하늘에서 보이도록 밝힌다
  function bright(c) { let r = (c >> 16) / 255, g = (c >> 8 & 255) / 255, b = (c & 255) / 255; const l = .3 * r + .59 * g + .11 * b, need = .3; if (l < need) { const k = (need - l) / need; r += (.26 - r) * k * .8; g += (.28 - g) * k * .8; b += (.62 - b) * k; } return [r, g, b]; }
  function shrink(c, n, m) { const o = new Int32Array(m * m).fill(-1); for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { let r = 0, g = 0, b = 0, k = 0, t = 0; for (let j = Math.floor(y * n / m); j < Math.floor((y + 1) * n / m); j++) for (let i = Math.floor(x * n / m); i < Math.floor((x + 1) * n / m); i++) { t++; const v = c[j * n + i]; if (v >= 0) { r += v >> 16; g += v >> 8 & 255; b += v & 255; k++; } } if (k * 2 >= t && k) o[y * m + x] = Math.round(r / k) << 16 | Math.round(g / k) << 8 | Math.round(b / k); } return o; }
  function sparks(w, drone) {
    let c = PX.decode(w), n = w.size; if (drone && n > 48) { c = shrink(c, n, 48); n = 48; }
    const sub = drone ? (n <= 16 ? 2 : 1) : n <= 12 ? 4 : n <= 16 ? 3 : n <= 32 ? 2 : 1, N = n * sub, out = []; let x0 = n, x1 = 0, y0 = n, y1 = 0;
    for (let i = 0; i < c.length; i++) if (c[i] >= 0) { const x = i % n, y = i / n | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const cx = (x0 + x1 + 1) / 2, cy = (y0 + y1 + 1) / 2, span = Math.max(x1 - x0 + 1, y1 - y0 + 1, n * .5); // 그린 부분이 가운데 오게
    for (let i = 0; i < c.length; i++) if (c[i] >= 0) { const k = bright(c[i]); for (let a = 0; a < sub; a++) for (let b = 0; b < sub; b++) out.push([(i % n + (a + .5) / sub - cx) / span, -((i / n | 0) + (b + .5) / sub - cy) / span, ...k]); }
    return { list: out, cell: 1 / (span * sub), h: (y1 - y0 + 1) / span };
  }
  const place = (slot, small, low) => { const e = cam.aspect, top = ray(0, low ? .28 : .9, ZA).y, bot = ray(0, low ? -.24 : -.14, ZA).y, hw = ray(1, 0, ZA).x; let S = Math.min(top - bot, hw * 1.8) * (small ? .62 : 1), c = new T.Vector3(0, (top + bot) / 2, ZA); if (small) { S = Math.min(S, hw * .62); c.x = slot * hw * .6; c.y += (slot ? .12 : -.06) * (top - bot); } return { c, S }; };
  function tag(w, c, S, h) { const d = document.createElement('div'); d.className = 'tag'; d.w = w; const v = new T.Vector3(c.x, c.y - S * h / 2 - .5, ZA).project(cam); d.style.left = (v.x + 1) * 50 + '%'; d.style.top = (1 - v.y) * 50 + '%'; txt(d); tags.append(d); return d; }
  const txt = d => d.textContent = labelMode === 0 ? '' : labelMode === 1 ? d.w.title : `${d.w.name}, ${d.w.title}`;

  /* ---------- 불꽃놀이 ---------- */
  function rocket(c, dur, col) {
    const n = 46, g = new T.BufferGeometry(), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([i / n, rnd(-1, 1), rnd(-1, 1)], i * 3); attr(g, 'position', a, 3);
    const u = { t0: { value: clock }, d: { value: dur }, A: { value: new T.Vector3(c.x * .8 + rnd(-3, 3), 0, ZA) }, B: { value: c.clone() }, K: { value: new T.Vector3(...col) } };
    const p = cloud(g, mat('uniform float t0,d;uniform vec3 A,B,K;void main(){float l=position.x*.32,t=clamp((uT-t0)/d-l,0.,1.);float e=1.-pow(1.-t,1.8);vec3 q=mix(A,B,e);q.x+=sin(t*9.)*.25+position.y*position.x*.7;q.y+=position.z*position.x*.7-position.x*.6;vec4 m=modelViewMatrix*vec4(q,1.);gl_Position=projectionMatrix*m;gl_PointSize=max(1.5,(1.5-position.x)*.55*uPx/-m.z);float live=step(l,(uT-t0)/d);vC=vec4(mix(vec3(1.,.9,.65),K,position.x*.6),live*(1.-position.x)*(1.-smoothstep(1.,1.2,(uT-t0)/d)));}', FRAG, u));
    shows.push({ p, end: clock + dur * 1.3 });
  }
  const light = (col, v) => { flash.color.setRGB(...col); flash.intensity = v; };
  function burst(big) {
    if (!ready) return; const q = ray(rnd(-.8, .8), rnd(.15, .85), ZA - 4), n = big ? 420 : 240, hue = rnd(1), k = new T.Color().setHSL(hue, .9, .62), k2 = new T.Color().setHSL((hue + rnd(.1, .4)) % 1, .9, .68), g = new T.BufferGeometry(), a = new Float32Array(n * 3), s = new Float32Array(n);
    for (let i = 0; i < n; i++) { const z = rnd(-1, 1), t = rnd(6.283), r = Math.sqrt(1 - z * z), m = i % 3 ? rnd(.85, 1) : rnd(.4, .6); a.set([Math.cos(t) * r * m, Math.sin(t) * r * m, z * m], i * 3); s[i] = Math.random(); } attr(g, 'position', a, 3); attr(g, 'aS', s, 1);
    const u = { t0: { value: clock }, C: { value: q }, R: { value: big ? 9 : 6 }, K: { value: new T.Vector3(k.r, k.g, k.b) }, K2: { value: new T.Vector3(k2.r, k2.g, k2.b) } };
    const p = cloud(g, mat('attribute float aS;uniform float t0,R;uniform vec3 C,K,K2;void main(){float t=uT-t0;vec3 q=C+position*R*(1.-exp(-2.6*t));q.y-=t*t*.9;vec4 m=modelViewMatrix*vec4(q,1.);gl_Position=projectionMatrix*m;float a=1.-smoothstep(.7+aS*.5,1.7+aS*.6,t);gl_PointSize=max(1.5,.5*uPx/-m.z);vC=vec4(mix(vec3(1.),length(position)<.7?K2:K,smoothstep(0.,.35,t)),a*(.7+.3*sin(uT*30.+aS*40.)));}', FRAG, u));
    shows.push({ p, end: clock + 2.6 }); light([k.r, k.g, k.b], 160); sound.boom(big ? .6 : .35);
  }
  function fire(w, o = {}) {
    if (!ready) return; const small = o.slot !== undefined, { c, S } = place(o.slot || 0, small, o.low), D = sparks(w), n = D.list.length; if (!n) return;
    const avg = [0, 1, 2].map(i => D.list.reduce((s, p) => s + p[i + 2], 0) / n), up = 1.15; rocket(c, up, avg); if (!o.quiet) sound.launch();
    const g = new T.BufferGeometry(), to = new Float32Array(n * 3), col = new Float32Array(n * 3), dir = new Float32Array(n * 4);
    D.list.forEach((p, i) => { to.set([p[0] * S, p[1] * S, 0], i * 3); col.set(p.slice(2), i * 3); const z = rnd(-1, 1), t = rnd(6.283), r = Math.sqrt(1 - z * z), m = Math.cbrt(rnd(.25, 1)); dir.set([Math.cos(t) * r * m, Math.sin(t) * r * m, z * m, Math.random()], i * 4); });
    attr(g, 'position', to, 3); attr(g, 'aC', col, 3); attr(g, 'aD', dir, 4);
    const hold = o.hold || 4, u = { t0: { value: clock + up }, C: { value: c }, R: { value: S * .62 }, H: { value: 1.75 + hold }, Z: { value: D.cell * S * 1.75 } };
    const p = cloud(g, mat('attribute vec3 aC;attribute vec4 aD;uniform float t0,R,H,Z;uniform vec3 C;void main(){float t=uT-t0,s=aD.w;vec3 b=C+aD.xyz*R*(1.-exp(-3.6*t));b.y-=t*t*.5;float k=clamp((t-.4-s*.35)/1.,0.,1.);k=k*k*(3.-2.*k);vec3 q=mix(b,C+position,k);float f=max(0.,t-H-s*.5);q+=vec3(position.xy*.12+aD.xy*2.2,aD.z*3.)*f;q.y-=f*f*3.2;vec4 m=modelViewMatrix*vec4(q,1.);gl_Position=projectionMatrix*m;float a=step(0.,t)*(1.-smoothstep(.5,1.7,f));a*=1.-.18*(.5+.5*sin(uT*5.+s*60.))-step(.01,f)*.5*(.5+.5*sin(uT*38.+s*90.));gl_PointSize=max(1.6,mix(max(Z,.42),Z,k)*uPx/-m.z);vC=vec4(mix(vec3(1.,.93,.75),aC,smoothstep(.05,.8,t)),a);}', FRAG, u));
    const d = tag(w, c, S, D.h), T0 = clock + up;
    shows.push({ p, d, end: T0 + 1.75 + hold + 2.3, on: T0 + 1.3, off: T0 + 1.6 + hold, at: T0, hit: () => { light(avg, 330); if (!o.quiet) sound.boom(); } });
  }

  /* ---------- 드론쇼 ---------- */
  const ground = i => [(i % 60 - 29.5) * .75, .3, -23 - Math.floor(i / 60) * .5];
  function fly(list, S, c, cell, landing) {
    const old = fleet, n = Math.max(list.length, old ? old.n : 0), F = new Float32Array(n * 3), To = new Float32Array(n * 3), Cf = new Float32Array(n * 4), Ct = new Float32Array(n * 4), Se = new Float32Array(n);
    // 왼쪽에 있던 드론은 왼쪽 자리로: 서로 엇갈림을 줄인다
    const a = [...Array(n).keys()], b = [...Array(list.length).keys()]; if (old) a.sort((i, j) => ((i < old.n ? old.to[i * 3] : 99) - (j < old.n ? old.to[j * 3] : 99))); b.sort((i, j) => list[i][0] - list[j][0]);
    const extra = n - list.length, slot = new Int32Array(n).fill(-1); a.forEach((id, r) => { const k = Math.floor(r * list.length / n), k0 = r ? Math.floor((r - 1) * list.length / n) : -1; slot[id] = k !== k0 && list.length ? b[k] : -1; });
    for (let i = 0; i < n; i++) { const has = old && i < old.n; F.set(has ? old.to.subarray(i * 3, i * 3 + 3) : ground(i), i * 3); Cf.set(has ? old.col.subarray(i * 4, i * 4 + 4) : [.75, .85, 1, .55], i * 4); const p = slot[i] >= 0 ? list[slot[i]] : null; Se[i] = Math.random();
      if (p) { To.set([c.x + p[0] * S, c.y + p[1] * S, ZA], i * 3); Ct.set([...p.slice(2), 1], i * 4); } else { To.set(landing ? ground(i) : [c.x + rnd(-.6, .6) * S, c.y + rnd(-.5, .5) * S, ZA - 3], i * 3); Ct.set([.5, .6, 1, 0], i * 4); } }
    const g = new T.BufferGeometry(); attr(g, 'position', F, 3); attr(g, 'aT', To, 3); attr(g, 'aF', Cf, 4); attr(g, 'aC', Ct, 4); attr(g, 'aS', Se, 1);
    const u = { t0: { value: clock }, C: { value: c }, L: { value: old ? 0 : 1 }, D: { value: old ? 2.2 : 3 }, Z: { value: Math.min(1.1, cell * S * 1.45) }, G: { value: landing ? 1 : 0 } };
    const p = cloud(g, mat('attribute vec3 aT;attribute vec4 aF,aC;attribute float aS;uniform float t0,L,D,Z,G;uniform vec3 C;float E(float x){x=clamp(x,0.,1.);return x*x*x*(x*(x*6.-15.)+10.);}void main(){float k=clamp((uT-t0-aS*.7)/D,0.,1.),e=E(k);vec3 q=mix(position,aT,e);q.y=mix(position.y,aT.y,mix(e,E(k*1.35),L));q.xz=mix(position.xz,aT.xz,mix(e,E(k*1.5-.5),L));q.z+=sin(3.1416*e)*(aS-.5)*14.*(1.-L*.6);q.y+=sin(3.1416*e)*(aS-.5)*3.;q+=.05*sin(uT*vec3(1.1,1.4,.9)+aS*40.);float r=sin((uT-t0)*.45)*.3*(1.-G);vec2 v=q.xz-C.xz;q.xz=C.xz+mat2(cos(r),sin(r),-sin(r),cos(r))*v*vec2(1.,1.);vec4 m=modelViewMatrix*vec4(q,1.);gl_Position=projectionMatrix*m;vec4 c=mix(aF,aC,smoothstep(.35,.95,k));gl_PointSize=max(2.,Z*uPx/-m.z);vC=vec4(c.rgb,c.a);}', FRAG, u));
    if (old) { drop(old.p); if (old.d) { const d = old.d; vis(d, 0); d.dead = clock + .6; } }
    fleet = landing ? null : { p, n, to: To, col: Ct }; if (landing) shows.push({ p, end: clock + 3.4 }); sound.hum();
  }
  function drone(w) { if (!ready) return; const { c, S } = place(0, false), D = sparks(w, true); if (!D.list.length) return; const lift = fleet ? 2 : 2.9; fly(D.list, S * .94, c, D.cell); fleet.d = tag(w, c, S * .94, D.h); fleet.on = clock + lift; }
  const land = () => { if (fleet) fly([], 1, new T.Vector3(0, 10, ZA), .02, true); };
  const reset = () => { for (const s of shows) { drop(s.p); s.d?.remove(); } shows = []; if (fleet) { drop(fleet.p); fleet.d?.remove(); fleet = null; } tags.textContent = ''; };
  const clear = () => { for (const s of shows) if (s.off && s.off > clock) s.off = clock; };

  /* ---------- 진행 ---------- */
  const vis = (d, v) => { d.show = v; d.style.opacity = v; };
  function step(dt) {
    clock += dt; U.t.value = clock; flash.intensity *= Math.exp(-dt * 2.6);
    shows = shows.filter(s => { if (s.at && clock >= s.at) { s.hit(); s.at = 0; } if (s.d) vis(s.d, clock > s.on && clock < s.off ? 1 : 0); if (clock < s.end) return true; drop(s.p); s.d?.remove(); return false; });
    if (fleet?.d) vis(fleet.d, clock > fleet.on ? 1 : 0); for (const d of [...tags.children]) { d.a = Math.max(0, Math.min(1, (d.a || 0) + (d.show ? dt : -dt) * 2)); if (d.dead && clock > d.dead) d.remove(); } R.render(scene, cam); tape?.();
  }
  /* ---------- 녹화: 무대와 이름표를 한 캔버스에 겹쳐 그린다 ---------- */
  let tape = null;
  function record() {
    const type = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.640028,opus', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(t => window.MediaRecorder?.isTypeSupported(t)); if (!type || !ready) throw new Error('no recorder');
    const k = Math.min(1920 / innerWidth, 1080 / innerHeight), c = document.createElement('canvas'); c.width = Math.round(innerWidth * k / 2) * 2; c.height = Math.round(innerHeight * k / 2) * 2; const g = c.getContext('2d', { alpha: false });
    tape = () => { g.globalAlpha = 1; g.shadowBlur = 0; g.drawImage(cvs, 0, 0, c.width, c.height); g.textAlign = 'center'; g.textBaseline = 'top'; g.fillStyle = '#f3f6ff'; g.shadowColor = '#0b1436';
      for (const d of tags.children) { const s = getComputedStyle(d); if (!d.textContent || +s.opacity < .02) continue; g.globalAlpha = +s.opacity; g.shadowBlur = 12 * k; g.font = `400 ${parseFloat(s.fontSize) * k}px Jua, sans-serif`; g.fillText(d.textContent, parseFloat(d.style.left) / 100 * c.width, parseFloat(d.style.top) / 100 * c.height); } };
    step(0); const st = c.captureStream(30), bits = []; let cut = () => {}; try { const [a, off] = sound.tap(); st.addTrack(a); cut = off; } catch (e) { console.warn(e); }
    const m = new MediaRecorder(st, { mimeType: type, videoBitsPerSecond: 10e6 }); m.ondataavailable = e => { if (e.data.size) bits.push(e.data); }; m.start(1000);
    return { stop: () => new Promise(ok => { m.onstop = () => { tape = null; cut(); st.getTracks().forEach(t => t.stop()); ok(new Blob(bits, { type: type.split(';')[0] })); }; m.state === 'inactive' ? m.onstop() : m.stop(); }) };
  }
  /* ---------- 영상 만들기: 실시간 녹화가 아니라 한 장면씩 그려서 완성한다. 느린 컴퓨터에서도 끊기거나 빠지지 않는다 ---------- */
  let filming = false;
  const breathe = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
  const canFilm = () => !!(window.VideoEncoder && window.AudioEncoder && window.OfflineAudioContext);
  async function pickVideo() { for (const [w, h, codec, name] of [[1920, 1080, 'avc1.640028', 'avc'], [1920, 1080, 'avc1.4d0028', 'avc'], [1280, 720, 'avc1.64001f', 'avc'], [1280, 720, 'avc1.42001f', 'avc'], [1920, 1080, 'vp09.00.40.08', 'vp9']]) { const [W, H] = window.FILM_SIZE || [w, h], cfg = { codec, width: W, height: H, bitrate: w > 1500 ? 10e6 : 6e6, framerate: 30 }; try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return [cfg, name]; } catch {} } throw new Error('no video codec'); }
  async function pickAudio() { for (const [codec, name] of [['mp4a.40.2', 'aac'], ['opus', 'opus']]) { const cfg = { codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 160000 }; try { if ((await AudioEncoder.isConfigSupported(cfg)).supported) return [cfg, name]; } catch {} } throw new Error('no audio codec'); }
  // jobs: [[밀리초, 할 일], ...], total: 밀리초
  async function film({ kind, music, jobs, total, progress, stopped }) {
    if (!ready) throw new Error('not ready'); if (!window.Mp4Muxer) await loadJS('mp4-muxer.js'); await document.fonts?.load('40px Jua', '가').catch(() => {});
    const [vc, vn] = await pickVideo(), [acfg, an] = await pickAudio(), FPS = 30, N = Math.ceil(total / 1000 * FPS), W = vc.width, H = vc.height; let bad = null, snd = null, ve, ae;
    const mux = new Mp4Muxer.Muxer({ target: new Mp4Muxer.ArrayBufferTarget(), video: { codec: vn, width: W, height: H, frameRate: FPS }, audio: { codec: an, sampleRate: 48000, numberOfChannels: 2 }, fastStart: 'in-memory' });
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { alpha: false });
    cancelAnimationFrame(raf); filming = true; reset(); flash.intensity = 0;
    try {
      R.setPixelRatio(1); R.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); U.px.value = H / (2 * Math.tan(FOV * Math.PI / 360));
      ve = new VideoEncoder({ output: (k, m) => mux.addVideoChunk(k, m), error: e => bad = e }); ve.configure(vc); snd = sound.film(kind, music, total / 1000);
      const todo = jobs.slice().sort((a, b) => a[0] - b[0]);
      for (let i = 0; i < N; i++) {
        if (stopped()) return null; if (bad) throw bad; const t = i / FPS; snd.at(t); while (todo.length && todo[0][0] <= t * 1000) todo.shift()[1]();
        step(1 / FPS); g.globalAlpha = 1; g.shadowBlur = 0; g.drawImage(cvs, 0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'top'; g.fillStyle = '#f3f6ff'; g.shadowColor = '#0b1436'; g.shadowBlur = H / 90; g.font = `400 ${H / 27}px Jua, "Noto Sans KR", sans-serif`;
        for (const d of tags.children) if (d.a > .01 && d.textContent) { g.globalAlpha = d.a; g.fillText(d.textContent, parseFloat(d.style.left) / 100 * W, parseFloat(d.style.top) / 100 * H); }
        const f = new VideoFrame(c, { timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS) }); ve.encode(f, { keyFrame: i % 60 === 0 }); f.close();
        if (i % 5 === 0) progress(i / N * .95); await breathe(); while (ve.encodeQueueSize > 6 && !bad) await new Promise(r => setTimeout(r, 4));
      }
      progress(.95, '소리를 합치는 중이에요.'); await ve.flush(); if (bad) throw bad; const b = await snd.render(); if (stopped()) return null; progress(.98, '영상 파일로 묶는 중이에요.');
      ae = new AudioEncoder({ output: (k, m) => mux.addAudioChunk(k, m), error: e => bad = e }); ae.configure(acfg); const L = b.getChannelData(0), Rr = b.getChannelData(1), S = 4800;
      for (let o = 0; o < b.length; o += S) { const n = Math.min(S, b.length - o), d = new Float32Array(n * 2); d.set(L.subarray(o, o + n)); d.set(Rr.subarray(o, o + n), n); const a = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(o / 48000 * 1e6), data: d }); ae.encode(a); a.close(); }
      await ae.flush(); if (bad) throw bad; mux.finalize(); progress(1); return new Blob([mux.target.buffer], { type: 'video/mp4' });
    } finally { snd?.end(); for (const e of [ve, ae]) try { if (e && e.state !== 'closed') e.close(); } catch {} filming = false; reset(); flash.intensity = 0; size(); run(active); }
  }
  const loop = t => { raf = requestAnimationFrame(loop); const dt = Math.min(.12, (t - prev) / 1000 || 0); prev = t; step(dt); };
  const run = v => { active = v; if (!ready || filming) return; cancelAnimationFrame(raf); if (v && !window.STILL) { prev = performance.now(); raf = requestAnimationFrame(loop); } };
  function size() { if (filming) return; const w = innerWidth, h = innerHeight; R.setPixelRatio(Math.min(devicePixelRatio || 1, hi ? 2 : 1)); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); U.px.value = h * R.getPixelRatio() / (2 * Math.tan(FOV * Math.PI / 360)); }
  async function boot() {
    try {
      if (!window.THREE) await loadJS(window.THREE_SRC || 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js'); T = THREE;
      R = new T.WebGLRenderer({ canvas: cvs, antialias: true, powerPreference: 'high-performance' }); scene = new T.Scene(); cam = new T.PerspectiveCamera(FOV, 1, .5, 400); cam.position.set(0, 7.5, 39); cam.rotation.x = .155; U = { t: { value: 0 }, px: { value: 1 } }; size(); cam.updateMatrixWorld(); village(); addEventListener('resize', size); ready = true; run(active);
    } catch (e) { console.warn(e); toast('무대를 그리지 못했어요. 새로고침하거나 다른 브라우저로 열어 주세요.'); throw e; }
  }
  return { boot, record, film, canFilm, run, fire, drone, burst, land, clear, reset, sound, step, label: v => { labelMode = v; tags.querySelectorAll('.tag').forEach(txt); }, quality: v => { hi = v; if (ready) size(); }, wide: () => innerWidth > innerHeight * 1.5 };
})();
