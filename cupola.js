
// ─── ISS Cupola 3D Room ─────────────────────────────────────────────────────
// Three.js r128 — no build step needed, open index.html directly
// ─────────────────────────────────────────────────────────────────────────────

const THREE = window.THREE;

// ── Scene / Renderer ──────────────────────────────────────────────────────────
const scene = new THREE.Scene();
const cupolaGroup = new THREE.Group();
cupolaGroup.rotation.x = -Math.PI / 2;
scene.add(cupolaGroup);

let W = window.innerWidth, H = window.innerHeight;
const camera = new THREE.PerspectiveCamera(115, W / H, 0.01, 50000); // Widened FOV to zoom out
camera.position.set(0, 0.1, 0.15); // Lowered so side windows are visible
camera.lookAt(0, 0, -1);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setClearColor(0x000000, 0); // fully transparent — overlay on any background
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(W, H);
renderer.setScissorTest(true);
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
const container = document.getElementById('cupola3DContainer');
if (container) container.appendChild(renderer.domElement);

// ── Lighting ──────────────────────────────────────────────────────────────────
// Point lights inside the cupola to generate realistic metallic specular reflections
const sun = new THREE.DirectionalLight(0xfff5e0, 2.0);
sun.position.set(5000, 2000, -3000);
scene.add(sun);

const ambientLight = new THREE.AmbientLight(0xffffff, 1.0);
scene.add(ambientLight);

// Add a point light perfectly in the center to highlight the metal frames
const centerLight = new THREE.PointLight(0xccddff, 0.8, 10);
centerLight.position.set(0, 0.1, 0);
scene.add(centerLight);

// Soft fill light from below (simulates Earth albedo without the Earth mesh)
const earthGlow = new THREE.PointLight(0x2266ff, 0.8, 20);
earthGlow.position.set(0, 0, -3);
scene.add(earthGlow);

// ── Stars ─────────────────────────────────────────────────────────────────────
function buildStarField() {
  const geo = new THREE.BufferGeometry();
  const N = 6000;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi   = Math.acos(2 * Math.random() - 1);
    const r     = 8000 + Math.random() * 2000;
    pos[i*3]   = r * Math.sin(phi) * Math.cos(theta);
    pos[i*3+1] = r * Math.sin(phi) * Math.sin(theta);
    pos[i*3+2] = r * Math.cos(phi);
    const t = Math.random();
    col[i*3]   = 0.8 + t * 0.2;
    col[i*3+1] = 0.8 + t * 0.1;
    col[i*3+2] = 0.9 + t * 0.1;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color',    new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({ size: 1.5, vertexColors: true, sizeAttenuation: false });
  scene.add(new THREE.Points(geo, mat));
}
// buildStarField(); // Removed to prevent white dots overlapping Cesium's stars

// ── Earth removed — background is transparent black space ──────────────────
// Use window.CupolaScene.renderer with alpha:true and set clearColor for compositing
// function buildEarth() {
/*
  const earthGeo  = new THREE.SphereGeometry(6371, 64, 64);
  const canvas    = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Ocean base
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, 512);
  oceanGrad.addColorStop(0, '#0a2a6e');
  oceanGrad.addColorStop(0.3, '#1455a8');
  oceanGrad.addColorStop(0.5, '#1a6fc4');
  oceanGrad.addColorStop(0.7, '#1455a8');
  oceanGrad.addColorStop(1, '#0a2a6e');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, 1024, 512);

  // Land masses (simplified procedural)
  ctx.fillStyle = '#2d6a2d';
  const rng = (seed) => { let x = Math.sin(seed) * 10000; return x - Math.floor(x); };
  for (let i = 0; i < 120; i++) {
    const lx = rng(i * 7.3) * 1024;
    const ly = rng(i * 3.7) * 512;
    const lw = 20 + rng(i * 1.9) * 120;
    const lh = 15 + rng(i * 5.1) * 80;
    ctx.beginPath();
    ctx.ellipse(lx, ly, lw, lh, rng(i) * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  // Polar ice
  ctx.fillStyle = '#ddeeff';
  ctx.fillRect(0, 0, 1024, 30);
  ctx.fillRect(0, 480, 1024, 32);

  // Clouds layer
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 200; i++) {
    const cx2 = rng(i * 11.1) * 1024;
    const cy2 = rng(i * 4.4) * 512;
    const cr  = 10 + rng(i * 2.2) * 80;
    ctx.beginPath();
    ctx.ellipse(cx2, cy2, cr, cr * 0.4, rng(i) * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1.0;

  const tex = new THREE.CanvasTexture(canvas);
  const earthMat = new THREE.MeshPhongMaterial({
    map: tex,
    specular: new THREE.Color(0x226699),
    shininess: 25,
    emissive: new THREE.Color(0x051020),
    emissiveIntensity: 0.08
  });
  const earth = new THREE.Mesh(earthGeo, earthMat);
  earth.position.set(0, 6779, 0); // ISS orbits ~408 km above surface
  earth.rotation.z = THREE.MathUtils.degToRad(23.5);
  scene.add(earth);

  // Atmosphere halo
  const atmoGeo = new THREE.SphereGeometry(6471, 32, 32);
  const atmoMat = new THREE.MeshPhongMaterial({
    color: 0x4488ff,
    transparent: true,
    opacity: 0.12,
    side: THREE.FrontSide,
    depthWrite: false
  });
  const atmo = new THREE.Mesh(atmoGeo, atmoMat);
  atmo.position.copy(earth.position);
  scene.add(atmo);

  return earth;
}*/
// const earth = buildEarth(); // Earth removed

