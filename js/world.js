// The fixed WebGL "world" behind the page:
//  - a paper-coloured overlay plane with a shape-shaped hole (the hero),
//  - a black, fogged 3D space of floating images and a chrome blob behind it.
// Scrolling the hero pushes the overlay plane into the camera (you fly through
// the hole); scrolling the gallery section moves the whole space past you.
import * as THREE from 'three';
import { TrailTexture } from './trail.js';
import { makeChromeBlob, envFor } from './blob3d.js';

/* ---------------------------------------------------------------- tuning */
const CFG = {
  hero: { fluid: 0.6, noise: 0.6, barrel: 6, barrelMobile: 1.5, uvScale: 1.4, pulseMult: 0.2 },
  mosaic: {
    delayFactor: 0.1, positionLerp: 0.05,
    fadeStart: 10, fadeEnd: 0,
    barrelMult: 100, barrelMultMobile: 25, fadeDivisor: 0.5, velocityLerp: 0.2,
    model: { rotationLerp: 0.4, positionYLerp: 0.8, scrollIntensity: 8 },
    fog: { near: 5, far: 85 },
    mobileSpread: 0.5,
  },
  camera: { fov: 50, z: 5 },
};

// our own layout of the floating gallery (x, y, z, width)
const ITEMS = [
  { pos: [-4.5, -3.6, -16], w: 4.6 },
  { pos: [6.4, 3.6, -24], w: 4.2 },
  { pos: [-9.2, 0.6, -29], w: 5.4 },
  { pos: [4.2, 2.4, -37], w: 5.0 },
  { pos: [8.4, -3.0, -44], w: 6.2 },
  { pos: [-6.4, -1.2, -52], w: 6.0 },
  { pos: [1.0, -2.6, -62], w: 6.6 },
];
const MODEL = { pos: [1.4, 6.5, -49], rot: [-4.3, 0, 3], scale: 2.4 };

/* --------------------------------------------------------------- shaders */
const BARREL = /* glsl */`
  vec2 barrelPincushion(vec2 uv, float strength) {
    vec2 st = uv - 0.5;
    float radius = 1.0 + strength * dot(st, st);
    return 0.5 + radius * st;
  }`;

const VERT = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const MASK_FRAG = /* glsl */`
  uniform float uShapeReveal;
  uniform float uPulseReveal;
  uniform float uProgress;
  uniform float uTime;
  uniform sampler2D uTrail;
  uniform vec2 uMeshSize;
  uniform vec3 uColor;
  uniform float uFluid;
  uniform float uNoise;
  uniform float uBarrel;
  uniform float uUvScale;
  uniform float uPulseMult;
  varying vec2 vUv;
  ${BARREL}
  // distance units: how fast the field rises away from the edge (controls edge softness)
  #define SDF_SCALE 9.0
  #define SHAPE_SIZE 1.3

  float hash(vec2 p) { return fract(1e4 * sin(17.0 * p.x + p.y * 0.1) * (0.1 + abs(sin(p.y * 13.0 + p.x)))); }
  float vnoise(vec2 x) {
    vec2 i = floor(x), f = fract(x);
    float a = hash(i), b = hash(i + vec2(1.0, 0.0)), c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
  }
  float sdCircle(vec2 p, float r) { return length(p) - r; }
  float smin(float a, float b, float k) {
    float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
    return mix(b, a, h) - k * h * (1.0 - h);
  }

  // Halcyon's own mark as a signed distance field (square domain, centre 0.5):
  // a rising half-sun over three horizon bars, melted together.
  float shapeSDF(vec2 uv) {
    vec2 p = (uv - 0.5) / SHAPE_SIZE;
    float sun = sdCircle(p - vec2(0.0, 0.07), 0.205);
    sun = max(sun, -(p.y - 0.015));              // keep only the upper half
    vec2 q;
    q = p - vec2(0.0, -0.035); float bar1 = length(max(abs(q) - vec2(0.235, 0.018), 0.0)) - 0.03;
    q = p - vec2(0.0, -0.125); float bar2 = length(max(abs(q) - vec2(0.15, 0.016), 0.0)) - 0.03;
    q = p - vec2(0.0, -0.21);  float bar3 = length(max(abs(q) - vec2(0.07, 0.014), 0.0)) - 0.03;
    float d = smin(sun, bar1, 0.03);
    d = smin(d, bar2, 0.045);
    d = smin(d, bar3, 0.045);
    // satellite moon, top right
    d = smin(d, sdCircle(p - vec2(0.3, 0.27), 0.05), 0.02);
    return d * SHAPE_SIZE * SDF_SCALE;
  }

  void main() {
    float meshRatio = uMeshSize.x / uMeshSize.y;
    float pulse = uPulseReveal * uPulseMult;
    float uvScale = uUvScale - pulse;
    vec2 uv = (vUv - 0.5) * uvScale + 0.5;
    vec2 uvBarrel = barrelPincushion(uv, -uProgress * uBarrel);
    if (meshRatio > 1.0) uvBarrel.x = (uvBarrel.x - 0.5) * meshRatio + 0.5;
    else uvBarrel.y = (uvBarrel.y - 0.5) / meshRatio + 0.5;

    // pointer trail smears the edge with grainy noise (fades out as you scroll)
    float fnoise = pow(1.0 - uProgress, 4.0) * vnoise(uvBarrel * 1000.0) * uNoise;
    vec3 trail = texture2D(uTrail, vUv).rgb * fnoise;
    vec2 shapeUv = uvBarrel - trail.xy * uFluid;

    float sdfShape = shapeSDF(shapeUv);
    vec2 circleUv = vUv - 0.5;
    circleUv.x *= meshRatio;
    float sdfDot = sdCircle(circleUv, 0.01);

    // the loading dot morphs into the mark
    float sdf = mix(sdfShape, sdfDot, 1.0 - uShapeReveal);
    float edgeGuard = smoothstep(0.0, 0.05, abs(sdf));
    float sdfClean = mix(sdfShape, sdf, edgeGuard);
    float sdfGuarded = mix(sdfClean, sdf, edgeGuard);
    sdf = mix(sdf, sdfGuarded, uShapeReveal);

    float mask = mix(smoothstep(0.001, 0.003, sdf), smoothstep(0.0, 0.003, sdf), pow(uShapeReveal, 4.0));
    // final state: a soft, vignetted window instead of a hard cut-out
    float soft = length(circleUv) + smoothstep(-1.0, 1.0, sdf) + 0.3;
    mask = mix(mask, soft, uPulseReveal);
    mask = pow(mask, 4.0);

    gl_FragColor = vec4(uColor, clamp(mask, 0.0, 1.0));
  }`;

