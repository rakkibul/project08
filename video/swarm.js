// "Swarm build" overlay for the promo recorder: a flock of coloured cursors builds the
// site piece by piece (blue measure boxes, size tags, crosshairs, red guides), flies through
// the 3D gallery, rebuilds the work grid, then forms the Halcyon mark.
// Injected by video/tools/record.mjs (segment "swarm") into /?capture&hold. Deterministic:
// everything runs on GSAP (virtual clock) and a seeded random generator.
(() => {
  const site = window.__site;
  const W = innerWidth, H = innerHeight;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];

  let seed = 1337;
  const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const rr = (a, b) => a + rnd() * (b - a);

  /* ------------------------------------------------------------ styles */
  const css = document.createElement('style');
  css.textContent = `
    .cursor{display:none!important}
    #__sw{position:fixed;inset:0;z-index:97;pointer-events:none;overflow:hidden}
    .sw-box{position:absolute;border:1.5px solid #3B82F6;background:rgba(59,130,246,.07);border-radius:2px}
    .sw-tag{position:absolute;background:#3B82F6;color:#fff;font:600 11px/1 'IBM Plex Mono',monospace;padding:4px 6px;border-radius:4px;white-space:nowrap;letter-spacing:.02em}
    .sw-plus{position:absolute;width:13px;height:13px;margin:-6px 0 0 -6px}
    .sw-plus::before,.sw-plus::after{content:'';position:absolute;background:var(--pc,#0B0B0C)}
    .sw-plus::before{left:6px;top:0;width:1.5px;height:13px}
    .sw-plus::after{top:6px;left:0;height:1.5px;width:13px}
    .sw-guide{position:absolute;background:#FF3B3B;opacity:.9}
    .sw-cur{position:absolute;left:0;top:0;width:24px;height:24px;will-change:transform;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))}
    #__status{position:absolute;left:50%;bottom:118px;transform:translateX(-50%);display:flex;align-items:center;gap:14px;
      background:rgba(14,14,16,.88);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.12);border-radius:999px;
      padding:9px 16px;color:#ECEAE4;font:500 12px 'IBM Plex Mono',monospace;letter-spacing:.04em;white-space:nowrap}
    #__status .dots{display:flex}
    #__status .dots i{width:11px;height:11px;border-radius:50%;margin-left:-3px;border:1.5px solid #0E0E10}
    #__status .sep{opacity:.35}
    #__status .pill{background:rgba(255,255,255,.1);border-radius:999px;padding:3px 9px}
    #__status .tour{color:#FF4A1C}`;
  document.head.appendChild(css);

  const layer = document.createElement('div');
  layer.id = '__sw';
  document.body.appendChild(layer);
  const mk = (cls, parent = layer) => { const e = document.createElement('div'); e.className = cls; parent.appendChild(e); return e; };

  /* ------------------------------------------------------------ cursors */
  const COLORS = ['#FF5C8A', '#4DD4FF', '#FFD84D', '#7CFF8F', '#B18CFF', '#FF8A3D', '#5CFFE1', '#FF6BE5', '#9DFF4D', '#6B8CFF'];
  const N = 19;
  const arrow = (c) => `<svg viewBox="0 0 24 24" width="24" height="24"><path d="M3 2 L3 19 L7.6 14.8 L10.8 21.6 L13.9 20.2 L10.8 13.6 L17.2 13.6 Z" fill="${c}" stroke="#0B0B0C" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
  const cursors = Array.from({ length: N }, (_, i) => {
    const el = mk('sw-cur');
    const color = COLORS[i % COLORS.length];
    el.innerHTML = arrow(color);
    // start just outside the frame
    const side = i % 4;
    const x = side === 0 ? -40 : side === 1 ? W + 40 : rr(0, W);
    const y = side === 2 ? -40 : side === 3 ? H + 40 : rr(0, H);
    return { el, color, x, y, vx: 0, vy: 0, tx: x, ty: y, k: rr(0.035, 0.07), damp: rr(0.78, 0.86), phase: rr(0, 6.28), wob: rr(6, 16), job: null };
  });
  // a "job" spreads its cursors over a rectangle; null = idle wander around a focus point
  let focus = { x: W / 2, y: H * 0.45, r: Math.min(W, H) * 0.32 };
  const assign = (ids, rect) => {
    ids.forEach((i) => {
      const c = cursors[i];
      c.job = { x: rect.left + rr(0.08, 0.92) * rect.width, y: rect.top + rr(0.1, 0.9) * rect.height, rect };
    });
  };
  const release = (ids) => ids.forEach((i) => { cursors[i].job = null; });
  let formation = null; // array of points when forming the mark

  let t = 0;
  gsap.ticker.add((_, dt) => {
    t += dt / 1000;
    cursors.forEach((c, i) => {
      let tx, ty;
      if (formation) { [tx, ty] = formation[i]; tx += Math.sin(t * 2 + c.phase) * 1.5; ty += Math.cos(t * 2.3 + c.phase) * 1.5; }
      else if (c.job) {
        // hop between points inside the job rect
        if (rnd() < 0.035) { c.job.x = c.job.rect.left + rr(0.05, 0.95) * c.job.rect.width; c.job.y = c.job.rect.top + rr(0.1, 0.9) * c.job.rect.height; }
        tx = c.job.x + Math.sin(t * 3 + c.phase) * 4; ty = c.job.y + Math.cos(t * 2.6 + c.phase) * 4;
      } else {
        const a = t * 0.6 + c.phase + i;
        tx = focus.x + Math.cos(a) * focus.r * (0.35 + 0.65 * ((i * 37) % 10) / 10) + Math.sin(t * 1.7 + c.phase) * c.wob;
        ty = focus.y + Math.sin(a * 1.13) * focus.r * 0.7 * (0.35 + 0.65 * ((i * 53) % 10) / 10) + Math.cos(t * 1.3 + c.phase) * c.wob;
      }
      c.vx = (c.vx + (tx - c.x) * c.k) * c.damp;
      c.vy = (c.vy + (ty - c.y) * c.k) * c.damp;
      c.x += c.vx; c.y += c.vy;
      const ang = Math.max(-25, Math.min(25, c.vx * 1.6));
      c.el.style.transform = `translate(${c.x}px,${c.y}px) rotate(${ang}deg)`;
    });
  });

  /* ------------------------------------------------------------ status pill */
  const status = mk('');
  status.id = '__status';
  status.innerHTML = `<span class="dots">${COLORS.slice(0, 5).map((c) => `<i style="background:${c}"></i>`).join('')}</span>
    <span><b class="n-agents">0</b> agents</span><span class="sep">|</span>
    <span class="state"><b class="n-layers">0</b> / 42 layers</span><span class="sep">|</span>
    <span class="pill tour">Build</span><span class="pill">1×</span>`;
  const stAgents = $('.n-agents', status), stState = $('.state', status);
  let layers = 0;
  const setLayers = (n) => { layers = n; stState.innerHTML = `<b class="n-layers">${n}</b> / 42 layers`; };
  const setState = (txt) => { stState.textContent = txt; };

  /* ------------------------------------------------------------ build effect */
  const rectOf = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; };
  const tl = gsap.timeline();

  // measure box + tag + crosshairs + red guides, cursors on the rect, then reveal
  function build(at, target, { dur = 0.8, n = 5, reveal, pc = '#0B0B0C' } = {}) {
    tl.call(() => {
      const r = typeof target === 'function' ? target() : rectOf(target);
      if (!r || r.width < 2) return;
      const pad = 6;
      const R = { left: r.left - pad, top: r.top - pad, width: r.width + pad * 2, height: r.height + pad * 2 };
      const box = mk('sw-box');
      Object.assign(box.style, { left: R.left + 'px', top: R.top + 'px', width: '0px', height: '0px' });
      const tag = mk('sw-tag');
      tag.style.left = R.left + 'px'; tag.style.top = (R.top - 22) + 'px';
      const pluses = [[R.left, R.top], [R.left + R.width, R.top], [R.left, R.top + R.height], [R.left + R.width, R.top + R.height]].map(([x, y]) => {
        const p = mk('sw-plus'); p.style.left = x + 'px'; p.style.top = y + 'px'; p.style.setProperty('--pc', pc); return p;
      });
      const gh = mk('sw-guide'); Object.assign(gh.style, { left: 0, top: R.top + 'px', width: W + 'px', height: '1px' });
      const gv = mk('sw-guide'); Object.assign(gv.style, { left: R.left + 'px', top: 0, width: '1px', height: H + 'px' });
      const ids = []; for (let k = 0; k < n; k++) ids.push(Math.floor(rnd() * N));
      assign(ids, R);
      const size = { w: 0, h: 0 };
      const local = gsap.timeline();
      local.to(box, { width: R.width, height: R.height, duration: Math.min(0.35, dur * 0.45), ease: 'power3.out' }, 0)
        .to(size, { w: Math.round(r.width), h: Math.round(r.height), duration: Math.min(0.35, dur * 0.45), ease: 'power3.out',
          onUpdate: () => { tag.textContent = `${Math.round(size.w)} × ${Math.round(size.h)}`; } }, 0)
        .fromTo(pluses, { scale: 0 }, { scale: 1, duration: 0.2, stagger: 0.04, ease: 'back.out(3)' }, 0.05)
        .fromTo([gh, gv], { opacity: 0.9 }, { opacity: 0, duration: 0.5, ease: 'power2.in' }, 0.15)
        .call(() => { if (reveal) reveal(); setLayers(Math.min(42, layers + 1)); }, null, dur * 0.55)
        .to([box, tag, ...pluses], { opacity: 0, duration: 0.3 }, dur)
        .call(() => { release(ids); [box, tag, gh, gv, ...pluses].forEach((e) => e.remove()); }, null, dur + 0.32);
    }, null, at);
  }

  /* ------------------------------------------------------------ initial state */
  const world = $('.world');
  gsap.set(world, { opacity: 0 });
  gsap.set(['.logo', '.nav a'], { opacity: 0 });
  gsap.set(['.hero__side', '.hero__scroll'], { opacity: 0, y: 0 });
  const titleWords = $$('.hero__title .wi');
  gsap.set(titleWords, { yPercent: 0, opacity: 0 });
  const cards = $$('.card');
  gsap.set(cards, { clipPath: 'inset(0% 0% 100% 0%)' });
  gsap.set('.work__head', { opacity: 0 });

  /* ------------------------------------------------------------ timeline (18 s) */
  // agents arrive
  tl.to({ n: 0 }, { n: N, duration: 0.6, ease: 'none', onUpdate() { stAgents.textContent = Math.round(this.targets()[0].n); } }, 0.05);

  // header + hero copy
  build(0.45, $('.logo'), { dur: 0.75, n: 4, reveal: () => gsap.to('.logo', { opacity: 1, duration: 0.25 }) });
  $$('.nav a').forEach((a, i) => build(0.85 + i * 0.22, a, { dur: 0.6, n: 3, reveal: () => gsap.to(a, { opacity: 1, duration: 0.2 }) }));
  build(1.7, $('.hero__side--l'), { dur: 0.8, n: 4, reveal: () => gsap.to('.hero__side--l', { opacity: 1, duration: 0.3 }) });
  build(2.05, $('.hero__side--r'), { dur: 0.8, n: 4, reveal: () => gsap.to('.hero__side--r', { opacity: 1, duration: 0.3 }) });
  // the headline is "typed" word by word
  build(2.5, $('.hero__title'), { dur: 1.6, n: 7, reveal: () => {} });
  tl.to(titleWords, { opacity: 1, duration: 0.12, stagger: 0.09, ease: 'none' }, 2.75);
  build(3.75, $('.hero__scroll'), { dur: 0.7, n: 3, reveal: () => gsap.to('.hero__scroll', { opacity: 1, duration: 0.25 }) });

  // the mark: agents ring the centre, the dot appears and morphs on cue
  const markRect = () => ({ left: W * 0.3, top: H * 0.2, width: W * 0.4, height: H * 0.5 });
  build(4.3, markRect, { dur: 1.3, n: 9, reveal: () => {} });
  tl.to(world, { opacity: 1, duration: 0.35 }, 4.75)
    .call(() => site.releaseIntro(), null, 5.1)
    .call(() => { focus = { x: W / 2, y: H * 0.45, r: Math.min(W, H) * 0.3 }; }, null, 5.6)
    .call(() => setLayers(24), null, 6.0);

  // fly through the hole into the gallery and on to the work grid
  tl.call(() => { setState('Scanning page…'); focus = { x: W / 2, y: H * 0.5, r: 46 }; }, null, 7.6)
    .call(() => {
      const y = $('.work').getBoundingClientRect().top + scrollY + H * 0.02;
      site.lenis.scrollTo(y, { duration: 3.0, easing: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2), force: true });
    }, null, 8.0);

  // rebuild the grid card by card
  tl.call(() => { setLayers(24); focus = { x: W / 2, y: H * 0.55, r: Math.min(W, H) * 0.3 }; }, null, 11.0);
  build(11.05, $('.work__head'), { dur: 0.6, n: 5, pc: '#ECEAE4', reveal: () => gsap.to('.work__head', { opacity: 1, duration: 0.25 }) });
  cards.forEach((card, i) => {
    build(11.4 + i * 0.36, () => {
      const r = card.getBoundingClientRect();
      if (r.top > H - 30 || r.bottom < 0) { gsap.set(card, { clipPath: 'inset(0% 0% 0% 0%)' }); return null; }
      return { left: r.left, top: r.top, width: r.width, height: r.height };
    }, { dur: 0.7, n: 3, pc: '#ECEAE4', reveal: () => gsap.to(card, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.45, ease: 'expo.out' }) });
  });
  tl.call(() => {
    site.lenis.scrollTo(scrollY + H * 0.38, { duration: 1.4, easing: (x) => 1 - Math.pow(1 - x, 3), force: true });
  }, null, 12.9);

  // agents form the Halcyon mark (half-sun + three bars), then scatter
  tl.call(() => {
    setState('42 / 42 layers · built');
    // 10 on the half-sun arc (+ its flat base) and 9 on three shrinking horizon bars
    const cx = W / 2, cy = H * 0.44, s = Math.min(W, H) * 0.22;
    const pts = [];
    for (let k = 0; k < 8; k++) { const a = Math.PI + (k / 7) * Math.PI; pts.push([cx + Math.cos(a) * s, cy + Math.sin(a) * s]); }
    pts.push([cx - s * 0.33, cy], [cx + s * 0.33, cy]);
    for (let k = 0; k < 5; k++) pts.push([cx - s * 1.15 + (k / 4) * s * 2.3, cy + s * 0.32]);
    for (let k = 0; k < 3; k++) pts.push([cx - s * 0.7 + (k / 2) * s * 1.4, cy + s * 0.64]);
    pts.push([cx, cy + s * 0.96]);
    formation = pts;
  }, null, 15.3)
    .call(() => { formation = null; focus = { x: W / 2, y: H * 0.5, r: Math.max(W, H) * 0.9 }; }, null, 17.3);

  window.__swarm = { tl };
})();
