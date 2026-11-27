// The mail plane, built from primitives so it reads as a real little bush aircraft:
// tapered fuselage, high wing with struts, tailplane, spinning propeller with a blur
// disc, glass canopy, wheel spats and blinking nav lights. A smooth chase rig keeps
// the camera behind and above without fighting the pilot, and a cockpit group with a
// canvas-textured instrument panel serves the first-person view.

import * as THREE from 'three';

const PAINT = new THREE.MeshStandardMaterial({ color: 0xd94f30, roughness: 0.42, metalness: 0.25 });
const CREAM = new THREE.MeshStandardMaterial({ color: 0xf3ead8, roughness: 0.5, metalness: 0.15 });
const DARK = new THREE.MeshStandardMaterial({ color: 0x232830, roughness: 0.6, metalness: 0.3 });
const GLASS = new THREE.MeshStandardMaterial({ color: 0x9fd4e8, roughness: 0.08, metalness: 0.6, transparent: true, opacity: 0.75 });

function box(w, h, d, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

function buildPropeller() {
  const group = new THREE.Group();
  const bladeGeo = new THREE.BoxGeometry(0.28, 3.4, 0.08);
  const blade1 = new THREE.Mesh(bladeGeo, DARK);
  const blade2 = new THREE.Mesh(bladeGeo, DARK);
  blade2.rotation.z = Math.PI / 2;
  group.add(blade1, blade2);
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(1.75, 28),
    new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.16, side: THREE.DoubleSide }),
  );
  group.add(disc);
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.7, 12), PAINT);
  spinner.rotation.x = -Math.PI / 2;
  spinner.position.z = -0.3;
  group.add(spinner);
  return group;
}

function makePanelTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#171c22';
  ctx.fillRect(0, 0, 1024, 320);
  ctx.fillStyle = '#232b34';
  ctx.fillRect(0, 0, 1024, 46);
  ctx.fillStyle = '#ffd98a';
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('ARUNIKA AIR POST — MAIL PLANE No.7', 512, 32);
  const dials = [
    ['ALTITUDE', 150], ['SPEED', 390], ['HEADING', 630], ['FUEL', 870],
  ];
  for (const [label, cx] of dials) {
    ctx.beginPath();
    ctx.arc(cx, 175, 88, 0, Math.PI * 2);
    ctx.fillStyle = '#0c0f13';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#5a6672';
    ctx.stroke();
    ctx.strokeStyle = '#e8eef4';
    ctx.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.sin(a) * 70, 175 - Math.cos(a) * 70);
      ctx.lineTo(cx + Math.sin(a) * 80, 175 - Math.cos(a) * 80);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffd98a';
    ctx.font = 'bold 20px monospace';
    ctx.fillText(label, cx, 292);
  }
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
  const frameL = box(0.07, 1.5, 0.07, DARK, -1.05, 0.4, -2.05);
  const frameR = box(0.07, 1.5, 0.07, DARK, 1.05, 0.4, -2.05);
  frameL.rotation.z = 0.18;
  frameR.rotation.z = -0.18;
  group.add(frameL, frameR);
  group.visible = false;
  return group;
}