const MEDIA_FRAG = /* glsl */`
  uniform sampler2D uTex;
  uniform float uVelocity;
  uniform float uBarrelMult;
  uniform float uOpacity;
  uniform vec2 uPointer;
  uniform float uHover;
  varying vec2 vUv;
  ${BARREL}
  void main() {
    vec2 uv = clamp(vUv + uPointer, vec2(0.0), vec2(1.0));
    // hovering zooms the picture inside its frame with a soft lens bulge
    uv = (uv - 0.5) * (1.0 - uHover * 0.08) + 0.5;
    vec2 uvBarrel = barrelPincushion(uv, uVelocity * uBarrelMult - uHover * 0.35);
    vec4 c = texture2D(uTex, uvBarrel);
    c.rgb *= 1.0 + uHover * 0.12;
    gl_FragColor = vec4(c.rgb, c.a * uOpacity);
    #include <colorspace_fragment>
  }`;

/* ----------------------------------------------------------------- world */
export function createWorld(canvas, { images, mouse }) {
  const isTouch = matchMedia('(hover: none)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setClearColor(0x000000, 1);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  scene.fog = new THREE.Fog(0x000000, CFG.mosaic.fog.near, CFG.mosaic.fog.far);
  scene.environment = envFor(renderer);

  const camera = new THREE.PerspectiveCamera(CFG.camera.fov, 1, 0.1, 200);
  camera.position.set(0, 0, CFG.camera.z);

  const lerp = THREE.MathUtils.lerp;
  const raycaster = new THREE.Raycaster();
  const clamp = THREE.MathUtils.clamp;

  /* ---- gallery group ---- */
  const group = new THREE.Group();
  scene.add(group);
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin('anonymous');
  const media = ITEMS.map((it, i) => {
    const uniforms = {
      uTex: { value: new THREE.Texture() },
      uVelocity: { value: 0 },
      uBarrelMult: { value: isTouch ? CFG.mosaic.barrelMultMobile : CFG.mosaic.barrelMult },
      uOpacity: { value: 0 },
      uPointer: { value: new THREE.Vector2() },
      uHover: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: MEDIA_FRAG, transparent: true, depthWrite: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    mesh.scale.set(it.w * 1.45, it.w * 1.45 * 0.66, 1);
    // tall screens: pull items in horizontally so they stay in frame
    const aspect = window.innerWidth / window.innerHeight;
    const spreadX = isTouch ? CFG.mosaic.mobileSpread : aspect < 1 ? Math.max(0.42, aspect * 0.8) : 1;
    const spreadY = isTouch ? CFG.mosaic.mobileSpread : 1;
    mesh.position.set(it.pos[0] * spreadX, it.pos[1] * spreadY, it.pos[2]);
    mesh.userData.base = mesh.position.clone();
    mesh.userData.index = i;
    group.add(mesh);
    loader.load(images[i % images.length], (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      uniforms.uTex.value = tex;
      const a = tex.image.width / tex.image.height;
      mesh.scale.set(it.w * 1.45, (it.w * 1.45) / a, 1);
      media[i].size.set(mesh.scale.x, mesh.scale.y);
    });
    return { mesh, uniforms, size: new THREE.Vector2(mesh.scale.x, mesh.scale.y) };
  });

  const model = makeChromeBlob();
  model.mesh.scale.setScalar(MODEL.scale);
  model.mesh.position.set(...MODEL.pos);
  model.mesh.rotation.set(...MODEL.rot);
  group.add(model.mesh);
  const orbitLight = new THREE.PointLight(0xff4a1c, 10, 0, 0.5);
  scene.add(new THREE.AmbientLight(0xffffff, 1));
  group.add(orbitLight);

  // depth of the whole gallery, so progress 1 = the deepest item reaches the camera
  const zs = ITEMS.map((i) => i.pos[2]).concat(MODEL.pos[2]);
  const minZ = Math.min(...zs), maxZ = Math.max(...zs);
  const totalDepth = Math.abs(minZ - maxZ) + Math.abs(maxZ) + 5;

  /* ---- hero overlay plane ---- */
  const trail = new TrailTexture({ size: 512 });
  const maskUniforms = {
    uShapeReveal: { value: 0 },
    uPulseReveal: { value: 0 },
    uProgress: { value: 0 },
    uTime: { value: 0 },
    uTrail: { value: trail.texture },
    uMeshSize: { value: new THREE.Vector2(1, 1) },
    // raw sRGB (the shader writes it straight out) so it matches the CSS paper colour
    uColor: { value: new THREE.Vector3(236 / 255, 234 / 255, 228 / 255) },
    uFluid: { value: CFG.hero.fluid },
    uNoise: { value: isTouch ? 0 : CFG.hero.noise },
    uBarrel: { value: isTouch ? CFG.hero.barrelMobile : CFG.hero.barrel },
    uUvScale: { value: CFG.hero.uvScale },
    uPulseMult: { value: CFG.hero.pulseMult },
  };
  const maskMat = new THREE.ShaderMaterial({
    uniforms: maskUniforms, vertexShader: VERT, fragmentShader: MASK_FRAG,
    transparent: true, depthWrite: false, depthTest: false, fog: false, toneMapped: false,
  });
  const overlay = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), maskMat);
  overlay.renderOrder = 10;
  scene.add(overlay);

  /* ---- state ---- */
  const state = {
    heroProgress: 0,
    mosaicProgress: 0,
    lastMosaic: 0,
    velocity: 0,
    shapeReveal: 0,
    pulseReveal: 0,
    mosaicReveal: 0,
    active: true,
    hovered: -1,
    pointer: new THREE.Vector2(),
  };

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const vh = 2 * CFG.camera.z * Math.tan(THREE.MathUtils.degToRad(CFG.camera.fov / 2));
    overlay.scale.set(vh * camera.aspect, vh, 1);
    maskUniforms.uMeshSize.value.set(vh * camera.aspect, vh);
  }
  resize();
  window.addEventListener('resize', resize);

  let lastMove = -1;
  const clock = new THREE.Clock();
  (function frame() {
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    if (!state.active) return;
    const t = clock.elapsedTime;

    // pointer trail
    if (mouse.moveId !== lastMove) {
      lastMove = mouse.moveId;
      trail.add((mouse.x + 1) / 2, (mouse.y + 1) / 2);
    }
    trail.update(dt);

    // hero overlay flies into the camera
    overlay.position.z = state.heroProgress * camera.position.z;
    maskUniforms.uShapeReveal.value = state.shapeReveal;
    maskUniforms.uPulseReveal.value = state.pulseReveal;
    maskUniforms.uProgress.value = state.heroProgress;
    maskUniforms.uTime.value = t;
    overlay.visible = state.heroProgress < 0.999;

    // gallery moves past the camera
    const o = state.mosaicProgress;
    const z = o * totalDepth;
    group.position.z = z;
    state.velocity = lerp(state.velocity, o - state.lastMosaic, CFG.mosaic.velocityLerp);
    state.lastMosaic = o;
    const fade = clamp((1 - o) / CFG.mosaic.fadeDivisor, 0, 1) * state.mosaicReveal;
    const s = isTouch ? 0 : 1 - THREE.MathUtils.smoothstep(o, 0, 0.04);
    state.pointer.x = lerp(state.pointer.x, 0.0025 * mouse.x * s, 0.055);
    state.pointer.y = lerp(state.pointer.y, 0.0018 * mouse.y * s, 0.055);
    const wp = new THREE.Vector3();
    for (const m of media) {
      const b = m.mesh.userData.base;
      const tx = b.x > 0 ? b.x + z * CFG.mosaic.delayFactor : b.x - z * CFG.mosaic.delayFactor;
      const ty = b.y > 0 ? b.y + z * CFG.mosaic.delayFactor : b.y - z * CFG.mosaic.delayFactor;
      m.mesh.position.x = lerp(m.mesh.position.x, tx, CFG.mosaic.positionLerp);
      m.mesh.position.y = lerp(m.mesh.position.y, ty, CFG.mosaic.positionLerp);
      m.mesh.getWorldPosition(wp);
      const dist = Math.abs(wp.z - camera.position.z);
      const near = clamp((dist - CFG.mosaic.fadeEnd) / (CFG.mosaic.fadeStart - CFG.mosaic.fadeEnd), 0, 1);
      m.uniforms.uVelocity.value = state.velocity;
      m.uniforms.uOpacity.value = fade * near;
      m.uniforms.uPointer.value.copy(state.pointer);
      const h = lerp(m.uniforms.uHover.value, state.hovered === m.mesh.userData.index ? 1 : 0, 0.12);
      m.uniforms.uHover.value = h;
      m.mesh.scale.set(m.size.x * (1 + h * 0.06), m.size.y * (1 + h * 0.06), 1);
    }

    // chrome blob tumbles and sinks as you travel
    const k = z / (Math.abs(minZ) || 1);
    const mc = CFG.mosaic.model;
    model.mesh.rotation.x = lerp(model.mesh.rotation.x, -(k * Math.PI * 2) - Math.PI / 6 + MODEL.rot[0], mc.rotationLerp);
    model.mesh.position.y = lerp(MODEL.pos[1], MODEL.pos[1] + 1 - mc.scrollIntensity * k, mc.positionYLerp);
    model.material.opacity = state.mosaicReveal;
    model.tick(t, Math.min(Math.abs(state.velocity) * 40, 0.25));
    const ot = t * 0.77;
    orbitLight.position.set(
      MODEL.pos[0] + (Math.cos(ot) + 0.3 * Math.sin(2.37 * ot)) * 1.2 * MODEL.scale,
      model.mesh.position.y + (Math.sin(0.73 * ot) + 0.25 * Math.cos(1.93 * ot)) * 1.2 * MODEL.scale,
      MODEL.pos[2] + 0.58 * MODEL.scale * 3
    );

    scene.fog.near = CFG.mosaic.fog.near + z;
    scene.fog.far = CFG.mosaic.fog.far + z;

    renderer.render(scene, camera);
  })();

  return {
    state,
    /** intro: dot → mark over 0.9s (cubic in-out), soft window snaps in at the end */
    reveal(duration = 0.9) {
      return new Promise((resolve) => {
        const t0 = performance.now();
        const step = () => {
          const p = Math.min(1, (performance.now() - t0) / 1000 / duration);
          const e = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
          state.shapeReveal = e;
          state.pulseReveal = e ** 12;
          state.mosaicReveal = Math.max(0, (e - 0.9) / 0.1);
          if (p < 1) requestAnimationFrame(step); else resolve();
        };
        step();
      });
    },
    setHero(p) { state.heroProgress = p; },
    /** index of the gallery image under the pointer (NDC coords), or -1 */
    pick(x, y) {
      if (!state.active || state.heroProgress < 0.98) return -1;
      raycaster.setFromCamera(new THREE.Vector2(x, y), camera);
      const hits = raycaster.intersectObjects(media.filter((m) => m.uniforms.uOpacity.value > 0.25).map((m) => m.mesh));
      return hits.length ? hits[0].object.userData.index : -1;
    },
    setHovered(i) { state.hovered = i; },
    /** on-screen rectangle (px) of a gallery image */
    screenRect(i) {
      const m = media[i].mesh;
      const pts = [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]].map(([a, b]) => {
        const v = new THREE.Vector3(a, b, 0).applyMatrix4(m.matrixWorld).project(camera);
        return [(v.x + 1) / 2 * window.innerWidth, (1 - v.y) / 2 * window.innerHeight];
      });
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      return { left: Math.min(...xs), top: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
    },
    setMosaic(p) { state.mosaicProgress = p; },
    setActive(v) { state.active = v; canvas.style.visibility = v ? 'visible' : 'hidden'; },
  };
}