// ── Materials ─────────────────────────────────────────────────────────────────
const frameMat = new THREE.MeshStandardMaterial({
  color: 0x16181a, // Dark charcoal grey exactly like the photo
  roughness: 0.7,
  metalness: 0.6,
});
const innerFrameMat = new THREE.MeshStandardMaterial({
  color: 0x0a0a0c,
  roughness: 0.8,
  metalness: 0.8,
});
const redSealMat = new THREE.MeshStandardMaterial({
  color: 0x8a2a22, // Faded reddish-brown
  roughness: 0.9,
  metalness: 0.1,
});
const glassMat = new THREE.MeshPhysicalMaterial({
  color: 0xccddff,
  transparent: true,
  opacity: 0.1,
  roughness: 0.0,
  metalness: 0.1,
  transmission: 0.95, // Glass-like
  ior: 1.45,
  reflectivity: 0.9,
  side: THREE.DoubleSide,
  depthWrite: false,
});
const boltMat = new THREE.MeshStandardMaterial({ color: 0xaaaaaa, roughness: 0.4, metalness: 1.0 });
const cableMat = new THREE.MeshStandardMaterial({ color: 0x0055aa, roughness: 0.4, metalness: 0.2 }); // Blue handrails
const whiteBoxMat = new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.9, metalness: 0.1 });
const labelMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
const interiorMat = new THREE.MeshStandardMaterial({
  color: 0x0d0d0d,
  roughness: 0.9,
  metalness: 0.4,
  side: THREE.BackSide,
});

// ── Helper: Rounded Box ───────────────────────────────────────────────────────
function box(w, h, d, mat) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
}
function cyl(rT, rB, h, seg, mat) {
  return new THREE.Mesh(new THREE.CylinderGeometry(rT, rB, h, seg), mat);
}
function tor(r, tube, seg, mat) {
  return new THREE.Mesh(new THREE.TorusGeometry(r, tube, 12, seg), mat);
}

// ── Interior Dome Shell & Window Frames ───────────────────────────────────────
// Proportions meticulously tuned to match the reference photo exactly.
const RBase = 1.55;
const RTop = 0.85;   // Huge central window
const YBase = -0.2;
const YTop = 0.7;    // Made the cupola taller to push the central window further up
const dY = YTop - YBase;
const dR = RBase - RTop;
const slantAngle = Math.atan2(dR, dY);
const wHeight = Math.sqrt(dR * dR + dY * dY);

const wBottom = RBase; 
const wTop = RTop;

