import { createWorld } from './world.js';
import { createFooterBlob } from './blob3d.js';

gsap.registerPlugin(ScrollTrigger);

const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const pic = (seed, w, h) => `https://picsum.photos/seed/${seed}/${w}/${h}`;
const isTouch = matchMedia('(hover: none)').matches;

/* ------------------------------------------------------------------ data */
const PROJECTS = [
  { title: 'Low Tide', client: 'Solace Records', year: 2025, type: 'Music video', seed: 'hlc-lowtide', r: '4/5' },
  { title: 'Paper Moons', client: 'Atelier Nové', year: 2025, type: 'Fashion film', seed: 'hlc-papermoons', r: '16/11' },
  { title: 'Static Bloom', client: 'Kiln Audio', year: 2026, type: 'Campaign', seed: 'hlc-staticbloom', r: '1/1' },
  { title: 'Northbound', client: 'Fjell Outerwear', year: 2025, type: 'Documentary', seed: 'hlc-northbound', r: '16/11' },
  { title: 'Glasshouse', client: 'Mira Okafor', year: 2026, type: 'Music video', seed: 'hlc-glasshouse', r: '4/5' },
  { title: 'Velvet Hours', client: 'Lune Parfums', year: 2025, type: 'Brand film', seed: 'hlc-velvethours', r: '4/5' },
  { title: 'Satellite Heart', client: 'Orbit FM', year: 2026, type: 'Live visuals', seed: 'hlc-satellite', r: '1/1' },
  { title: 'Afterlight', client: 'Studio Hōsei', year: 2025, type: '3D / CGI', seed: 'hlc-afterlight', r: '16/11' },
];
const WORLD_IMAGES = ['hlc-h1', 'hlc-h2', 'hlc-h3', 'hlc-h4', 'hlc-h5', 'hlc-h6', 'hlc-h7'].map((s) => pic(s, 1200, 800));

/* ------------------------------------------------------- shared pointer */
const mouse = { x: 0, y: 0, moveId: 0 };
window.addEventListener('pointermove', (e) => {
  mouse.moveId++;
  mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -((e.clientY / window.innerHeight) * 2 - 1);
});

/* ----------------------------------------------------------- split text */
function splitWords(el) {
  const frag = document.createDocumentFragment();
  [...el.childNodes].forEach((n) => {
    if (n.nodeType !== 3) { frag.appendChild(n.cloneNode(true)); return; }
    n.textContent.split(/(\s+)/).forEach((part) => {
      if (!part) return;
      if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
      const w = document.createElement('span');
      w.className = 'w';
      const wi = document.createElement('span');
      wi.className = 'wi';
      wi.textContent = part;
      w.appendChild(wi);
      frag.appendChild(w);
    });
  });
  el.textContent = '';
  el.appendChild(frag);
  return $$('.wi', el);
}

/* --------------------------------------------------------------- render */
function renderWork() {
  const grid = $('.work__grid');
  const list = $('.work__list');
  PROJECTS.forEach((p, i) => {
    const num = String(i + 1).padStart(2, '0');
    const card = document.createElement('a');
    card.className = 'card';
    card.href = '#';
    card.dataset.cursor = 'VIEW';
    card.innerHTML = `
      <div class="card__media" style="--r:${p.r}">
        <div class="card__inner"><img src="${pic(p.seed, 900, 1100)}" alt="${p.title} — ${p.type}" loading="lazy"></div>
        <span class="card__index">${num}</span>
        <span class="card__tag">${p.type}</span>
      </div>
      <div class="card__row">
        <h3 class="card__title" data-scramble>${p.title}</h3>
        <div class="card__meta">${p.year}<br>${p.client}</div>
      </div>`;
    grid.appendChild(card);

    const row = document.createElement('a');
    row.className = 'row';
    row.href = '#';
    row.dataset.img = pic(p.seed, 600, 750);
    row.innerHTML = `
      <span>${num}</span>
      <span class="row__title">${p.title}</span>
      <span class="row__client">${p.client}</span>
      <span class="row__type">${p.type}</span>
      <span class="row__year">${p.year}</span>`;
    list.appendChild(row);
  });
  $$('.card, .row').forEach((a) => a.addEventListener('click', (e) => e.preventDefault()));
}

