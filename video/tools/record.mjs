// Frame-exact recorder for the Halcyon promo.
// Usage: node record.mjs <outDir> [segment ...]
// Each segment is rendered with a virtual clock (one 1/60 s step per frame) and
// piped straight into ffmpeg as a lossless-ish intermediate.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdirSync, existsSync, writeFileSync, renameSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = process.env.BASE || 'http://localhost:5173';
const VERTICAL = process.env.VERTICAL === '1';
const FPS = 60, DT = 1000 / FPS;
// logical viewport (VW/VH override, e.g. the browser-in-a-frame swarm shot) and pixel ratio
const W = +process.env.VW || (VERTICAL ? 1080 : 1920), H = +process.env.VH || (VERTICAL ? 1920 : 1080);
const DPR = +process.env.DPR || 1;
// hand-placed pointer coordinates are written for 1920x1080 and scaled to the frame
const sx = (x) => (x * W) / 1920, sy = (y) => (y * H) / 1080;
const P = (pts) => path2(pts.map(([t, x, y]) => [t, sx(x), sy(y)]));
const OUT = process.argv[2];
const ONLY = process.argv.slice(3);
mkdirSync(OUT, { recursive: true });

/* ------------------------------------------------ virtual time (in page) */
const VT = `(() => {
  let now = 0, id = 0, cbs = [];
  const dateStart = Date.now();
  const anims = new WeakSet();
  performance.now = () => now;
  Date.now = () => dateStart + now;
  window.requestAnimationFrame = (cb) => { cbs.push([++id, cb]); return id; };
  window.cancelAnimationFrame = (i) => { cbs = cbs.filter((c) => c[0] !== i); };
  const run = (dt) => {
    now += dt;
    const list = cbs; cbs = [];
    for (const [, cb] of list) { try { cb(now); } catch (e) { console.error(e); } }
  };
  const vt = window.__vt = { auto: true, run };
  setInterval(() => { if (vt.auto) { run(${DT}); if (vt.until && vt.until()) { vt.auto = false; vt.until = null; } } }, ${DT});
  // manual step: advance JS time and every CSS animation/transition by dt
  vt.step = (dt) => {
    for (const a of document.getAnimations()) {
      if (!anims.has(a)) { anims.add(a); a.pause(); }
      else if (a.playState !== 'paused' && a.playState !== 'finished') a.pause();
      a.currentTime = (a.currentTime || 0) + dt;
    }
    run(dt);
  };
})();`;

/* ---------------------------------------------------------------- helpers */
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lerp = (a, b, t) => a + (b - a) * t;

function encoder(file) {
  const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '10', '-pix_fmt', 'yuv420p', '-r', String(FPS), file], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => ff.on('close', (c) => (c === 0 ? res() : rej(new Error('ffmpeg ' + c)))));
  return {
    async write(buf) { if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r)); },
    async close() { ff.stdin.end(); await done; },
  };
}

// Record `seconds` of frames. act(t, page) runs before each frame (t = seconds into the shot).
// Resumable: every frame is saved as <name>_frames/fNNNNN.jpg. On a re-run the already-saved
// frames are fast-forwarded (clock stepped, no screenshot) and capture continues where it stopped.
async function record(page, name, seconds, act = async () => {}) {
  const file = path.join(OUT, `${name}.mp4`);
  const dir = path.join(OUT, `${name}_frames`);
  mkdirSync(dir, { recursive: true });
  const frames = Math.round(seconds * FPS);
  const fname = (n) => path.join(dir, `f${String(n).padStart(5, '0')}.jpg`);
  let have = 0;
  while (have < frames && existsSync(fname(have))) have++;
  if (have) console.log(`  ${name}: ${have}/${frames} frames already saved — fast-forwarding`);
  await page.evaluate(() => { window.__vt.auto = false; });
  for (let n = 0; n < frames; n++) {
    await act(n / FPS, page);
    await page.evaluate((dt) => window.__vt.step(dt), DT);
    if (n < have) continue;
    const buf = await page.screenshot({ type: 'jpeg', quality: 95 });
    writeFileSync(fname(n) + '.tmp', buf);
    renameSync(fname(n) + '.tmp', fname(n));
    if (n % 60 === 0) process.stdout.write(`  ${name} ${n}/${frames}\r`);
  }
  // frames → video (written to a temp name first so a half-written file never counts as done)
  const tmp = file.replace(/\.mp4$/, '.part.mp4');
  await new Promise((res, rej) => {
    const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-framerate', String(FPS), '-i', path.join(dir, 'f%05d.jpg'),
      '-frames:v', String(frames), '-c:v', 'libx264', '-preset', 'slow', '-crf', '10', '-pix_fmt', 'yuv420p', '-r', String(FPS), tmp], { stdio: 'inherit' });
    ff.on('close', (c) => (c === 0 ? res() : rej(new Error('ffmpeg ' + c))));
  });
  renameSync(tmp, file);
  console.log(`  ${name} done (${frames} frames)`);
}

