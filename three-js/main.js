/* ═══════════════════════════════════════════════════════════════════
   FORM — Material Transformation
   main.js — Three.js r128 + GSAP 3 ScrollTrigger
   ═══════════════════════════════════════════════════════════════════ */

'use strict';

/* ─────────────────────────────────────────────────────────────────
   1. RENDERER
───────────────────────────────────────────────────────────────── */
const canvas = document.getElementById('canvas');

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias        : true,
  powerPreference  : 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping         = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.3;
renderer.outputEncoding      = THREE.sRGBEncoding;
renderer.shadowMap.enabled   = false; // not needed, improves perf

/* ─────────────────────────────────────────────────────────────────
   2. SCENE & CAMERA
───────────────────────────────────────────────────────────────── */
const scene    = new THREE.Scene();
const bgColor  = new THREE.Color(0.024, 0.024, 0.031);
scene.background = bgColor;

const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  0.1,
  100
);
camera.position.set(0, 0, 4.0);

/* ─────────────────────────────────────────────────────────────────
   3. GEOMETRIES
   HD = smooth solid/metallic states
   LD = sparse wireframe (shows structure)
   BLOOM = slightly larger, back-side glow halo
───────────────────────────────────────────────────────────────── */
const geoHD    = new THREE.TorusKnotGeometry(0.85, 0.27, 256, 32, 2, 3);
const geoLD    = new THREE.TorusKnotGeometry(0.85, 0.27, 72,  10, 2, 3);
const geoBloom = new THREE.TorusKnotGeometry(0.96, 0.35, 128, 24, 2, 3);

/* ─────────────────────────────────────────────────────────────────
   4. MATERIALS
───────────────────────────────────────────────────────────────── */

// Primary solid material — PBR, transitions through all solid states
const solidMat = new THREE.MeshStandardMaterial({
  color       : new THREE.Color(0.08, 0.04, 0.08),
  roughness   : 0.88,
  metalness   : 0.05,
  emissive    : new THREE.Color(0, 0, 0),
  emissiveIntensity: 0,
  transparent : true,
  opacity     : 1.0,
});

// Wireframe material — Signal state
const wireMat = new THREE.MeshBasicMaterial({
  color      : new THREE.Color(0.0, 0.95, 0.82),
  wireframe  : true,
  transparent: true,
  opacity    : 0.0,
});

// Bloom halo — rendered from inside-out for glow illusion
const bloomMat = new THREE.MeshBasicMaterial({
  color      : new THREE.Color(1.0, 0.36, 0.05),
  side       : THREE.BackSide,
  transparent: true,
  opacity    : 0.0,
});

/* ─────────────────────────────────────────────────────────────────
   5. MESHES
───────────────────────────────────────────────────────────────── */
const solidMesh = new THREE.Mesh(geoHD,    solidMat);
const wireMesh  = new THREE.Mesh(geoLD,    wireMat);
const bloomMesh = new THREE.Mesh(geoBloom, bloomMat);

// Group allows unified rotation while individual meshes control visibility
const group = new THREE.Group();
group.add(solidMesh, wireMesh, bloomMesh);
scene.add(group);

/* ─────────────────────────────────────────────────────────────────
   6. PARTICLE FIELD (appears during Signal / wireframe section)
   Placed in world space so they orbit gently around the object
───────────────────────────────────────────────────────────────── */
const PARTICLE_COUNT = 450;
const pPos = new Float32Array(PARTICLE_COUNT * 3);

for (let i = 0; i < PARTICLE_COUNT; i++) {
  // Distribute on surface of a fuzzy sphere shell
  const phi   = Math.acos(2 * Math.random() - 1);
  const theta = Math.random() * Math.PI * 2;
  const r     = 1.5 + Math.random() * 2.0;
  pPos[i * 3]     = r * Math.sin(phi) * Math.cos(theta);
  pPos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
  pPos[i * 3 + 2] = r * Math.cos(phi);
}

const particleGeo = new THREE.BufferGeometry();
particleGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));

const particleMat = new THREE.PointsMaterial({
  color         : 0x00ffcc,
  size          : 0.017,
  sizeAttenuation: true,
  transparent   : true,
  opacity       : 0.0,
});

const particles = new THREE.Points(particleGeo, particleMat);
scene.add(particles); // world space — intentionally outside group

/* ─────────────────────────────────────────────────────────────────
   7. LIGHTING
   Key + Fill + Rim — colors animated per section
───────────────────────────────────────────────────────────────── */
const ambientLight = new THREE.AmbientLight(0xffffff, 0.30);
scene.add(ambientLight);

