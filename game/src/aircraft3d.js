// The tactical jet, built from primitives so it reads as a twin-engine fighter:
// grey camo fuselage with a pointed nose, twin engine nacelles with glowing
// nozzles, swept delta wings, twin canted tails, a bubble canopy, retractable-
// looking gear and blinking nav lights. A smooth chase rig keeps the camera
// behind and above without fighting the pilot, and a cockpit group with a
// canvas-textured instrument panel plus a HUD glass serves the first-person view.

import * as THREE from 'three';

const CAMO = new THREE.MeshStandardMaterial({ color: 0x707a84, roughness: 0.5, metalness: 0.38 });
const CAMO_DARK = new THREE.MeshStandardMaterial({ color: 0x4b545e, roughness: 0.55, metalness: 0.35 });
const DARK = new THREE.MeshStandardMaterial({ color: 0x232830, roughness: 0.6, metalness: 0.3 });
const GLASS = new THREE.MeshStandardMaterial({ color: 0x9fd4e8, roughness: 0.08, metalness: 0.6, transparent: true, opacity: 0.75 });
const NOZZLE_GLOW = new THREE.MeshStandardMaterial({ color: 0x140a04, emissive: 0xff7a26, emissiveIntensity: 0.6, roughness: 0.8 });

function box(w, h, d, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

function makePanelTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#141a20';
  ctx.fillRect(0, 0, 1024, 320);
  ctx.fillStyle = '#1f2831';
  ctx.fillRect(0, 0, 1024, 46);
  ctx.fillStyle = '#7dffb0';
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('ARUNIKA AIR POST — TACTICAL JET', 512, 32);
  const dials = [
    ['ALTITUDE', 150], ['SPEED', 390], ['HEADING', 630], ['FUEL', 870],
  ];
  for (const [label, cx] of dials) {
    ctx.beginPath();
    ctx.arc(cx, 175, 88, 0, Math.PI * 2);
    ctx.fillStyle = '#0a0e12';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#5a6672';
    ctx.stroke();
    ctx.strokeStyle = '#9fe8c0';
    ctx.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.sin(a) * 70, 175 - Math.cos(a) * 70);
      ctx.lineTo(cx + Math.sin(a) * 80, 175 - Math.cos(a) * 80);
      ctx.stroke();
    }
    ctx.fillStyle = '#7dffb0';
    ctx.font = 'bold 20px monospace';
    ctx.fillText(label, cx, 292);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeHudGlassTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 192);
  ctx.strokeStyle = 'rgba(90,255,170,0.95)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(128, 96, 34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(128, 44); ctx.lineTo(128, 70);
  ctx.moveTo(128, 122); ctx.lineTo(128, 148);
  ctx.moveTo(76, 96); ctx.lineTo(102, 96);
  ctx.moveTo(154, 96); ctx.lineTo(180, 96);
  ctx.stroke();
  ctx.fillStyle = 'rgba(90,255,170,0.95)';
  ctx.fillRect(124, 92, 8, 8);
  ctx.font = 'bold 15px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('07', 128, 178);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildCockpit() {
  const group = new THREE.Group();
  const panel = new THREE.Mesh(
    new THREE.BoxGeometry(2.5, 0.85, 0.18),
    new THREE.MeshStandardMaterial({ map: makePanelTexture(), roughness: 0.7 }),
  );
  panel.position.set(0, 0.3, -1.95);
  panel.rotation.x = -0.3;
  group.add(panel);
  const glareshield = box(2.6, 0.1, 0.5, DARK, 0, 0.78, -1.9);
  group.add(glareshield);
  const stick = box(0.07, 0.5, 0.07, DARK, 0, -0.7, -1.3);
  stick.rotation.x = 0.25;
  group.add(stick);
  // Canopy frame: two slanted side posts and a top rail the pilot looks through.
  const frameL = box(0.08, 1.6, 0.08, DARK, -1.02, 0.42, -2.05);
  const frameR = box(0.08, 1.6, 0.08, DARK, 1.02, 0.42, -2.05);
  frameL.rotation.z = 0.16;
  frameR.rotation.z = -0.16;
  const rail = box(2.15, 0.09, 0.09, DARK, 0, 1.22, -2.05);
  group.add(frameL, frameR, rail);
  // HUD glass with a green reticle, floating ahead of the panel.
  const hudGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.1),
    new THREE.MeshBasicMaterial({ map: makeHudGlassTexture(), transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  );
  hudGlass.position.set(0, 0.95, -2.35);
  hudGlass.rotation.x = -0.12;
  group.add(hudGlass);
  group.visible = false;
  return group;
}