// pointer path helper: smooth move from current to target over [t0,t1]
function path2(points) {
  // points: [[t, x, y], ...] → eased interpolation between keyframes
  return (t) => {
    if (t <= points[0][0]) return points[0].slice(1);
    for (let i = 0; i < points.length - 1; i++) {
      const [ta, xa, ya] = points[i], [tb, xb, yb] = points[i + 1];
      if (t <= tb) { const k = ease((t - ta) / (tb - ta)); return [lerp(xa, xb, k), lerp(ya, yb, k)]; }
    }
    return points[points.length - 1].slice(1);
  };
}

async function openSite(ctx, { waitIntro = true } = {}) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.error('pageerror', e.message));
  await page.mouse.move(W / 2, H * 0.62);
  await page.goto(`${BASE}/?capture`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  if (waitIntro) {
    await page.waitForFunction(() => !document.body.classList.contains('is-loading'), null, { timeout: 30000 });
    await sleep(600);
  }
  return page;
}

// jump the page to a scroll position (in px or a selector) and let things settle in real time
async function jump(page, target, offset = 0) {
  await page.evaluate(({ target, offset }) => {
    const y = typeof target === 'number' ? target : document.querySelector(target).getBoundingClientRect().top + scrollY;
    window.__site.lenis.scrollTo(y + offset, { immediate: true, force: true });
  }, { target, offset });
  await sleep(1800);
}

const scrollTo = (page, y, duration) => page.evaluate(({ y, duration }) => {
  const target = typeof y === 'number' ? y : document.querySelector(y).getBoundingClientRect().top + scrollY;
  window.__site.lenis.scrollTo(target, { duration, easing: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2), force: true });
}, { y, duration });

// in-page caption overlay (animated by GSAP, so it follows the virtual clock)
const caption = (page, text, opts = {}) => page.evaluate(({ text, opts }) => {
  let el = document.getElementById('__cap');
  if (!el) {
    el = document.createElement('div');
    el.id = '__cap';
    el.style.cssText = 'position:fixed;left:36px;bottom:40px;z-index:95;pointer-events:none;font-family:Syne,sans-serif;font-weight:800;text-transform:uppercase;letter-spacing:-.035em;line-height:.88;color:#fff;mix-blend-mode:difference;font-size:' + (innerWidth < innerHeight ? 68 : 120) + 'px;white-space:nowrap';
    document.body.appendChild(el);
  }
  Object.assign(el.style, opts.style || {});
  el.innerHTML = text.split('|').map((l) => `<div style="overflow:hidden"><div class="__l">${l}</div></div>`).join('');
  gsap.fromTo(el.querySelectorAll('.__l'), { yPercent: 110 }, { yPercent: 0, duration: 0.6, stagger: 0.08, ease: 'expo.out' });
  if (opts.hideAfter) gsap.to(el.querySelectorAll('.__l'), { yPercent: -110, duration: 0.45, stagger: 0.05, ease: 'expo.in', delay: opts.hideAfter });
}, { text, opts });