function buildSideWindow(angle) {
  const grp = new THREE.Group();
  
  // Custom Shape for the trapezoidal window frame
  const shape = new THREE.Shape();
  shape.moveTo(-wBottom/2, 0);
  shape.lineTo(wBottom/2, 0);
  shape.lineTo(wTop/2, wHeight);
  shape.lineTo(-wTop/2, wHeight);
  shape.lineTo(-wBottom/2, 0);
  
  // Hole for the glass with perfectly rounded corners (to match photo exactly)
  const hole = new THREE.Path();
  const fT = 0.07; // frame thickness
  const r = 0.08;  // corner rounding radius
  
  const inB = wBottom/2 - fT - 0.03;
  const inT = wTop/2 - fT;
  const inH = wHeight - fT;
  const inY = fT + 0.02;
  
  hole.moveTo(-inB + r, inY);
  hole.lineTo(inB - r, inY);
  hole.quadraticCurveTo(inB, inY, inB - r*0.3, inY + r);
  hole.lineTo(inT + r*0.3, inH - r);
  hole.quadraticCurveTo(inT, inH, inT - r, inH);
  hole.lineTo(-inT + r, inH);
  hole.quadraticCurveTo(-inT, inH, -inT - r*0.3, inH - r);
  hole.lineTo(-inB + r*0.3, inY + r);
  hole.quadraticCurveTo(-inB, inY, -inB + r, inY);
  
  shape.holes.push(hole);
  
  const extSettings = { depth: 0.06, bevelEnabled: true, bevelSegments: 3, steps: 1, bevelSize: 0.015, bevelThickness: 0.015 };
  const frameGeo = new THREE.ExtrudeGeometry(shape, extSettings);
  const frame = new THREE.Mesh(frameGeo, frameMat);
  frame.position.z = -0.03; // center depth
  grp.add(frame);
  
  // Glass pane
  const glassGeo = new THREE.BufferGeometry();
  const verts = new Float32Array([
    -wBottom/2+fT, fT, 0,
     wBottom/2-fT, fT, 0,
    -wTop/2+fT, wHeight-fT, 0,
    
     wBottom/2-fT, fT, 0,
     wTop/2-fT, wHeight-fT, 0,
    -wTop/2+fT, wHeight-fT, 0
  ]);
  glassGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  glassGeo.computeVertexNormals();
  const glass = new THREE.Mesh(glassGeo, glassMat);
  grp.add(glass);

  // Position and rotate the trapezoid
  // Tilt it inward so the top hits RTop
  grp.rotation.x = -slantAngle;
  grp.position.set(0, YBase, RBase);
  
  // Add a structural rib (seam cover) along the right edge
  const edgeLen = Math.sqrt(Math.pow(wTop/2 - wBottom/2, 2) + Math.pow(wHeight, 2));
  const ribAngle = Math.atan2(wHeight, wTop/2 - wBottom/2);
  const rib = box(edgeLen, 0.06, 0.1, innerFrameMat); // Made slightly thinner and darker to match the photo ribs
  const cx = (wBottom/2 + wTop/2) / 2;
  const cy = wHeight / 2;
  rib.position.set(cx, cy, 0.03);
  rib.rotation.z = ribAngle;
  grp.add(rib);

  // Add the distinctive white labels/stickers on the ribs from the photo
  const label = box(0.04, 0.02, 0.105, labelMat);
  label.position.set(cx + 0.1, cy + 0.1, 0.03);
  label.rotation.z = ribAngle;
  grp.add(label);

  // Blue handrail crossing the ribs horizontally (as seen in photo)
  if (Math.abs(angle - Math.PI/2) < 0.1 || Math.abs(angle - 3*Math.PI/2) < 0.1) {
    const handrailGeo = new THREE.CylinderGeometry(0.015, 0.015, wBottom * 0.7, 8);
    const handrail = new THREE.Mesh(handrailGeo, cableMat);
    handrail.position.set(0, wHeight * 0.4, 0.15);
    handrail.rotation.z = Math.PI / 2;
    grp.add(handrail);
    
    // Handrail mounts
    const mountGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.15, 6);
    const mount1 = new THREE.Mesh(mountGeo, boltMat);
    mount1.position.set(-wBottom*0.3, wHeight*0.4, 0.07);
    mount1.rotation.x = Math.PI/2;
    grp.add(mount1);
    const mount2 = mount1.clone();
    mount2.position.set(wBottom*0.3, wHeight*0.4, 0.07);
    grp.add(mount2);
  }

  // Pivot group to place it in the hexagon
  const pivot = new THREE.Group();
  pivot.add(grp);
  pivot.rotation.y = -angle;
  
  cupolaGroup.add(pivot);
}

for (let i = 0; i < 6; i++) {
  buildSideWindow((i / 6) * Math.PI * 2);
}

