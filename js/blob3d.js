// Liquid-chrome blob: noise-displaced sphere with iridescent metal material.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const NOISE = /* glsl */`
vec3 mod289(vec3 x){ return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x){ return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x){ return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r){ return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v){
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(
            i.z + vec4(0.0, i1.z, i2.z, 1.0))
          + i.y + vec4(0.0, i1.y, i2.y, 1.0))
          + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}
`;

/** Liquid-chrome blob mesh. Call tick(t) each frame. */
export function makeChromeBlob({ detail = 48 } = {}) {
  const uniforms = { uTime: { value: 0 }, uAmp: { value: 0.22 }, uFreq: { value: 0.8 } };
  const material = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 1,
    roughness: 0.12,
    clearcoat: 1,
    clearcoatRoughness: 0.1,
    iridescence: 1,
    iridescenceIOR: 1.6,
    iridescenceThicknessRange: [120, 720],
    transparent: true,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float uTime; uniform float uAmp; uniform float uFreq;
        ${NOISE}
        vec3 dispP(vec3 p) {
          vec3 n = normalize(p);
          float k = snoise(n * uFreq + vec3(0.0, 0.0, uTime * 0.25));
          k += 0.22 * snoise(n * uFreq * 2.0 - vec3(uTime * 0.2));
          return n * (1.0 + k * uAmp);
        }`)
      .replace('#include <beginnormal_vertex>', `
        vec3 nrm0 = normalize(position);
        vec3 tng = normalize(cross(nrm0, abs(nrm0.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
        vec3 btg = normalize(cross(nrm0, tng));
        float eps = 0.015;
        vec3 dp0 = dispP(position);
        vec3 dp1 = dispP(nrm0 + tng * eps);
        vec3 dp2 = dispP(nrm0 + btg * eps);
        vec3 objectNormal = normalize(cross(dp1 - dp0, dp2 - dp0));
        #ifdef USE_TANGENT
          vec3 objectTangent = vec3(tangent.xyz);
        #endif`)
      .replace('#include <begin_vertex>', 'vec3 transformed = dp0;');
  };
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, detail), material);
  return {
    mesh,
    material,
    tick(t, boost = 0) {
      uniforms.uTime.value = t;
      uniforms.uAmp.value += ((0.22 + boost) - uniforms.uAmp.value) * 0.08;
    },
  };
}

export function envFor(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  return pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
}

/**
 * Footer object: tilts with scroll progress, spins when dragged sideways
 * (with momentum), lit by a point light on a wandering orbit.
 */
export function createFooterBlob(canvas, section) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.environment = envFor(renderer);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 50);
  camera.position.set(0, 0, 5);

  const blob = makeChromeBlob();
  scene.add(blob.mesh);
  const ambient = new THREE.AmbientLight(0xffffff, 1.05);
  const point = new THREE.PointLight(0xff4a1c, 7, 0, 0.6);
  scene.add(ambient, point);

  const state = { visible: false, progress: 0, spin: 0, dragging: false, dx: 0, boost: 0 };
  new IntersectionObserver(([e]) => { state.visible = e.isIntersecting; }).observe(section);

  // drag to spin (ignores links/buttons)
  let start = null, last = null;
  section.addEventListener('pointerdown', (e) => {
    if (e.target.closest('a, button')) return;
    start = last = e.clientX;
  });
  section.addEventListener('pointermove', (e) => {
    if (start === null) return;
    if (!state.dragging && Math.abs(e.clientX - start) > 6) {
      state.dragging = true;
      section.setPointerCapture(e.pointerId);
      section.classList.add('is-dragging');
      last = e.clientX;
      return;
    }
    if (state.dragging) { state.dx += e.clientX - last; last = e.clientX; }
  });
  const end = (e) => {
    if (state.dragging && e.pointerId !== undefined) { try { section.releasePointerCapture(e.pointerId); } catch { /* not captured */ } }
    state.dragging = false; start = last = null;
    section.classList.remove('is-dragging');
  };
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => section.addEventListener(ev, end));

  let vh = 5.5;
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    vh = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  }
  resize();
  window.addEventListener('resize', resize);

  const clock = new THREE.Clock();
  const lerp = THREE.MathUtils.lerp;
  (function frame() {
    requestAnimationFrame(frame);
    if (!state.visible) return;
    const t = clock.getElapsedTime();
    blob.tick(t, state.boost);
    const m = blob.mesh;
    m.scale.setScalar(1.15 * Math.min(Math.min(1, camera.aspect), Math.min(1, vh / 5.5)));
    m.position.set(0, 0.3, 0);
    m.rotation.x = lerp(m.rotation.x, -(Math.min(Math.max(state.progress, 0), 1) * Math.PI) * 1.15, 0.26);
    m.rotation.z = Math.PI;
    if (state.dx) { state.spin += (-state.dx / Math.max(1, canvas.clientWidth)) * Math.PI * 0.6; state.dx = 0; }
    m.rotation.y += state.spin;
    state.spin *= state.dragging ? 0.9 : 0.965;
    if (Math.abs(state.spin) < 1e-5) state.spin = 0;
    const o = t * 1.07;
    point.position.set(
      (Math.cos(o) + 0.3 * Math.sin(2.37 * o)) * 1.05,
      (Math.sin(0.73 * o) + 0.25 * Math.cos(1.93 * o)) * 1.05,
      1.94 + 0.4 * Math.sin(0.51 * o)
    );
    renderer.render(scene, camera);
  })();

  return {
    setProgress(p) { state.progress = p; },
    setBoost(v) { state.boost = v; },
  };
}