function renderMarquee() {
  const star = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 0l2.6 8.2L24 12l-9.4 3.8L12 24l-2.6-8.2L0 12l9.4-3.8z" fill="currentColor"/></svg>';
  const chunk = ['Now booking 2027', 'Music videos', 'Brand films', 'Live visuals', 'Made in Dhaka']
    .map((t) => `<span>${t} ${star}</span>`).join('');
  $('.marquee__track').innerHTML = chunk + chunk + chunk + chunk;
}

// Concentric dashed outlines of the Halcyon mark (half-sun + three bars).
function markPath(s) {
  // unit mark centred on (0,0), scaled by s (px)
  const r = 1 * s;
  const sun = `M ${-r} 0 A ${r} ${r} 0 0 1 ${r} 0 Z`;
  const bar = (y, hw, h) => {
    const x0 = -hw * s, x1 = hw * s, y0 = y * s, y1 = (y + h) * s, rr = (h / 2) * s;
    return `M ${x0 + rr} ${y0} H ${x1 - rr} A ${rr} ${rr} 0 0 1 ${x1 - rr} ${y1} H ${x0 + rr} A ${rr} ${rr} 0 0 1 ${x0 + rr} ${y0} Z`;
  };
  return [sun, bar(0.22, 1.25, 0.22), bar(0.62, 0.82, 0.22), bar(1.02, 0.4, 0.22)].join(' ');
}
function renderLines() {
  const svg = $('.lines');
  const layers = 9;
  let html = '';
  for (let i = 0; i < layers; i++) {
    html += `<g class="lines__layer"><path d="${markPath(70 + i * 46)}"/></g>`;
  }
  svg.innerHTML = html;
}

renderWork();
renderMarquee();
renderLines();

/* ----------------------------------------------------------- smooth scroll */
const lenis = new Lenis({ lerp: 0.08, smoothWheel: true });
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add((t) => lenis.raf(t * 1000));
gsap.ticker.lagSmoothing(0);
lenis.stop();
// always start at the top so the intro + hero scroll sequence plays from the beginning
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
window.scrollTo(0, 0);
lenis.scrollTo(0, { immediate: true, force: true });

$$('[data-scroll-to]').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault();
  const id = a.getAttribute('href');
  lenis.scrollTo(id === '#top' ? 0 : id, { duration: 2, easing: (x) => 1 - Math.pow(1 - x, 4) });
}));

/* ---------------------------------------------------------------- world */
const world = createWorld($('.world'), { images: WORLD_IMAGES, mouse });
// handles for the promo-video recorder (only with ?capture in the URL)
if (new URLSearchParams(location.search).has('capture')) window.__site = { lenis, world };

/* -------------------------------------------------------------- preload */
// Counter creeps toward 85% on a timer, then eases to 100% once assets are in.
function preload() {
  return new Promise((resolve) => {
    const count = $('.preloader__count');
    const t0 = performance.now();
    let ready = false, shown = 0;
    const imgs = WORLD_IMAGES.map((src) => new Promise((res) => {
      const im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = im.onerror = res;
      im.src = src;
    }));
    Promise.race([Promise.all(imgs), new Promise((r) => setTimeout(r, 9000))]).then(() => { ready = true; });
    const tick = () => {
      const t = (performance.now() - t0) / 1000;
      const target = ready ? 1 : Math.min(0.85, 0.15 * t);
      shown += (target - shown) * 0.06;
      if (ready && shown > 0.98) shown = 1;
      count.textContent = `${Math.floor(shown * 100)}%`;
      if (shown >= 1) resolve(); else requestAnimationFrame(tick);
    };
    // rAF pauses in hidden tabs; a timer keeps the count moving there too
    const fallback = setInterval(() => { if (shown >= 1) clearInterval(fallback); else tick(); }, 100);
    tick();
  });
}

/* ---------------------------------------------------------------- boot */
const heroWords = splitWords($('.hero__title'));
gsap.set(heroWords, { yPercent: 110 });
gsap.set('.hero__side, .hero__scroll', { opacity: 0, y: 14 });