// ── Central Top Window (circular) ─────────────────────────────────────────────
function buildTopWindow() {
  const grp = new THREE.Group();
  const R = RTop; // 0.55

  // Outer frame ring (very thick in the photo)
  const outerRing = tor(R, 0.1, 64, frameMat);
  outerRing.rotation.x = Math.PI / 2;
  grp.add(outerRing);

  // Middle structural ring
  const midRing = tor(R * 0.86, 0.035, 48, innerFrameMat);
  midRing.rotation.x = Math.PI / 2;
  grp.add(midRing);

  // Inner black seal ring
  const innerBlackRing = tor(R * 0.98, 0.01, 48, new THREE.MeshStandardMaterial({color: 0x050505}));
  innerBlackRing.rotation.x = Math.PI / 2;
  innerBlackRing.position.y = 0.02;
  grp.add(innerBlackRing);

  // Red seal ring (thick and visible)
  const redRing = tor(R * 0.93, 0.025, 48, redSealMat);
  redRing.rotation.x = Math.PI / 2;
  grp.add(redRing);

  // Secondary red ring
  const redRing2 = tor(R * 0.75, 0.012, 48, redSealMat);
  redRing2.rotation.x = Math.PI / 2;
  grp.add(redRing2);

  // Glass disc
  const glassGeo = new THREE.CircleGeometry(R - 0.07, 64);
  const glass = new THREE.Mesh(glassGeo, glassMat);
  glass.rotation.x = -Math.PI / 2;
  grp.add(glass);

  // Bolt ring around outer frame
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const bolt = cyl(0.009, 0.009, 0.025, 6, boltMat);
    bolt.rotation.z = Math.PI / 2;
    bolt.position.set((R + 0.05) * Math.cos(ang), 0, (R + 0.05) * Math.sin(ang));
    grp.add(bolt);
  }

  grp.position.set(0, YTop, 0);
  cupolaGroup.add(grp);
}
buildTopWindow();

// ── Interior Details: White boxes, handrails, hatch ──────────────────────────
function buildInteriorDetails() {
  // The two prominent white equipment boxes at the bottom of the photo
  const boxGrp = new THREE.Group();
  const eqBox1 = box(0.35, 0.15, 0.15, whiteBoxMat);
  eqBox1.position.set(-0.2, 0, 0);
  boxGrp.add(eqBox1);
  const eqBox2 = box(0.35, 0.15, 0.15, whiteBoxMat);
  eqBox2.position.set(0.2, 0, 0);
  boxGrp.add(eqBox2);
  
  // Box labels
  const bLabel1 = box(0.08, 0.03, 0.155, labelMat);
  bLabel1.position.set(-0.2, 0, 0);
  boxGrp.add(bLabel1);
  const bLabel2 = box(0.08, 0.03, 0.155, labelMat);
  bLabel2.position.set(0.2, 0, 0);
  boxGrp.add(bLabel2);

  boxGrp.position.set(0, YTop + 0.1, RTop - 0.05); // Mounted below central window
  boxGrp.rotation.x = -0.4;
  cupolaGroup.add(boxGrp);

  // Center floor hatch ring
  const hatch = tor(0.4, 0.04, 6, frameMat);
  hatch.rotation.x = Math.PI / 2;
  hatch.rotation.z = Math.PI / 6;
  hatch.position.y = YBase - 0.05;
  cupolaGroup.add(hatch);

  const hatchPanel = new THREE.Mesh(
    new THREE.CircleGeometry(0.38, 6),
    new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.8, metalness: 0.5 })
  );
  hatchPanel.rotation.x = -Math.PI / 2;
  hatchPanel.rotation.z = Math.PI / 6;
  hatchPanel.position.y = YBase - 0.04;
  cupolaGroup.add(hatchPanel);
  
  // Solid floor to cover the bottom hole completely
  const solidFloorGeo = new THREE.CircleGeometry(RBase + 2.0, 6); // Make it very large to ensure no gaps
  const solidFloor = new THREE.Mesh(solidFloorGeo, innerFrameMat);
  solidFloor.rotation.x = -Math.PI / 2;
  solidFloor.rotation.z = Math.PI / 6;
  solidFloor.position.y = YBase - 0.06; // Placed right under the windows
  cupolaGroup.add(solidFloor);
  
  // Outer wall to block any side gaps
  const wallGeo = new THREE.CylinderGeometry(RBase + 0.1, RBase + 0.1, 1.0, 6, 1, true);
  const wall = new THREE.Mesh(wallGeo, innerFrameMat);
  wall.position.y = YBase - 0.5;
  cupolaGroup.add(wall);
}
buildInteriorDetails();