/** Build the aircraft group. setPose applies position + heading/pitch/roll; tick spins the prop. */
export function buildAircraft() {
  const group = new THREE.Group();
  // Fuselage: nose (-Z is forward) to tail, with a tapered tail cone.
  const body = box(1.5, 1.5, 6.4, PAINT, 0, 0, 0.4);
  const nose = box(1.3, 1.2, 1.6, CREAM, 0, -0.05, -3.4);
  const tailCone = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.72, 3.4, 10), PAINT);
  tailCone.rotation.x = Math.PI / 2;
  tailCone.position.set(0, 0.25, 4.6);
  tailCone.castShadow = true;
  group.add(body, nose, tailCone);
  // High wing + struts + cream tips.
  const wing = box(11.5, 0.22, 1.9, CREAM, 0, 1.05, -0.6);
  const tipL = box(1.1, 0.24, 1.9, PAINT, -5.4, 1.05, -0.6);
  const tipR = box(1.1, 0.24, 1.9, PAINT, 5.4, 1.05, -0.6);
  group.add(wing, tipL, tipR);
  for (const side of [-1, 1]) {
    const strut = box(0.09, 1.7, 0.09, DARK, side * 1.9, 0.25, -0.6);
    strut.rotation.z = side * 0.5;
    group.add(strut);
  }
  // Tailplane and fin.
  group.add(box(3.6, 0.16, 1.1, CREAM, 0, 0.45, 5.9));
  group.add(box(0.16, 1.5, 1.2, PAINT, 0, 1.05, 5.9));
  // Canopy glass.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 10), GLASS);
  canopy.scale.set(0.9, 0.62, 1.5);
  canopy.position.set(0, 0.85, -1.5);
  group.add(canopy);
  // Fixed gear with spats.
  for (const side of [-1, 1]) {
    const leg = box(0.12, 1.1, 0.12, DARK, side * 0.85, -1.05, -1.1);
    leg.rotation.z = side * 0.22;
    const spat = box(0.34, 0.5, 1.15, PAINT, side * 1.0, -1.55, -1.1);
    group.add(leg, spat);
  }
  group.add(box(0.2, 0.34, 0.5, DARK, 0, -0.5, 5.6));
  // Propeller at the nose.
  const prop = buildPropeller();
  prop.name = 'prop';
  prop.position.set(0, 0, -4.35);
  group.add(prop);
  // Nav lights: red left, green right, white tail — blinked in tick().
  const mkLight = (color, x, y, z) => {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 6),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 3 }),
    );
    m.position.set(x, y, z);
    group.add(m);
    return m;
  };
  const lightL = mkLight(0xff3b30, -5.95, 1.05, -0.6);
  const lightR = mkLight(0x2ee66b, 5.95, 1.05, -0.6);
  const lightT = mkLight(0xffffff, 0, 0.5, 6.45);
  // Exhaust puffs: a small recycled particle pool behind the nose.
  const puffGeo = new THREE.BufferGeometry();
  const puffCount = 40;
  const puffPos = new Float32Array(puffCount * 3);
  puffGeo.setAttribute('position', new THREE.BufferAttribute(puffPos, 3));
  const puffs = new THREE.Points(puffGeo, new THREE.PointsMaterial({
    color: 0xcfd6dd, size: 1.6, transparent: true, opacity: 0.35, sizeAttenuation: true,
  }));
  puffs.frustumCulled = false;
  group.add(puffs);

  // Afterburner plume: twin additive cones at the exhaust stacks, scaled in
  // tick() while boosting. Cheap glow — no lights, no per-frame allocation.
  const plumeMat = new THREE.MeshBasicMaterial({
    color: 0xffb347, transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const plumeGeo = new THREE.ConeGeometry(0.46, 3.4, 10, 1, true);
  const plumes = [];
  for (const side of [-1, 1]) {
    const plume = new THREE.Mesh(plumeGeo, plumeMat);
    plume.rotation.x = -Math.PI / 2; // apex forward (-Z), wide end trailing behind
    plume.position.set(side * 0.42, 0.1, 5.9);
    plume.visible = false;
    group.add(plume);
    plumes.push(plume);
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

  let propAngle = 0;
  let blink = 0;
  const puffLife = new Float32Array(puffCount);

  function tick(dt, throttle, boosting) {
    propAngle += dt * (6 + throttle * 55 + (boosting ? 30 : 0));
    prop.rotation.z = propAngle;
    // Plume flicker: length + opacity jitter while the burner is lit.
    const flicker = 0.85 + Math.random() * 0.3;
    for (const plume of plumes) {
      plume.visible = Boolean(boosting);
      if (boosting) plume.scale.set(1, flicker, 1);
    }
    plumeMat.opacity = boosting ? 0.7 + Math.random() * 0.25 : 0;
    // Contrails stream backward (+Z in local space) and fade by sinking out.
    trails.visible = Boolean(boosting);
    if (boosting) {
      for (const side of [-1, 1]) {
        const i = trailCursor;
        trailCursor = (trailCursor + 1) % trailCount;
        const idx = (side < 0 ? i : trailCount + i) * 3;
        trailPos[idx] = side * 5.6;
        trailPos[idx + 1] = 1.0;
        trailPos[idx + 2] = -0.4;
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
        puffPos[i * 3] = (Math.random() - 0.5) * 0.5;
        puffPos[i * 3 + 1] = -0.4;
        puffPos[i * 3 + 2] = -3.2;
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

/** Smooth chase camera: sits behind/above the plane, eased so it never fights the pilot. */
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