preload().then(() => {
  gsap.to('.preloader', {
    opacity: 0, duration: 0.4, ease: 'power2.out',
    onComplete: async () => {
      $('.preloader')?.remove();
      // recorder only: hold on the dot until it says go (?capture&hold)
      if (window.__site && new URLSearchParams(location.search).has('hold')) {
        await new Promise((go) => { window.__site.releaseIntro = go; });
      }
      gsap.to(heroWords, { yPercent: 0, duration: 1.2, stagger: 0.04, ease: 'expo.out', delay: 0.35 });
      gsap.to('.hero__side, .hero__scroll', { opacity: 1, y: 0, duration: 1, stagger: 0.1, ease: 'expo.out', delay: 0.6 });
      await world.reveal(0.9);
      document.body.classList.remove('is-loading');
      lenis.start();
      ScrollTrigger.refresh();
    },
  });
});

/* -------------------------------------------- hero + gallery scroll ranges */
// hero: from the top until the gallery section reaches the top (1 screen)
ScrollTrigger.create({
  trigger: '.hero', start: 'top top', endTrigger: '.mosaic', end: 'top top',
  onUpdate: (s) => world.setHero(s.progress),
});
// gallery: from page start until the work section's top hits mid-screen
ScrollTrigger.create({
  trigger: '.mosaic', start: 'top bottom', endTrigger: '.work', end: 'top center', scrub: true,
  onUpdate: (s) => world.setMosaic(s.progress),
});
// hero copy disappears the moment you scroll
ScrollTrigger.create({
  trigger: '.hero', start: 'top top-=1',
  onEnter: () => $('.hero-ui').classList.add('is-hidden'),
  onLeaveBack: () => $('.hero-ui').classList.remove('is-hidden'),
});
// stop drawing the 3D world once it's fully covered
ScrollTrigger.create({
  trigger: '.work', start: 'top top', endTrigger: 'html', end: 'bottom bottom',
  onToggle: (s) => world.setActive(!s.isActive),
});

/* ------------------------------------------- gallery: hover + lightbox */
// (Our own addition — the reference site's gallery images aren't interactive.)
(() => {
  const box = $('.lightbox');
  const frame = $('.lightbox__frame', box);
  const img = $('img', frame);
  const cursor = $('.cursor');
  const label = $('.cursor__label');
  let hovered = -1, openIdx = -1, lastMove = -1;

  gsap.ticker.add(() => {
    if (openIdx >= 0 || isTouch || mouse.moveId === lastMove && hovered < 0) return;
    lastMove = mouse.moveId;
    const i = world.pick(mouse.x, mouse.y);
    if (i === hovered) return;
    hovered = i;
    world.setHovered(i);
    document.body.classList.toggle('is-gallery-hover', i >= 0);
    // only take over the cursor when nothing in the DOM is claiming it
    if (i >= 0) { cursor.classList.add('is-active'); label.textContent = 'OPEN'; }
    else if (label.textContent === 'OPEN') cursor.classList.remove('is-active');
  });

  function open(i) {
    openIdx = i;
    const p = PROJECTS[i % PROJECTS.length];
    const r = world.screenRect(i);
    img.src = WORLD_IMAGES[i % WORLD_IMAGES.length];
    $('.lightbox__index', box).textContent = `(${String(i + 1).padStart(2, '0')}) — ${p.type}`;
    $('.lightbox__title', box).textContent = p.title;
    $('.lightbox__client', box).textContent = `${p.client} · ${p.year}`;
    box.classList.add('is-open');
    box.setAttribute('aria-hidden', 'false');
    lenis.stop();
    world.setHovered(-1);
    cursor.classList.remove('is-active');
    const W = window.innerWidth, H = window.innerHeight;
    const aspect = r.width / r.height || 1.5;
    let w = W * 0.72, h = w / aspect;
    if (h > H * 0.72) { h = H * 0.72; w = h * aspect; }
    gsap.set(frame, { left: r.left, top: r.top, width: r.width, height: r.height });
    gsap.timeline()
      .to(box, { '--bg': 1, duration: 0.6, ease: 'power2.out' }, 0)
      .to(frame, { left: (W - w) / 2, top: (H - h) / 2 - 20, width: w, height: h, duration: 1, ease: 'expo.inOut' }, 0)
      .fromTo('.lightbox__meta, .lightbox__close', { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.6, stagger: 0.08, ease: 'expo.out' }, 0.6);
  }

  function close() {
    if (openIdx < 0) return;
    const r = world.screenRect(openIdx);
    gsap.timeline({
      onComplete: () => {
        box.classList.remove('is-open');
        box.setAttribute('aria-hidden', 'true');
        openIdx = -1;
        lenis.start();
      },
    })
      .to('.lightbox__meta, .lightbox__close', { opacity: 0, duration: 0.25 }, 0)
      .to(frame, { left: r.left, top: r.top, width: r.width, height: r.height, duration: 0.8, ease: 'expo.inOut' }, 0)
      .to(box, { '--bg': 0, duration: 0.5, ease: 'power2.in' }, 0.3)
      .set(frame, { clearProps: 'left,top,width,height' });
  }

  window.addEventListener('click', (e) => {
    if (openIdx >= 0) { if (!e.target.closest('.lightbox__frame')) close(); return; }
    if (e.target.closest('a, button, input')) return;
    const i = isTouch ? world.pick((e.clientX / innerWidth) * 2 - 1, -((e.clientY / innerHeight) * 2 - 1)) : hovered;
    if (i >= 0) open(i);
  });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
})();