const keyLight = new THREE.PointLight(0xff8833, 2.5, 14);
keyLight.position.set(2.5, 2.0, 2.5);
scene.add(keyLight);

const fillLight = new THREE.PointLight(0x3355ff, 1.5, 12);
fillLight.position.set(-2.5, -1.5, 1.5);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0xffffff, 0.20);
rimLight.position.set(0, 4, -3);
scene.add(rimLight);

/* ─────────────────────────────────────────────────────────────────
   8. STATE OBJECT
   GSAP only tweens plain numbers — Three.js reads them each frame.
   Named compactly to keep ScrollTrigger blocks readable.
───────────────────────────────────────────────────────────────── */
const S = {
  /* — material — */
  roughness       : 0.88,
  metalness       : 0.05,
  r : 0.08, g : 0.04, b : 0.08,      // object base color (linear)
  emR: 0,   emG: 0,   emB: 0,        // emissive color
  emI : 0.0,                          // emissiveIntensity
  solidOp : 1.0,                      // solid mesh opacity
  wireOp  : 0.0,                      // wireframe opacity
  bloomOp : 0.0,                      // bloom halo opacity
  particleOp : 0.0,                   // particle field opacity

  /* — group transform — */
  scale    : 1.0,

  /* — camera targets (lerped in RAF) — */
  camZ : 4.0,
  camY : 0.0,

  /* — rotation — */
  rotSpeed : 0.0030,                  // radians per frame

  /* — key light — */
  kR: 1.0, kG: 0.53, kB: 0.20, kI: 2.5,
  /* — fill light — */
  fR: 0.20, fG: 0.33, fB: 1.0, fI: 1.5,
  /* — ambient — */
  aI: 0.30,

  /* — background (linear) — */
  bgR: 0.024, bgG: 0.024, bgB: 0.031,

  /* — mouse influence (0 = off, 1 = full interactive) — */
  mouseInfluence: 0.0,
};

/* ─────────────────────────────────────────────────────────────────
   9. MOUSE TRACKING
───────────────────────────────────────────────────────────────── */
let mouseNX = 0, mouseNY = 0;          // normalized (-1..1), smoothed
let rawNX   = 0, rawNY   = 0;          // raw normalized

// Cursor DOM elements
const cursorEl     = document.getElementById('cursor');
const cursorRingEl = document.getElementById('cursor-ring');
let   lagX = window.innerWidth  / 2;
let   lagY = window.innerHeight / 2;
let   tgtX = lagX, tgtY = lagY;

document.addEventListener('mousemove', (e) => {
  rawNX = (e.clientX / window.innerWidth  - 0.5) * 2.0;
  rawNY = -(e.clientY / window.innerHeight - 0.5) * 2.0;
  tgtX  = e.clientX;
  tgtY  = e.clientY;
  // Dot cursor follows instantly
  cursorEl.style.left = e.clientX + 'px';
  cursorEl.style.top  = e.clientY + 'px';
});

/* ─────────────────────────────────────────────────────────────────
   10. PAGE LOAD: intro overlay fade
───────────────────────────────────────────────────────────────── */
gsap.to('#intro-overlay', {
  opacity   : 0,
  duration  : 1.6,
  delay     : 0.25,
  ease      : 'power2.inOut',
  onComplete: () => {
    document.getElementById('intro-overlay').style.display = 'none';
  },
});

/* ─────────────────────────────────────────────────────────────────
   11. GSAP + SCROLLTRIGGER
───────────────────────────────────────────────────────────────── */
gsap.registerPlugin(ScrollTrigger);

const SCRUB = 1.8; // global scrub ease amount

/* ── Progress bar ─────────────────────────────────────────────── */
ScrollTrigger.create({
  trigger : '#scroll-wrapper',
  start   : 'top top',
  end     : 'bottom bottom',
  onUpdate: (self) => {
    document.getElementById('progress-bar').style.width =
      (self.progress * 100) + '%';
  },
});

/* ── Dot nav section tracking ─────────────────────────────────── */
const SECTIONS   = ['#s0','#s1','#s2','#s3','#s4','#s5'];
const dots       = document.querySelectorAll('.dot');

function setDot(i) {
  dots.forEach((d, j) => d.classList.toggle('active', i === j));
}

SECTIONS.forEach((sel, i) => {
  ScrollTrigger.create({
    trigger   : sel,
    start     : 'top center',
    end       : 'bottom center',
    onEnter   : () => setDot(i),
    onEnterBack: () => setDot(i),
  });
});

dots.forEach((dot) => {
  dot.addEventListener('click', () => {
    const i = parseInt(dot.dataset.index);
    document.querySelector(SECTIONS[i]).scrollIntoView({ behavior: 'smooth' });
  });
});