/** Build the jet group. setPose applies position + heading/pitch/roll; tick animates FX. */
export function buildAircraft() {
  const group = new THREE.Group();
  // Fuselage: nose (-Z is forward) to tail, grey tactical camo.
  const body = box(1.7, 1.45, 7.6, CAMO, 0, 0, 0.7);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.6, 3.0, 12), CAMO_DARK);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, -0.05, -4.55);
  nose.castShadow = true;
  const spine = box(0.85, 0.5, 4.2, CAMO_DARK, 0, 0.82, 0.9);
  group.add(body, nose, spine);
  // Twin engine nacelles with dark nozzle rings and glowing cores.
  for (const side of [-1, 1]) {
    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.5, 5.2, 12), CAMO);
    nacelle.rotation.x = Math.PI / 2;
    nacelle.position.set(side * 0.95, -0.12, 1.9);
    nacelle.castShadow = true;
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.4, 0.9, 12), DARK);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(side * 0.95, -0.12, 4.75);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(0.3, 12), NOZZLE_GLOW);
    glow.position.set(side * 0.95, -0.12, 5.18);
    group.add(nacelle, nozzle, glow);
  }
  // Swept delta wings with slight dihedral, plus stabilators at the tail.
  for (const side of [-1, 1]) {
    const wing = box(4.7, 0.16, 2.5, CAMO, side * 3.05, -0.05, 1.05);
    wing.rotation.y = side * -0.48;
    wing.rotation.z = side * 0.05;
    const stab = box(2.3, 0.13, 1.25, CAMO_DARK, side * 1.95, 0.05, 4.45);
    stab.rotation.y = side * -0.32;
    group.add(wing, stab);
    // Twin canted vertical tails.
    const fin = box(0.14, 1.95, 1.7, CAMO_DARK, side * 0.95, 1.25, 3.7);
    fin.rotation.z = side * -0.2;
    fin.rotation.y = side * -0.12;
    group.add(fin);
  }
  // Bubble canopy.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.8, 16, 10), GLASS);
  canopy.scale.set(0.78, 0.55, 1.7);
  canopy.position.set(0, 0.78, -2.1);
  group.add(canopy);
  // Landing gear: nose leg + two mains with wheel discs.
  const wheelGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.16, 10);
  const noseLeg = box(0.1, 1.0, 0.1, DARK, 0, -1.05, -3.2);
  const noseWheel = new THREE.Mesh(wheelGeo, DARK);
  noseWheel.rotation.z = Math.PI / 2;
  noseWheel.position.set(0, -1.5, -3.2);
  group.add(noseLeg, noseWheel);
  for (const side of [-1, 1]) {
    const leg = box(0.11, 1.05, 0.11, DARK, side * 1.15, -1.0, 1.4);
    const wheel = new THREE.Mesh(wheelGeo, DARK);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(side * 1.15, -1.5, 1.4);
    group.add(leg, wheel);
  }
  // Nav lights: red left, green right, white tail — blinked in tick().
  const mkLight = (color, x, y, z) => {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 8, 6),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 3 }),
    );
    m.position.set(x, y, z);
    group.add(m);
    return m;
  };
  const lightL = mkLight(0xff3b30, -5.45, 0.12, 0.55);
  const lightR = mkLight(0x2ee66b, 5.45, 0.12, 0.55);
  const lightT = mkLight(0xffffff, 0, 0.3, 5.3);
  // Exhaust shimmer: a small recycled particle pool behind the nozzles.
  const puffGeo = new THREE.BufferGeometry();
  const puffCount = 40;
  const puffPos = new Float32Array(puffCount * 3);
  puffGeo.setAttribute('position', new THREE.BufferAttribute(puffPos, 3));
  const puffs = new THREE.Points(puffGeo, new THREE.PointsMaterial({
    color: 0xcfd6dd, size: 1.6, transparent: true, opacity: 0.3, sizeAttenuation: true,
  }));
  puffs.frustumCulled = false;
  group.add(puffs);

  // Afterburner plumes: twin additive cones at the nozzles, each with a brighter
  // core cone, scaled in tick() while boosting. Cheap glow — no lights, no alloc.
  const plumeMat = new THREE.MeshBasicMaterial({
    color: 0xff8c2e, transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffe9a8, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const plumeGeo = new THREE.ConeGeometry(0.5, 4.4, 10, 1, true);
  const coreGeo = new THREE.ConeGeometry(0.26, 2.6, 8, 1, true);
  const plumes = [];
  for (const side of [-1, 1]) {
    const plume = new THREE.Mesh(plumeGeo, plumeMat);
    plume.rotation.x = -Math.PI / 2; // apex forward (-Z), wide end trailing behind
    plume.position.set(side * 0.95, -0.12, 7.1);
    plume.visible = false;
    const core = new THREE.Mesh(coreGeo, coreMat);
    core.rotation.x = -Math.PI / 2;
    core.position.set(side * 0.95, -0.12, 6.2);
    core.visible = false;
    group.add(plume, core);
    plumes.push(plume, core);
  }

  // Wingtip contrails: short recycled point trails, only fed while boosting.
  // A soft radial sprite keeps the points round instead of square.
  const spriteCanvas = document.createElement('canvas');
  spriteCanvas.width = 64;
  spriteCanvas.height = 64;
  const sctx = spriteCanvas.getContext('2d');
  const grad = sctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 64, 64);
  const spriteTex = new THREE.CanvasTexture(spriteCanvas);
  const trailCount = 36;
  const trailPos = new Float32Array(trailCount * 2 * 3);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  const trails = new THREE.Points(trailGeo, new THREE.PointsMaterial({
    color: 0xeaf6ff, size: 2.6, map: spriteTex, transparent: true, opacity: 0.6,
    depthWrite: false, sizeAttenuation: true,
  }));
  trails.frustumCulled = false;
  trails.visible = false;
  group.add(trails);
  const trailLife = new Float32Array(trailCount * 2);
  let trailCursor = 0;

  const cockpit = buildCockpit();
  group.add(cockpit);

  let blink = 0;
  const puffLife = new Float32Array(puffCount);

  function tick(dt, throttle, boosting) {
    // Nozzle cores glow harder with throttle, hottest with the burner lit.
    NOZZLE_GLOW.emissiveIntensity = 0.5 + throttle * 1.5 + (boosting ? 2.2 : 0);
    // Plume flicker: length + opacity jitter while the burner is lit.
    const flicker = 0.85 + Math.random() * 0.3;
    for (const plume of plumes) {
      plume.visible = Boolean(boosting);
      if (boosting) plume.scale.set(1, flicker, 1);
    }
    plumeMat.opacity = boosting ? 0.7 + Math.random() * 0.25 : 0;
    coreMat.opacity = boosting ? 0.85 + Math.random() * 0.15 : 0;
    // Contrails stream backward (+Z in local space) and fade by sinking out.
    trails.visible = Boolean(boosting);
    if (boosting) {
      for (const side of [-1, 1]) {
        const i = trailCursor;
        trailCursor = (trailCursor + 1) % trailCount;
        const idx = (side < 0 ? i : trailCount + i) * 3;
        trailPos[idx] = side * 5.45;
        trailPos[idx + 1] = 0.15;
        trailPos[idx + 2] = 0.7;
        trailLife[side < 0 ? i : trailCount + i] = 0.9;
      }
    }
    for (let i = 0; i < trailCount * 2; i++) {
      if (trailLife[i] <= 0) continue;
      trailLife[i] -= dt;
      trailPos[i * 3 + 2] += dt * 16;
      trailPos[i * 3 + 1] += dt * 0.8;
      if (trailLife[i] <= 0) trailPos[i * 3 + 1] = -5000;
    }
    trailGeo.attributes.position.needsUpdate = true;
    blink += dt;
    const on = (blink % 1.1) < 0.12;
    lightL.material.emissiveIntensity = on ? 4 : 0.4;
    lightR.material.emissiveIntensity = on ? 4 : 0.4;
    lightT.material.emissiveIntensity = (blink % 1.1) < 0.55 ? 3 : 0.5;
    for (let i = 0; i < puffCount; i++) {
      puffLife[i] -= dt;
      if (puffLife[i] <= 0) {
        puffLife[i] = 0.5 + Math.random() * 0.7;
        puffPos[i * 3] = (i % 2 === 0 ? -0.95 : 0.95) + (Math.random() - 0.5) * 0.3;
        puffPos[i * 3 + 1] = -0.12;
        puffPos[i * 3 + 2] = 5.3;
      } else {
        puffPos[i * 3 + 1] += dt * 1.2;
        puffPos[i * 3 + 2] += dt * (4 + throttle * 9);
      }
    }
    puffGeo.attributes.position.needsUpdate = true;
  }

  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  function setPose(pos, heading, pitch, roll) {
    group.position.copy(pos);
    euler.set(pitch, heading, roll);
    group.quaternion.setFromEuler(euler);
  }

  return { group, cockpit, tick, setPose };
}