/* ------------------------------------------------------- reveal on scroll */
$$('[data-split]').forEach((el) => {
  if (el.classList.contains('hero__title')) return;
  const words = splitWords(el);
  gsap.set(words, { yPercent: 110 });
  gsap.to(words, {
    yPercent: 0, duration: 1.1, stagger: 0.025, ease: 'expo.out',
    scrollTrigger: { trigger: el, start: 'top 86%' },
  });
});

/* ---------------------------------------------------------------- work */
// Each column drifts at its own speed; every card fades in and out with scroll.
const fluidPx = (px) => (px / 1440) * window.innerWidth;
gsap.matchMedia().add({
  wide: '(min-width: 1280px)',
  mid: '(min-width: 901px) and (max-width: 1279.98px)',
}, (ctx) => {
  const { wide, mid } = ctx.conditions;
  if (!wide && !mid) return;
  const drifts = wide ? [-250, 200, -150, 130] : [-200, 250, -150];
  const cols = drifts.length;
  $$('.card').forEach((card, i) => {
    const drift = drifts[i % cols];
    gsap.to(card, {
      y: () => fluidPx(drift), ease: 'none',
      scrollTrigger: { trigger: '.work__grid', start: 'top bottom', end: 'bottom top', scrub: 1, invalidateOnRefresh: true },
    });
    const off = Math.round(-(0.5 * drift));
    const shift = off >= 0 ? `+=${off}` : `-=${-off}`;
    gsap.timeline({ scrollTrigger: { trigger: card, start: `top bottom${shift}`, end: `bottom top${shift}`, scrub: true } })
      .fromTo(card, { opacity: 0 }, { opacity: 1, ease: 'linear', duration: 0.3 }, 0)
      .to(card, { opacity: 0, ease: 'linear', duration: 0.45 }, 0.75);
  });
});
$$('.card').forEach((card) => {
  gsap.fromTo($('.card__inner', card), { yPercent: -6 }, {
    yPercent: 6, ease: 'none',
    scrollTrigger: { trigger: card, start: 'top bottom', end: 'bottom top', scrub: true },
  });
});

function scramble(el) {
  const text = el.dataset.text || (el.dataset.text = el.textContent);
  const glyphs = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ#%&*/+<>';
  let frame = 0;
  cancelAnimationFrame(el._raf);
  const tick = () => {
    let out = '';
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      out += c === ' ' || i < frame / 2 ? c : glyphs[(Math.random() * glyphs.length) | 0];
    }
    el.textContent = out;
    frame++;
    if (frame / 2 < text.length) el._raf = requestAnimationFrame(tick);
    else el.textContent = text;
  };
  tick();
}
$$('.card').forEach((c) => c.addEventListener('mouseenter', () => scramble($('[data-scramble]', c))));