/* ── Text block reveals ───────────────────────────────────────── */
// Set GSAP initial state (avoids CSS transform conflicts)
gsap.set('.text-block:not(#hero-text)', { opacity: 0, y: 32 });

document.querySelectorAll('.text-block:not(#hero-text)').forEach((el) => {
  const section  = el.closest('.section');
  const isVoid   = (section.id === 's5');

  gsap.to(el, {
    opacity : 1,
    y       : 0,
    duration: 0.9,
    ease    : 'power3.out',
    scrollTrigger: {
      trigger      : section,
      start        : isVoid ? 'top 25%' : 'top 62%',
      toggleActions: 'play none none reverse',
    },
  });
});

/* ──────────────────────────────────────────────────────────────
   SECTION TRANSITIONS
   Each gsap.to() animates the shared state object `S`.
   The render loop reads S every frame and pushes values
   into Three.js objects — giving buttery-smooth transitions.
────────────────────────────────────────────────────────────── */

/* ── HERO → ORIGINS ─────────────────────── rubber / matte red */
gsap.to(S, {
  roughness : 1.00, metalness : 0.00,
  r: 0.52, g: 0.06, b: 0.06,
  bgR: 0.040, bgG: 0.016, bgB: 0.016,
  kR: 1.0, kG: 0.12, kB: 0.04, kI: 3.8,
  fR: 0.08, fG: 0.04, fB: 0.30, fI: 0.8,
  aI: 0.20,
  camZ: 3.60, camY:  0.0,
  rotSpeed: 0.0022,
  scrollTrigger: { trigger:'#s1', start:'top bottom', end:'top top', scrub:SCRUB },
});

/* ── ORIGINS → FORGE ────────────────────── chrome / metallic */
gsap.to(S, {
  roughness : 0.04, metalness : 1.00,
  r: 0.70, g: 0.76, b: 0.87,
  bgR: 0.020, bgG: 0.020, bgB: 0.052,
  kR: 0.5, kG: 0.65, kB: 1.0, kI: 5.8,
  fR: 0.9, fG: 0.95, fB: 1.0, fI: 3.5,
  aI: 0.10,
  camZ: 3.90, camY: 0.22,
  rotSpeed: 0.0042,
  scrollTrigger: { trigger:'#s2', start:'top bottom', end:'top top', scrub:SCRUB },
});

/* ── FORGE → SIGNAL ─────────────────────── wireframe / cyan */
gsap.to(S, {
  solidOp    : 0.00,
  wireOp     : 0.90,
  particleOp : 0.65,
  bgR: 0.000, bgG: 0.024, bgB: 0.018,
  kR: 0.0, kG: 1.0, kB: 0.8, kI: 2.0,
  fR: 0.0, fG: 0.5, fB: 0.9, fI: 1.2,
  aI: 0.04,
  camZ: 4.60, camY:  0.0,
  rotSpeed: 0.0016,
  scrollTrigger: { trigger:'#s3', start:'top bottom', end:'top top', scrub:SCRUB },
});

/* ── SIGNAL → IGNITION ──────────────────── plasma / glow */
gsap.to(S, {
  solidOp    : 1.00,
  wireOp     : 0.00,
  particleOp : 0.00,
  roughness  : 0.28, metalness: 0.55,
  r: 0.12, g: 0.04, b: 0.01,
  emR: 1.0, emG: 0.35, emB: 0.04,
  emI : 2.4,
  bloomOp: 0.14,
  bgR: 0.050, bgG: 0.015, bgB: 0.001,
  kR: 1.0, kG: 0.22, kB: 0.0, kI: 7.0,
  fR: 1.0, fG: 0.08, fB: 0.0, fI: 1.8,
  aI: 0.07,
  camZ: 3.20, camY:  0.0,
  rotSpeed: 0.0058,
  mouseInfluence: 1.0,
  scrollTrigger: { trigger:'#s4', start:'top bottom', end:'top top', scrub:SCRUB },
});

/* ── IGNITION → VOID ────────────────────── dissolution */
gsap.to(S, {
  solidOp    : 0.00,
  bloomOp    : 0.00,
  emI        : 0.00,
  scale      : 0.12,
  bgR: 0.000, bgG: 0.000, bgB: 0.000,
  kI: 0.0, fI: 0.0, aI: 0.0,
  rotSpeed   : 0.025,          // spins fast as it collapses
  mouseInfluence: 0.0,
  scrollTrigger: { trigger:'#s5', start:'top bottom', end:'top top', scrub:SCRUB },
});

/* ─────────────────────────────────────────────────────────────────
   12. RENDER LOOP
───────────────────────────────────────────────────────────────── */
let time = 0;