// ── Camera Control (mouse drag + touch) ──────────────────────────────────────
let isDragging = false;
let prevMouse = { x: 0, y: 0 };
let yaw = 0, pitch = 0; // Default looking at horizon
const minPitch = -Math.PI / 2 + 0.01, maxPitch = Math.PI / 2 - 0.01;

function onMouseDown(e) { isDragging = true; prevMouse = { x: e.clientX, y: e.clientY }; }
function onMouseMove(e) {
  if (!isDragging) return;
  const dx = e.clientX - prevMouse.x;
  const dy = e.clientY - prevMouse.y;
  yaw   -= dx * 0.005;
  pitch += dy * 0.004; // Inverted so dragging UP looks DOWN (towards horizon)
  pitch  = Math.max(minPitch, Math.min(maxPitch, pitch));
  prevMouse = { x: e.clientX, y: e.clientY };
}
function onMouseUp() { isDragging = false; }

// Touch support
function onTouchStart(e) { isDragging = true; prevMouse = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }
function onTouchMove(e) {
  if (!isDragging) return;
  const dx = e.touches[0].clientX - prevMouse.x;
  const dy = e.touches[0].clientY - prevMouse.y;
  yaw   -= dx * 0.005;
  pitch += dy * 0.004; // Inverted so dragging UP looks DOWN (towards horizon)
  pitch  = Math.max(minPitch, Math.min(maxPitch, pitch));
  prevMouse = { x: e.touches[0].clientX, y: e.touches[0].clientY };
}
function onTouchEnd() { isDragging = false; }

// Scroll zoom
let fov = 115;
window.addEventListener('wheel', (e) => {
  fov += e.deltaY * 0.04;
  fov = Math.max(30, Math.min(150, fov));
  camera.fov = fov;
  camera.updateProjectionMatrix();
});

renderer.domElement.addEventListener('mousedown',  onMouseDown);
window.addEventListener('mousemove',  onMouseMove);
window.addEventListener('mouseup',    onMouseUp);
renderer.domElement.addEventListener('touchstart', onTouchStart, { passive: true });
window.addEventListener('touchmove',  onTouchMove, { passive: true });
window.addEventListener('touchend',   onTouchEnd);

// ── Resize ─────────────────────────────────────────────────────────────────────
window.addEventListener('resize', () => {
  W = window.innerWidth;
  H = window.innerHeight;
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  renderer.setSize(W, H);
});

// ── Animate ────────────────────────────────────────────────────────────────────
const origin = new THREE.Vector3(0, 0.1, 0.15); // Central viewing point

function animate() {
  requestAnimationFrame(animate);

  const t = performance.now() * 0.001;

  // Gentle fill light pulse (simulates orbital day/night cycle)
  earthGlow.intensity = 0.6 + 0.2 * Math.sin(t * 0.08);

  camera.position.copy(origin);

  if (window.CupolaScene && window.CupolaScene.quaternionOverride) {
      camera.quaternion.copy(window.CupolaScene.quaternionOverride);
  } else {
      // Mouse/touch fallback: construct quaternion from yaw/pitch
      const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      const qPitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), pitch);
      camera.quaternion.multiplyQuaternions(qYaw, qPitch);
  }

  if (window.CupolaScene && window.CupolaScene.vrActive) {
      const halfW = W / 2;
      camera.aspect = halfW / H;
      camera.updateProjectionMatrix();
      
      // Left Eye
      renderer.setViewport(0, 0, halfW, H);
      renderer.setScissor(0, 0, halfW, H);
      camera.translateX(-0.035);
      renderer.render(scene, camera);
      camera.position.copy(origin); // Reset
      
      // Right Eye
      renderer.setViewport(halfW, 0, halfW, H);
      renderer.setScissor(halfW, 0, halfW, H);
      camera.translateX(0.035);
      renderer.render(scene, camera);
  } else {
      camera.aspect = W / H;
      camera.updateProjectionMatrix();
      
      renderer.setViewport(0, 0, W, H);
      renderer.setScissor(0, 0, W, H);
      renderer.render(scene, camera);
  }
}

animate();

// ── Public API (so other apps can embed / control) ─────────────────────────────
window.CupolaScene = {
  scene,
  camera,
  renderer,
  quaternionOverride: null,
  vrActive: false,
  getYaw:   () => yaw,
  getPitch: () => pitch,
  setView:  (y, p) => { yaw = y; pitch = Math.max(minPitch, Math.min(maxPitch, p)); },
};