/* --------------------------------------------------------------- segments */
const SEG = {
  // title cards
  async hook(ctx) { await card(ctx, 'hook', 2); },
  async pixel(ctx) { await card(ctx, 'pixel', 2); },
  async triad(ctx) { await card(ctx, 'triad', 4); },
  async end(ctx) { await card(ctx, 'end', 8); },

  // B+C: intro morph (on the drop) → pointer play → fly through the hole into the 3D gallery (14s)
  async hero(ctx) {
    const page = await openSite(ctx, { waitIntro: false });
    // freeze the clock the instant the preloader is removed (the reveal starts on the next frame)
    await page.evaluate(() => { window.__vt.until = () => !document.querySelector(".preloader"); });
    // wait until the preloader is gone (the dot is on screen) with the clock frozen at that moment
    await page.waitForFunction(() => !document.querySelector('.preloader'), null, { timeout: 30000 });
    const mp = P([[0, 960, 680], [0.9, 960, 640], [1.6, 760, 470], [2.4, 1180, 380], [3.2, 1240, 640], [4.0, 860, 720], [4.8, 700, 420], [5.6, 1100, 300], [6.0, 1000, 560], [14, 1000, 560]]);
    let scrolled = 0;
    await record(page, 'hero', 14, async (t) => {
      const [x, y] = mp(t);
      await page.mouse.move(x, y);
      if (t >= 6 && scrolled === 0) { scrolled = 1; await scrollTo(page, '.mosaic', 3.0); }
      if (t >= 9.2 && scrolled === 1) { scrolled = 2; await scrollTo(page, H * 2.15, 4.8); }
      if (t >= 10.9 && scrolled === 2) { scrolled = 3; await caption(page, 'Real-time 3D.|In the browser.', { hideAfter: 2.4 }); }
    });
    await page.close();
  },

  // D: hover + click a gallery image → full-screen viewer (2s)
  async lightbox(ctx) {
    const page = await openSite(ctx);
    await jump(page, H * 1.38);
    // find an image under a few candidate points
    const pt = await page.evaluate(() => {
      const c = [[0.62, 0.68], [0.3, 0.7], [0.5, 0.5], [0.7, 0.4], [0.25, 0.4]];
      for (const [x, y] of c) if (window.__site.world.pick(x * 2 - 1, -(y * 2 - 1)) >= 0) return [x * innerWidth, y * innerHeight];
      return null;
    });
    if (!pt) throw new Error('no gallery image under candidates');
    await page.mouse.move(pt[0] - 260, pt[1] - 120);
    const mp = path2([[0, pt[0] - 260, pt[1] - 120], [0.3, pt[0], pt[1]]]);
    let clicked = false;
    await record(page, 'lightbox', 2, async (t) => {
      const [x, y] = mp(t);
      await page.mouse.move(x, y);
      if (t >= 0.45 && !clicked) { clicked = true; await page.mouse.click(x, y); }
    });
    await page.close();
  },

  // E: work grid — parallax columns, hover a card (6s)
  async grid(ctx) {
    const page = await openSite(ctx);
    await jump(page, '.work', H * 0.05);
    const cards = await page.$$eval('.card', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * 0.35]; }));
    const cy = (i) => cards[i][1];
    const mp = path2([[0, sx(1700), sy(900)], [1.6, cards[0][0], cy(0)], [2.8, cards[1][0], cy(1)], [4.0, cards[2][0], cy(2)], [5.2, cards[3][0], cy(3)], [6, cards[3][0], cy(3)]]);
    let s = false;
    await record(page, 'grid', 6, async (t) => {
      const [x, y] = mp(t);
      await page.mouse.move(x, y);
      if (!s) { s = true; await scrollTo(page, (await page.evaluate(() => document.querySelector('.work').getBoundingClientRect().top + scrollY)) + H * 0.95, 6.2); }
    });
    await page.close();
  },

  // F: switch to list view, hover rows with the floating preview (4s)
  async list(ctx) {
    const page = await openSite(ctx);
    await jump(page, '.work', H * (VERTICAL ? 0.2 : 0.6));
    const btn = await page.$eval('.view-toggle button[data-view="list"]', (b) => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await page.mouse.move(btn[0] - 200, btn[1] - 160);
    const mp = path2([[0, btn[0] - 200, btn[1] - 160], [0.35, btn[0], btn[1]], [1.5, sx(700), sy(430)], [2.3, sx(760), sy(560)], [3.1, sx(820), sy(690)], [4, sx(880), sy(800)]]);
    let clicked = false;
    await record(page, 'list', 4, async (t) => {
      const [x, y] = mp(t);
      await page.mouse.move(x, y);
      if (t >= 0.4 && !clicked) { clicked = true; await page.evaluate(() => document.querySelector('.view-toggle button[data-view="list"]').click()); }
    });
    await page.close();
  },

  // H: marquee + statement words rising (2s)
  async statement(ctx) {
    const page = await openSite(ctx);
    await jump(page, '.marquee', -H * 0.25);
    await page.mouse.move(sx(1700), sy(200));
    let s = false;
    await record(page, 'statement', 2, async () => {
      if (!s) { s = true; await scrollTo(page, (await page.evaluate(() => scrollY)) + H * 0.55, 2.0); }
    });
    await page.close();
  },

  // I: field section — dashed mark outlines pushed by the pointer, photo strip slides (6s)
  async field(ctx) {
    const page = await openSite(ctx);
    await jump(page, '.bts', -H * 0.05);
    const mp = P([[0, 400, 300], [1.5, 1500, 500], [3.0, 600, 800], [4.5, 1600, 250], [6, 960, 540]]);
    let s = false;
    await record(page, 'field', 6, async (t) => {
      const [x, y] = mp(t);
      await page.mouse.move(x, y);
      if (!s) { s = true; await scrollTo(page, (await page.evaluate(() => scrollY)) + H * 0.5, 6.0); }
    });
    await page.close();
  },

  // J: capability boxes wipe in, counters run (4s)
  async info(ctx) {
    const page = await openSite(ctx);
    await jump(page, '.info', -H * 0.85);
    await page.mouse.move(sx(1600), sy(900));
    let s = false;
    await record(page, 'info', 4, async (t) => {
      if (!s) { s = true; await scrollTo(page, (await page.evaluate(() => document.querySelector('.info').getBoundingClientRect().top + scrollY)) - 60, 2.2); }
      if (t > 2.4) await page.mouse.move(sx(lerp(1600, 1080, (t - 2.4) / 1.6)), sy(lerp(900, 520, (t - 2.4) / 1.6)));
    });
    await page.close();
  },

  // L: scroll into the footer, then drag-spin the chrome object (6s)
  async footer(ctx) {
    const page = await openSite(ctx);
    await jump(page, '.footer', -H * 0.9);
    await page.mouse.move(sx(700), sy(420));
    let s = false, down = false, up = false;
    const drag = P([[2.4, 700, 420], [3.3, 1350, 430], [3.6, 1350, 430], [4.4, 760, 420]]);
    await record(page, 'footer', 6, async (t) => {
      if (!s) { s = true; await scrollTo(page, (await page.evaluate(() => document.querySelector('.footer').getBoundingClientRect().top + scrollY)), 2.0); }
      if (t >= 2.4 && !down) { down = true; await page.mouse.down(); }
      if (t >= 2.4 && t <= 4.4) { const [x, y] = drag(t); await page.mouse.move(x, y); }
      if (t > 4.4 && !up) { up = true; await page.mouse.up(); }
    });
    await page.close();
  },
  // ONE continuous take through the whole site (60s). Hook words over the loading dot,
  // intro on the drop at 2s, then top → bottom, then "Back to top" rewinds and the mark
  // shrinks back to the dot (= frame 1, so it loops).
  async walk(ctx) {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.error('pageerror', e.message));
    const home = [W / 2, H * 0.78];
    await page.mouse.move(...home);
    await page.goto(`${BASE}/?capture&hold`, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => { window.__vt.until = () => !document.querySelector('.preloader'); });
    await page.waitForFunction(() => !document.querySelector('.preloader') && window.__site && window.__site.releaseIntro, null, { timeout: 30000 });

    // in-page helpers (GSAP → follows the virtual clock)
    await page.evaluate((v) => {
      const css = document.createElement('style');
      css.textContent = `
        #__hook{position:fixed;inset:0;z-index:96;pointer-events:none;display:grid;place-items:center}
        #__hook b{position:absolute;font-family:Syne,sans-serif;font-weight:800;text-transform:uppercase;letter-spacing:-.045em;line-height:.84;color:#0B0B0C;text-align:center;opacity:0;white-space:nowrap}
        #__hook b.acc{color:#FF4A1C}
        #__tag{position:fixed;left:50%;top:calc(50% + 70px);transform:translateX(-50%);z-index:96;pointer-events:none;font:500 ${v ? 26 : 22}px 'IBM Plex Mono',monospace;letter-spacing:.14em;color:#0B0B0C;opacity:0;white-space:nowrap}`;
      document.head.appendChild(css);
      const hook = document.createElement('div');
      hook.id = '__hook';
      const words = v ? ['What<br>if', 'Your<br>site', 'Could', 'Move?'] : ['What if', 'Your site', 'Could', 'Move?'];
      hook.innerHTML = words.map((w, i) => `<b class="${i === 3 ? 'acc' : ''}">${w}</b>`).join('');
      document.body.appendChild(hook);
      const tag = document.createElement('div');
      tag.id = '__tag';
      tag.textContent = 'HALCYON.STUDIO — BOOKING 2026';
      document.body.appendChild(tag);
      // fit each word to the frame width
      const maxW = innerWidth * (v ? 0.88 : 0.86);
      const base = v ? 260 : 320;
      hook.querySelectorAll('b').forEach((b) => {
        b.style.fontSize = base + 'px';
        const w = b.scrollWidth;
        if (w > maxW) b.style.fontSize = (base * maxW / w) + 'px';
      });
      const bs = hook.querySelectorAll('b');
      const tl = gsap.timeline();
      [0, 0.5, 1.0].forEach((at, i) => {
        tl.fromTo(bs[i], { opacity: 0, scale: 1.35, filter: 'blur(18px)' }, { opacity: 1, scale: 1, filter: 'blur(0px)', duration: 0.16, ease: 'power3.out' }, at)
          .to(bs[i], { scale: 0.97, duration: 0.34, ease: 'none' }, at + 0.16)
          .set(bs[i], { opacity: 0 }, at + 0.5);
      });
      tl.fromTo(bs[3], { opacity: 0, scale: 1.6, filter: 'blur(24px)', rotate: -4 }, { opacity: 1, scale: 1, filter: 'blur(0px)', rotate: 0, duration: 0.14, ease: 'power4.out' }, 1.5)
        .to(bs[3], { x: 10, duration: 0.03, repeat: 5, yoyo: true, ease: 'none' }, 1.64)
        .to(bs[3], { scale: 0.02, opacity: 0, duration: 0.2, ease: 'power3.in' }, 1.78);
      // reverse of the intro: mark → dot
      window.__unreveal = (dur) => {
        const st = window.__site.world.state, o = { p: 1 };
        gsap.to(o, { p: 0, duration: dur, ease: 'none', onUpdate: () => {
          const p = o.p, e = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
          st.shapeReveal = e; st.pulseReveal = e ** 12; st.mosaicReveal = Math.max(0, (e - 0.9) / 0.1);
        } });
      };
      window.__tagShow = () => gsap.timeline()
        .fromTo('#__tag', { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.5, ease: 'expo.out' })
        .to('#__tag', { opacity: 0, duration: 0.35 }, 1.1);
      window.__clickSel = (sel) => document.querySelector(sel).click();
    }, VERTICAL);

    // pointer: eased moves between targets
    const ptr = { x: home[0], y: home[1], fx: home[0], fy: home[1], tx: home[0], ty: home[1], t0: 0, t1: 0 };
    const goTo = (t, x, y, dur) => Object.assign(ptr, { fx: ptr.x, fy: ptr.y, tx: x, ty: y, t0: t, t1: t + dur });
    const rect = (sel, i = 0) => page.evaluate(({ sel, i }) => {
      const e = document.querySelectorAll(sel)[i];
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2, r.top, r.bottom];
    }, { sel, i });
    const visibleCards = () => page.evaluate(() => [...document.querySelectorAll('.card')]
      .map((e) => e.getBoundingClientRect())
      .filter((r) => r.top > innerHeight * 0.12 && r.top + r.height * 0.4 < innerHeight * 0.85)
      .map((r) => [r.left + r.width / 2, r.top + r.height * 0.4]));
    const docY = (sel, off = 0) => page.evaluate(({ sel, off }) => document.querySelector(sel).getBoundingClientRect().top + scrollY + off * innerHeight, { sel, off });
    const scroll = async (y, dur) => scrollTo(page, typeof y === 'number' ? y : await docY(y), dur);
    const click = (sel) => page.evaluate((s) => window.__clickSel(s), sel);
    const LIST_BTN = '.view-toggle button[data-view=list]';
    const TOP_LINK = '.footer__bottom a[data-scroll-to]';

    let cardIdx = 0;
    const events = [
      [2.0, async () => { await page.evaluate(() => window.__site.releaseIntro()); }],
      [2.8, async (t) => goTo(t, sx(760), sy(470), 0.8)],
      [3.6, async (t) => goTo(t, sx(1180), sy(380), 0.8)],
      [4.4, async (t) => goTo(t, sx(1240), sy(650), 0.8)],
      [5.2, async (t) => goTo(t, sx(840), sy(720), 0.8)],
      [6.0, async (t) => goTo(t, sx(700), sy(420), 0.8)],
      [6.8, async (t) => goTo(t, sx(1100), sy(300), 0.7)],
      [7.5, async (t) => goTo(t, W / 2, H * 0.6, 0.6)],
      // fly through the hole into the gallery
      [7.6, async () => scroll('.mosaic', 3.3)],
      [10.6, async () => caption(page, 'Real-time 3D.|In the browser.', { hideAfter: 2.3 })],
      [10.9, async () => scroll(H * 1.38, 3.0)],
      // open a gallery image
      [14.0, async (t) => {
        const pt = await page.evaluate(() => {
          const c = [[0.62, 0.68], [0.5, 0.62], [0.3, 0.7], [0.5, 0.5], [0.7, 0.4], [0.25, 0.4], [0.5, 0.75]];
          for (const [x, y] of c) if (window.__site.world.pick(x * 2 - 1, -(y * 2 - 1)) >= 0) return [x * innerWidth, y * innerHeight];
          return [innerWidth * 0.5, innerHeight * 0.62];
        });
        goTo(t, pt[0], pt[1], 0.7);
      }],
      [14.85, async () => { await page.mouse.click(ptr.x, ptr.y); }],
      [16.55, async () => { await page.keyboard.press('Escape'); }],
      // on to the work grid
      [17.4, async () => scroll('.work', 2.2)],
      [17.6, async (t) => goTo(t, W * 0.82, H * 0.82, 1.2)],
      [19.6, async () => scroll(await docY('.work__grid', VERTICAL ? 0.35 : 0.55), 7.0)],
      ...[20.2, 21.6, 23.0, 24.4, 25.8].map((at) => [at, async (t) => {
        const c = await visibleCards();
        if (c.length) { const p = c[cardIdx++ % c.length]; goTo(t, p[0], p[1], 0.75); }
      }]),
      // list view
      [26.9, async (t) => { const b = await rect(LIST_BTN); if (b) goTo(t, b[0], b[1], 0.45); }],
      [27.45, async () => click(LIST_BTN)],
      [28.4, async (t) => { const r = await rect('.row', 1); if (r) goTo(t, W * 0.42, r[1], 0.5); }],
      [29.0, async (t) => { const r = await rect('.row', 3); if (r) goTo(t, W * 0.46, r[1], 0.5); }],
      [29.6, async (t) => { const r = await rect('.row', 5); if (r) goTo(t, W * 0.5, r[1], 0.5); }],
      // marquee + statement
      [30.2, async () => scroll('.statement', 2.6)],
      [30.3, async (t) => goTo(t, W * 0.86, H * 0.2, 1.0)],
      // field: dashed outlines + photo strip
      [32.9, async () => scroll(await docY('.bts', 0.55), 7.0)],
      [33.2, async (t) => goTo(t, sx(400), sy(320), 1.3)],
      [34.6, async (t) => goTo(t, sx(1500), sy(520), 1.4)],
      [36.1, async (t) => goTo(t, sx(600), sy(800), 1.4)],
      [37.6, async (t) => goTo(t, sx(1550), sy(260), 1.4)],
      [39.1, async (t) => goTo(t, sx(960), sy(560), 0.8)],
      // capabilities + counters
      [40.0, async () => scroll(await docY('.info', -0.06), 2.0)],
      [42.4, async (t) => { const r = await rect('.box--services li', 1); if (r) goTo(t, r[0], r[1], 0.6); }],
      [43.2, async (t) => { const r = await rect('.box--services li', 3); if (r) goTo(t, r[0], r[1], 0.5); }],
      [43.9, async (t) => { const r = await rect('.box--clients li', 2); if (r) goTo(t, r[0], r[1], 0.6); }],
      [44.6, async (t) => { const r = await rect('.box--clients li', 5); if (r) goTo(t, r[0], r[1], 0.5); }],
      // footer
      [45.5, async () => scroll('.footer', 2.5)],
      [46.0, async (t) => goTo(t, sx(700), sy(380), 1.6)],
      [48.2, async () => { await page.mouse.down(); }],
      [48.25, async (t) => goTo(t, sx(1350), sy(390), 0.9)],
      [49.3, async (t) => goTo(t, sx(760), sy(380), 0.8)],
      [50.2, async () => { await page.mouse.up(); }],
      [50.4, async (t) => { const r = await rect('.footer__link'); if (r) goTo(t, r[0], r[1], 0.7); }],
      [51.4, async () => { await page.mouse.click(ptr.x, ptr.y); }],
      // rewind to the top and close the loop
      [53.0, async (t) => { const r = await rect(TOP_LINK); if (r) goTo(t, r[0], r[1], 0.6); }],
      [53.8, async () => click(TOP_LINK)],
      [54.0, async (t) => goTo(t, home[0], home[1], 1.6)],
      [56.1, async () => { await page.evaluate(() => document.querySelector('.hero-ui').classList.add('is-hidden')); }],
      [56.4, async () => { await page.evaluate(() => { window.__unreveal(0.9); }); }],
      [57.6, async () => { await page.evaluate(() => { window.__tagShow(); }); }],
    ];
    let next = 0;
    await record(page, 'walk', 60, async (t) => {
      while (next < events.length && t >= events[next][0] - 1e-6) { await events[next][1](t); next++; }
      const k = ptr.t1 > ptr.t0 ? Math.min(1, Math.max(0, (t - ptr.t0) / (ptr.t1 - ptr.t0))) : 1;
      const e = ease(k);
      ptr.x = lerp(ptr.fx, ptr.tx, e);
      ptr.y = lerp(ptr.fy, ptr.ty, e);
      await page.mouse.move(ptr.x, ptr.y);
    });
    await page.close();
  },

  // Cursor-swarm "builds" the site (video/swarm.js) — 18 s, recorded inside a browser-sized viewport.
  async swarm(ctx) {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.error('pageerror', e.message));
    await page.goto(`${BASE}/?capture&hold`, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => { window.__vt.until = () => !document.querySelector('.preloader'); });
    await page.waitForFunction(() => !document.querySelector('.preloader') && window.__site && window.__site.releaseIntro, null, { timeout: 30000 });
    await page.addScriptTag({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'swarm.js') });
    await record(page, 'swarm', 18);
    await page.close();
  },
};