// view toggle
const work = $('.work');
const toggle = $('.view-toggle');
ScrollTrigger.create({
  trigger: work, start: 'top bottom-=20%', end: 'bottom bottom',
  toggleClass: { targets: toggle, className: 'is-visible' },
});
toggle.addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  const toList = btn.dataset.view === 'list';
  if (toList === work.classList.contains('is-list')) return;
  $$('button', toggle).forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
  toggle.classList.toggle('is-list', toList);
  gsap.to('.work__grid, .work__list', {
    opacity: 0, duration: 0.3, onComplete: () => {
      work.classList.toggle('is-list', toList);
      ScrollTrigger.refresh();
      lenis.scrollTo('#work', { duration: 1 });
      if (toList) gsap.fromTo('.row', { y: 40, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.05, duration: 0.8, ease: 'expo.out' });
      gsap.set('.work__grid, .work__list', { opacity: 1 });
    },
  });
});

// list hover preview
const preview = $('.list-preview');
const previewImg = $('img', preview);
const pvX = gsap.quickTo(preview, 'x', { duration: 0.5, ease: 'power3' });
const pvY = gsap.quickTo(preview, 'y', { duration: 0.5, ease: 'power3' });
gsap.set(preview, { xPercent: -50, yPercent: -50 });
$('.work__list').addEventListener('mousemove', (e) => { pvX(e.clientX + 150); pvY(e.clientY); });
$$('.work__list').forEach((list) => {
  list.addEventListener('mouseover', (e) => {
    const row = e.target.closest('.row');
    if (!row) return;
    if (previewImg.getAttribute('src') !== row.dataset.img) previewImg.src = row.dataset.img;
    gsap.to(preview, { opacity: 1, scale: 1, rotate: gsap.utils.random(-6, 6), duration: 0.5, ease: 'expo.out' });
  });
  list.addEventListener('mouseleave', hidePreview);
});
function hidePreview() { gsap.to(preview, { opacity: 0, scale: 0.6, duration: 0.4, overwrite: 'auto' }); }
// scrolling can move the list out from under a still cursor without firing mouseleave
const lastPtr = { x: -1, y: -1 };
window.addEventListener('pointermove', (e) => { lastPtr.x = e.clientX; lastPtr.y = e.clientY; });
lenis.on('scroll', () => {
  if (gsap.getProperty(preview, 'opacity') === 0) return;
  const el = document.elementFromPoint(lastPtr.x, lastPtr.y);
  if (!el || !el.closest('.work__list')) hidePreview();
});

/* -------------------------------------------------------------- marquee */
const track = $('.marquee__track');
let mqX = 0;
gsap.ticker.add((_, dt) => {
  const half = track.scrollWidth / 2;
  const v = lenis.velocity || 0;
  mqX -= (0.06 + Math.min(Math.abs(v) * 0.02, 0.6)) * dt * (v < 0 ? -1 : 1);
  if (mqX <= -half) mqX += half;
  if (mqX > 0) mqX -= half;
  track.style.transform = `translate3d(${mqX}px,0,0)`;
});

/* ---------------------------------------------------------------- bts */
const strip = $('.bts__strip');
const btsST = { trigger: '.bts', start: 'top 80%', end: 'bottom 20%', scrub: 0.6, invalidateOnRefresh: true };
gsap.to(strip, { x: () => -(strip.scrollWidth - window.innerWidth), ease: 'none', scrollTrigger: btsST });
gsap.to('.bts__progress i', { scaleX: 1, ease: 'none', scrollTrigger: { ...btsST } });
$$('.bts__item').forEach((item, i) => {
  gsap.from(item, { yPercent: 18 + (i % 3) * 10, ease: 'none', scrollTrigger: { ...btsST } });
});