const chasePos = new THREE.Vector3();
const chaseTarget = new THREE.Vector3();
const back = new THREE.Vector3();
const up = new THREE.Vector3();

/** Smooth chase camera: sits behind/above the jet, eased so it never fights the pilot. */
export function updateChaseCamera(camera, planePos, heading, pitch, roll, dt, snap) {
  back.set(Math.sin(heading), 0, Math.cos(heading)); // behind = +Z of heading frame
  up.set(0, 1, 0);
  chaseTarget.copy(planePos).addScaledVector(back, 17).addScaledVector(up, 5.2 - pitch * 4);
  const k = snap ? 1 : 1 - Math.exp(-dt * 3.2);
  camera.position.lerp(chaseTarget, k);
  chasePos.copy(planePos).addScaledVector(back, -26);
  chasePos.y = planePos.y + 2.2;
  camera.lookAt(chasePos);
  camera.rotateZ(roll * 0.22);
}

const eyeTmp = new THREE.Vector3();
const fwdTmp = new THREE.Vector3();
const lookTmp = new THREE.Vector3();
const quatTmp = new THREE.Quaternion();
const eulerTmp = new THREE.Euler(0, 0, 0, 'YXZ');

/** Cockpit camera: at the pilot's eyes, looking along the nose. No per-frame allocation. */
export function updateCockpitCamera(camera, planePos, heading, pitch, roll) {
  eulerTmp.set(pitch, heading, roll);
  quatTmp.setFromEuler(eulerTmp);
  eyeTmp.set(0, 1.12, -0.85).applyQuaternion(quatTmp).add(planePos);
  camera.position.copy(eyeTmp);
  fwdTmp.set(0, 0, -1).applyQuaternion(quatTmp);
  lookTmp.copy(eyeTmp).add(fwdTmp);
  camera.lookAt(lookTmp);
  camera.rotateX(-0.24);
  camera.rotateZ(roll * 0.35);
}