async function card(ctx, name, seconds) {
  const page = await ctx.newPage();
  await page.goto(`${BASE}/video/cards.html?card=${name}${VERTICAL ? '&v=1' : ''}`, { waitUntil: 'networkidle' });
  await page.evaluate(() => window.cardReady);
  await sleep(300);
  const enc = encoder(path.join(OUT, `${name}.mp4`));
  const frames = Math.round(seconds * FPS);
  for (let f = 0; f < frames; f++) {
    await page.evaluate((t) => window.seek(t), f / FPS);
    await enc.write(await page.screenshot({ type: 'jpeg', quality: 95 }));
  }
  await enc.close();
  console.log(`  ${name} done (${frames} frames)`);
  await page.close();
}

/* ------------------------------------------------------------------- main */
const browser = await chromium.launch({
  channel: 'chrome', headless: true,
  args: ['--headless=new', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'],
});
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR });
await ctx.addInitScript(VT);

// warm the HTTP cache (images, fonts, libraries) so recordings don't wait on the network
{
  const p = await ctx.newPage();
  await p.goto(`${BASE}/?capture`, { waitUntil: 'load' });
  await p.waitForFunction(() => !document.body.classList.contains('is-loading'), null, { timeout: 40000 });
  await p.evaluate(async () => { for (const img of document.images) { img.loading = 'eager'; } });
  await p.evaluate(() => window.__site.lenis.scrollTo(document.body.scrollHeight, { immediate: true }));
  await sleep(2500);
  await p.close();
}

const order = ONLY.length ? ONLY : Object.keys(SEG);
for (const name of order) {
  if (existsSync(path.join(OUT, `${name}.mp4`))) { console.log('segment', name, 'already done — skipping'); continue; }
  console.log('segment', name);
  await SEG[name](ctx);
}
await browser.close();