// Dashed outlines: fade in with scroll, each layer shifts away from the pointer —
// front layers more than back ones, giving a parallax "repulsion".
(() => {
  const layers = $$('.lines__layer');
  const svg = $('.lines');
  const pos = layers.map(() => ({ x: 0, y: 0 }));
  let opacity = 0, visible = false;
  ScrollTrigger.create({
    trigger: '.bts', start: 'top bottom-=20%', end: 'bottom top+=20%',
    onUpdate: (s) => { opacity = Math.min(Math.max(s.progress / 0.6, 0), 1); },
    onToggle: (s) => { visible = s.isActive; },
  });
  const unit = () => window.innerHeight / 4.66; // ≈ px per world unit at the camera's focal plane
  gsap.ticker.add(() => {
    if (!visible) return;
    const rect = svg.getBoundingClientRect();
    const cx = rect.width / 2, cy = rect.height * 0.42;
    const n = layers.length, u = unit();
    layers.forEach((g, t) => {
      const r = n - t;
      const A = 1 + t / 4;
      const c = (mouse.x / A) * 0.1, a = (mouse.y / A) * 0.1;
      const tx = -c * r * 0.4, ty = a * r * 0.4;
      pos[t].x = c + gsap.utils.interpolate(pos[t].x, tx, 0.1);
      pos[t].y = -a + gsap.utils.interpolate(pos[t].y, -ty, 0.1);
      g.setAttribute('transform', `translate(${cx + pos[t].x * u} ${cy + pos[t].y * u})`);
      g.style.opacity = String(opacity * (1 - t / (n + 2)));
    });
  });
})();

/* --------------------------------------------------------------- info */
$$('.box').forEach((box, i) => {
  gsap.from(box, {
    clipPath: 'inset(100% 0 0 0)', duration: 1.2, ease: 'expo.inOut', delay: (i % 4) * 0.08,
    scrollTrigger: { trigger: '.info__grid', start: 'top 80%' },
  });
});
$$('[data-count]').forEach((el) => {
  const o = { v: 0 };
  gsap.to(o, {
    v: +el.dataset.count, duration: 2, ease: 'power3.out',
    scrollTrigger: { trigger: el, start: 'top 90%' },
    onUpdate: () => { el.textContent = Math.round(o.v); },
  });
});

/* ------------------------------------------------------------- footer */
const footer = $('.footer');
const footerBlob = createFooterBlob($('.footer__gl'), footer);
ScrollTrigger.create({
  trigger: footer, start: 'top center', end: 'bottom bottom-=10%',
  onUpdate: (s) => footerBlob.setProgress(s.progress),
});
gsap.ticker.add(() => footerBlob.setBoost(Math.min(Math.abs(lenis.velocity || 0) * 0.012, 0.25)));

const toast = $('.toast');
$('[data-copy]').addEventListener('click', async (e) => {
  e.preventDefault();
  try { await navigator.clipboard.writeText(e.currentTarget.dataset.copy); } catch { /* clipboard blocked */ }
  gsap.timeline()
    .fromTo(toast, { opacity: 0, scale: 0.85, rotate: -4 }, { opacity: 1, scale: 1, rotate: 0, duration: 0.5, ease: 'back.out(2)' })
    .to(toast, { opacity: 0, scale: 1.1, duration: 0.4, delay: 0.9 });
});

const clock = $('.footer__clock');
const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const tickClock = () => { clock.textContent = fmt.format(new Date()); };
tickClock();
setInterval(tickClock, 1000);

/* ------------------------------------------------------------- cursor */
if (!isTouch) {
  const cursor = $('.cursor');
  const label = $('.cursor__label');
  const cx = gsap.quickTo(cursor, 'x', { duration: 0.35, ease: 'power3' });
  const cy = gsap.quickTo(cursor, 'y', { duration: 0.35, ease: 'power3' });
  window.addEventListener('pointermove', (e) => { cx(e.clientX); cy(e.clientY); });
  document.addEventListener('mouseover', (e) => {
    const t = e.target.closest('[data-cursor]');
    cursor.classList.toggle('is-active', !!t);
    if (t) label.textContent = t.dataset.cursor;
  });
}

window.addEventListener('load', () => ScrollTrigger.refresh());