function tick() {
  requestAnimationFrame(tick);
  time += 0.016;

  /* — Smooth mouse (exponential lerp) — */
  mouseNX += (rawNX - mouseNX) * 0.065;
  mouseNY += (rawNY - mouseNY) * 0.065;

  /* — Cursor ring: lagged follow — */
  lagX += (tgtX - lagX) * 0.105;
  lagY += (tgtY - lagY) * 0.105;
  cursorRingEl.style.left = lagX + 'px';
  cursorRingEl.style.top  = lagY + 'px';

  /* ─ Push state → solid material ──────────────────────────── */
  solidMat.color.setRGB(S.r, S.g, S.b);
  solidMat.roughness = S.roughness;
  solidMat.metalness = S.metalness;
  solidMat.emissive.setRGB(S.emR, S.emG, S.emB);

  // Pulsing glow — only active during Ignition
  const pulseMult = S.mouseInfluence > 0.05
    ? 1.0 + Math.sin(time * 2.9) * 0.28
    : 1.0;
  solidMat.emissiveIntensity = S.emI * pulseMult;
  solidMat.opacity = S.solidOp;

  /* ─ Wireframe ─────────────────────────────────────────────── */
  wireMat.opacity = S.wireOp;

  /* ─ Bloom halo ────────────────────────────────────────────── */
  const bloomPulse = S.bloomOp * (S.mouseInfluence > 0.05 ? pulseMult : 1.0);
  bloomMat.opacity = bloomPulse;
  bloomMat.color.setRGB(
    S.emR * 1.15,
    S.emG * 0.60,
    S.emB * 0.35
  );

  /* ─ Particles ─────────────────────────────────────────────── */
  particleMat.opacity = S.particleOp;
  particles.rotation.y -= S.rotSpeed * 0.18; // slow counter-orbit

  /* ─ Group rotation ────────────────────────────────────────── */
  group.rotation.y += S.rotSpeed;

  /* ─ Mouse influence: tilt + dynamic lighting ──────────────── */
  if (S.mouseInfluence > 0.01) {
    const mi = S.mouseInfluence;

    // Tilt group on X axis following cursor Y
    const targetRX = mouseNY * 0.42 * mi;
    group.rotation.x += (targetRX - group.rotation.x) * 0.045;

    // Point lights orbit with cursor for dramatic highlights
    keyLight.position.x  = 2.5 + mouseNX * 2.4 * mi;
    keyLight.position.y  = 2.0 + mouseNY * 2.4 * mi;
    fillLight.position.x = -2.5 + mouseNX * 1.6 * mi;
    fillLight.position.y = -1.5 + mouseNY * 1.6 * mi;

    // Cursor ring: bigger, warm-tinted during interactive section
    cursorRingEl.style.width       = '54px';
    cursorRingEl.style.height      = '54px';
    cursorRingEl.style.borderColor = `rgba(255, 110, 40, ${0.4 + S.mouseInfluence * 0.35})`;
  } else {
    // Slowly return object to neutral tilt
    group.rotation.x += (0 - group.rotation.x) * 0.028;

    // Lights return to default positions
    keyLight.position.x  += (2.5  - keyLight.position.x)  * 0.06;
    keyLight.position.y  += (2.0  - keyLight.position.y)  * 0.06;
    fillLight.position.x += (-2.5 - fillLight.position.x) * 0.06;
    fillLight.position.y += (-1.5 - fillLight.position.y) * 0.06;

    // Cursor ring: default size
    cursorRingEl.style.width       = '32px';
    cursorRingEl.style.height      = '32px';
    cursorRingEl.style.borderColor = 'rgba(236, 231, 225, 0.38)';
  }

  /* ─ Group scale ───────────────────────────────────────────── */
  group.scale.setScalar(S.scale);

  /* ─ Camera lerp ───────────────────────────────────────────── */
  camera.position.z += (S.camZ - camera.position.z) * 0.042;
  camera.position.y += (S.camY - camera.position.y) * 0.042;
  camera.lookAt(0, 0, 0);

  /* ─ Lighting ──────────────────────────────────────────────── */
  keyLight.color.setRGB(S.kR, S.kG, S.kB);
  keyLight.intensity = S.kI;
  fillLight.color.setRGB(S.fR, S.fG, S.fB);
  fillLight.intensity = S.fI;
  ambientLight.intensity = S.aI;

  /* ─ Background ────────────────────────────────────────────── */
  bgColor.setRGB(S.bgR, S.bgG, S.bgB);

  renderer.render(scene, camera);
}

tick();

/* ─────────────────────────────────────────────────────────────────
   13. RESIZE
───────────────────────────────────────────────────────────────── */
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
});
