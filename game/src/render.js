// render.js — the view out of the windscreen: a software-projected 3D scene on a 2D canvas.
// Chase camera behind the courier plane, painter-sorted terrain mesh, sky with sun and
// clouds, the home strip, glowing rings, and the aircraft itself drawn as built polygons.
// One job: turn (flight, world) into pixels. It never changes game state.

import { WORLD, RUNWAY, PALETTE } from './config.js';
import { terrainHeightAt } from './terrain.js';

// Camera: behind and above the plane, looking along its heading with a touch of its pitch.
export function makeCamera(flight) {
  const back = 26;
  const up = 8.5;
  const fx = Math.sin(flight.heading);
  const fz = -Math.cos(flight.heading);
  return {
    x: flight.x - fx * back,
    y: flight.y + up - Math.sin(flight.pitch) * back * 0.55,
    z: flight.z - fz * back,
    heading: flight.heading,
    pitch: flight.pitch * 0.72 - 0.06,
    roll: flight.roll * 0.55,
  };
}

// Project a world point to screen space. Returns null when behind the camera.
export function project(camera, view, px, py, pz) {
  let dx = px - camera.x;
  let dy = py - camera.y;
  let dz = pz - camera.z;
  // Yaw: rotate so camera forward is -z.
  const cy = Math.cos(-camera.heading);
  const sy = Math.sin(-camera.heading);
  let rx = dx * cy - dz * sy;
  let rz = dx * sy + dz * cy;
  let ry = dy;
  // Pitch: rotate around the x axis.
  const cp = Math.cos(-camera.pitch);
  const sp = Math.sin(-camera.pitch);
  const ry2 = ry * cp - rz * sp;
  const rz2 = ry * sp + rz * cp;
  ry = ry2; rz = rz2;
  // Roll: rotate around the view axis.
  const cr = Math.cos(-camera.roll);
  const sr = Math.sin(-camera.roll);
  const rx2 = rx * cr - ry * sr;
  const ry3 = rx * sr + ry * cr;
  rx = rx2; ry = ry3;
  if (rz > -1.2) return null;
  const scale = view.focal / -rz;
  return { x: view.cx + rx * scale, y: view.cy - ry * scale, depth: -rz, scale };
}

export function drawScene(ctx, view, flight, world, scenery, timeSec, opts = {}) {
  const camera = makeCamera(flight);
  drawSky(ctx, view, camera, timeSec);
  drawTerrain(ctx, view, camera, flight.seed);
  drawRunway(ctx, view, camera);
  drawTrees(ctx, view, camera, scenery.trees);
  drawRings(ctx, view, camera, world, timeSec);
  drawDropZone(ctx, view, camera, world, timeSec);
  drawClouds(ctx, view, camera, scenery.clouds, timeSec);
  // In cockpit view the pilot sits inside the plane, so no chase model is drawn.
  if (!opts.hideAircraft) {
    drawAircraft(ctx, view, flight, timeSec);
    if (flight.smoke > 0.25) drawSmoke(ctx, view, flight, timeSec);
  }
}

function drawSky(ctx, view, camera, timeSec) {
  const grad = ctx.createLinearGradient(0, 0, 0, view.height);
  grad.addColorStop(0, PALETTE.skyTop);
  grad.addColorStop(0.52, PALETTE.skyMid);
  grad.addColorStop(0.78, PALETTE.skyHorizon);
  grad.addColorStop(1, '#e8a56b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, view.width, view.height);

  // Sun: fixed toward the north-west, golden hour.
  const sunDir = { x: -0.55, y: 0.34, z: -0.76 };
  const sunPoint = {
    x: camera.x + sunDir.x * 4000,
    y: camera.y + sunDir.y * 4000,
    z: camera.z + sunDir.z * 4000,
  };
  const s = project(camera, view, sunPoint.x, sunPoint.y, sunPoint.z);
  if (s) {
    const glow = ctx.createRadialGradient(s.x, s.y, 4, s.x, s.y, 190);
    glow.addColorStop(0, PALETTE.sunCore);
    glow.addColorStop(0.25, PALETTE.sunGlow);
    glow.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(s.x - 190, s.y - 190, 380, 380);
    ctx.fillStyle = PALETTE.sunCore;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 26, 0, Math.PI * 2);
    ctx.fill();
  }
  void timeSec;
}

function terrainColour(height, slope) {
  if (height < WORLD.waterLevel) return PALETTE.sea;
  if (height < WORLD.waterLevel + 4) return PALETTE.seaShallow;
  if (height < 10) return PALETTE.sand;
  if (height < 55) return slope > 0.55 ? PALETTE.rock : PALETTE.grassLow;
  if (height < 120) return slope > 0.45 ? PALETTE.rock : PALETTE.grassHigh;
  if (height < 185) return PALETTE.rock;
  return PALETTE.snow;
}

function drawTerrain(ctx, view, camera, seed) {
  const step = WORLD.gridStep;
  const range = WORLD.viewDistance;
  const cells = Math.floor(range / step);
  const camGx = Math.floor(camera.x / step);
  const camGz = Math.floor(camera.z / step);
  const quads = [];

  for (let i = -cells; i < cells; i++) {
    for (let j = -cells; j < cells; j++) {
      const gx = camGx + i;
      const gz = camGz + j;
      const x0 = gx * step;
      const z0 = gz * step;
      const cx = x0 + step / 2;
      const cz = z0 + step / 2;
      const distX = cx - camera.x;
      const distZ = cz - camera.z;
      const dist = Math.sqrt(distX * distX + distZ * distZ);
      if (dist > range) continue;
      // Skip cells clearly behind the camera.
      const fwdX = Math.sin(camera.heading);
      const fwdZ = -Math.cos(camera.heading);
      if (distX * fwdX + distZ * fwdZ < -step * 2 && dist > step * 3) continue;

      const h00 = terrainHeightAt(x0, z0, seed);
      const h10 = terrainHeightAt(x0 + step, z0, seed);
      const h01 = terrainHeightAt(x0, z0 + step, seed);
      const h11 = terrainHeightAt(x0 + step, z0 + step, seed);
      const avg = (h00 + h10 + h01 + h11) / 4;
      const slope = Math.max(Math.abs(h10 - h00), Math.abs(h01 - h00)) / step;
      quads.push({ x0, z0, h00, h10, h01, h11, avg, slope, dist });
    }
  }
  quads.sort((a, b) => b.dist - a.dist);

  for (const q of quads) {
    const p00 = project(camera, view, q.x0, Math.max(q.h00, WORLD.waterLevel - 1), q.z0);
    const p10 = project(camera, view, q.x0 + step, Math.max(q.h10, WORLD.waterLevel - 1), q.z0);
    const p11 = project(camera, view, q.x0 + step, Math.max(q.h11, WORLD.waterLevel - 1), q.z0 + step);
    const p01 = project(camera, view, q.x0, Math.max(q.h01, WORLD.waterLevel - 1), q.z0 + step);
    if (!p00 || !p10 || !p11 || !p01) continue;
    // Distance haze toward the horizon colour.
    const haze = Math.min(1, q.dist / range) * 0.55;
    ctx.fillStyle = mixColour(terrainColour(q.avg, q.slope), PALETTE.skyHorizon, haze);
    ctx.beginPath();
    ctx.moveTo(p00.x, p00.y);
    ctx.lineTo(p10.x, p10.y);
    ctx.lineTo(p11.x, p11.y);
    ctx.lineTo(p01.x, p01.y);
    ctx.closePath();
    ctx.fill();
  }
}

function drawRunway(ctx, view, camera) {
  const halfL = RUNWAY.length / 2;
  const halfW = RUNWAY.width / 2;
  const y = RUNWAY.elevation + 0.4;
  const corners = [
    [RUNWAY.x - halfW, RUNWAY.z - halfL],
    [RUNWAY.x + halfW, RUNWAY.z - halfL],
    [RUNWAY.x + halfW, RUNWAY.z + halfL],
    [RUNWAY.x - halfW, RUNWAY.z + halfL],
  ].map(([x, z]) => project(camera, view, x, y, z));
  if (corners.some((p) => !p)) return;
  ctx.fillStyle = PALETTE.runway;
  poly(ctx, corners);
  // Centreline dashes and threshold bars.
  ctx.strokeStyle = PALETTE.runwayLine;
  ctx.lineWidth = 2;
  for (let d = -halfL + 18; d < halfL - 18; d += 34) {
    const a = project(camera, view, RUNWAY.x, y + 0.2, RUNWAY.z + d);
    const b = project(camera, view, RUNWAY.x, y + 0.2, RUNWAY.z + d + 16);
    if (a && b) {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
  for (const end of [-1, 1]) {
    for (let s = -2; s <= 2; s++) {
      const a = project(camera, view, RUNWAY.x + s * 5, y + 0.2, RUNWAY.z + end * (halfL - 12));
      const b = project(camera, view, RUNWAY.x + s * 5, y + 0.2, RUNWAY.z + end * (halfL - 30));
      if (a && b) {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
  }
  // Edge lights: two rows of amber dots so the strip reads from a long way out.
  ctx.fillStyle = '#ffb84d';
  for (let d = -halfL; d <= halfL; d += 42) {
    for (const side of [-1, 1]) {
      const p = project(camera, view, RUNWAY.x + side * (halfW + 3), y + 0.6, RUNWAY.z + d);
      if (p) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1.4, p.scale * 1.1), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawTrees(ctx, view, camera, trees) {
  ctx.fillStyle = '#2c5c2e';
  for (const tree of trees) {
    const dx = tree.x - camera.x;
    const dz = tree.z - camera.z;
    if (dx * dx + dz * dz > 900 * 900) continue;
    const base = project(camera, view, tree.x, tree.y, tree.z);
    const top = project(camera, view, tree.x, tree.y + tree.size, tree.z);
    if (!base || !top) continue;
    const w = Math.max(1.5, tree.size * 0.32 * base.scale);
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(base.x - w, base.y);
    ctx.lineTo(base.x + w, base.y);
    ctx.closePath();
    ctx.fill();
  }
}

function drawRings(ctx, view, camera, world, timeSec) {
  world.rings.forEach((ring, index) => {
    const isNext = index === world.nextRing && !ring.done;
    const colour = ring.done ? PALETTE.ringDone : isNext ? PALETTE.ringNext : PALETTE.ringLater;
    const pulse = isNext ? 1 + Math.sin(timeSec * 4) * 0.06 : 1;
    const segments = 28;
    ctx.strokeStyle = colour;
    ctx.lineWidth = isNext ? 5 : 3;
    ctx.shadowColor = colour;
    ctx.shadowBlur = isNext ? 16 : 6;
    ctx.beginPath();
    let started = false;
    for (let s = 0; s <= segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      // Ring plane faces its course heading: build points in ring-local axes.
      const localX = Math.cos(a) * ring.radius * pulse;
      const localY = Math.sin(a) * ring.radius * pulse;
      const rightX = Math.cos(ring.heading);
      const rightZ = Math.sin(ring.heading);
      const wx = ring.x + rightX * localX;
      const wz = ring.z + rightZ * localX;
      const wy = ring.y + localY;
      const p = project(camera, view, wx, wy, wz);
      if (!p) { started = false; continue; }
      if (!started) { ctx.moveTo(p.x, p.y); started = true; }
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
    // Centre beacon dot for the next ring.
    if (isNext) {
      const c = project(camera, view, ring.x, ring.y, ring.z);
      if (c) {
        ctx.fillStyle = PALETTE.ringNext;
        ctx.beginPath();
        ctx.arc(c.x, c.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

function drawDropZone(ctx, view, camera, world, timeSec) {
  if (!world.dropZone || world.cargoDropped) return;
  const dz = world.dropZone;
  const pulse = 1 + Math.sin(timeSec * 3) * 0.08;
  ctx.strokeStyle = PALETTE.ringNext;
  ctx.lineWidth = 4;
  ctx.shadowColor = PALETTE.ringNext;
  ctx.shadowBlur = 12;
  ctx.beginPath();
  let started = false;
  for (let s = 0; s <= 32; s++) {
    const a = (s / 32) * Math.PI * 2;
    const p = project(camera, view, dz.x + Math.cos(a) * dz.radius * pulse, dz.y + 1, dz.z + Math.sin(a) * dz.radius * pulse);
    if (!p) { started = false; continue; }
    if (!started) { ctx.moveTo(p.x, p.y); started = true; }
    else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
  ctx.shadowBlur = 0;
  // Beacon column so the zone reads from far away.
  const base = project(camera, view, dz.x, dz.y, dz.z);
  const top = project(camera, view, dz.x, dz.y + 260, dz.z);
  if (base && top) {
    ctx.strokeStyle = 'rgba(255,210,62,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(top.x, top.y);
    ctx.stroke();
  }
}

function drawClouds(ctx, view, camera, clouds, timeSec) {
  for (const cloud of clouds) {
    const driftX = Math.sin(timeSec * 0.02 + cloud.drift) * 60;
    const centre = project(camera, view, cloud.x + driftX, cloud.y, cloud.z);
    if (!centre) continue;
    const r = cloud.scale * centre.scale;
    if (r < 2) continue;
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    for (let i = 0; i < cloud.puffs; i++) {
      const off = (i - (cloud.puffs - 1) / 2) * r * 0.55;
      ctx.beginPath();
      ctx.ellipse(centre.x + off, centre.y + Math.sin(i * 2.1) * r * 0.12, r * 0.62, r * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// The courier plane in chase view: built from flat-shaded polygons, banked with the roll.
export function drawAircraft(ctx, view, flight, timeSec) {
  const cx = view.cx;
  const cy = view.cy + view.height * 0.13 + Math.sin(flight.pitch) * -30;
  const size = Math.min(view.width, view.height) * 0.16;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-flight.roll * 0.9);

  // Wings (behind fuselage)
  ctx.fillStyle = PALETTE.planeWing;
  polyRaw(ctx, [[-size * 1.9, size * 0.08], [-size * 0.25, -size * 0.12], [size * 0.25, -size * 0.12], [size * 1.9, size * 0.08], [size * 1.75, size * 0.3], [-size * 1.75, size * 0.3]]);
  // Tailplane
  ctx.fillStyle = PALETTE.planeTrim;
  polyRaw(ctx, [[-size * 0.85, size * 0.95], [size * 0.85, size * 0.95], [size * 0.7, size * 1.15], [-size * 0.7, size * 1.15]]);
  // Fuselage
  ctx.fillStyle = PALETTE.planeBody;
  polyRaw(ctx, [[-size * 0.22, -size * 1.05], [size * 0.22, -size * 1.05], [size * 0.3, size * 0.6], [size * 0.16, size * 1.25], [-size * 0.16, size * 1.25], [-size * 0.3, size * 0.6]]);
  // Canopy
  ctx.fillStyle = '#bfe6ff';
  ctx.beginPath();
  ctx.ellipse(0, -size * 0.55, size * 0.16, size * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  // Tail fin
  ctx.fillStyle = PALETTE.planeTrim;
  polyRaw(ctx, [[-size * 0.07, size * 0.75], [size * 0.07, size * 0.75], [size * 0.05, size * 1.3], [-size * 0.05, size * 1.3]]);
  // Wing stripes
  ctx.fillStyle = PALETTE.planeBody;
  ctx.fillRect(-size * 1.55, size * 0.1, size * 0.22, size * 0.16);
  ctx.fillRect(size * 1.33, size * 0.1, size * 0.22, size * 0.16);
  // Propeller disc, spinning with throttle
  if (flight.throttle > 0.02 && !flight.crashed) {
    const spin = timeSec * (6 + flight.throttle * 30);
    ctx.strokeStyle = 'rgba(240,240,240,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(Math.cos(spin) * size * 0.85, -size * 1.08 + Math.sin(spin) * size * 0.1);
    ctx.lineTo(-Math.cos(spin) * size * 0.85, -size * 1.08 - Math.sin(spin) * size * 0.1);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSmoke(ctx, view, flight, timeSec) {
  const cx = view.cx;
  const cy = view.cy + view.height * 0.13;
  ctx.fillStyle = 'rgba(40,40,40,0.35)';
  for (let i = 0; i < 5; i++) {
    const t = (timeSec * 1.4 + i * 0.22) % 1;
    ctx.beginPath();
    ctx.arc(cx + Math.sin(i * 3.7) * 8, cy + 40 + t * 90, 6 + t * 22 * flight.smoke, 0, Math.PI * 2);
    ctx.fill();
  }
}

function poly(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  ctx.fill();
}

function polyRaw(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
  ctx.fill();
}

// Blend two #rrggbb colours; t=0 keeps a, t=1 gives b.
function mixColour(a, b, t) {
  const pa = parseHex(a);
  const pb = parseHex(b);
  if (!pa || !pb) return a;
  const r = Math.round(pa[0] + (pb[0] - pa[0]) * t);
  const g = Math.round(pa[1] + (pb[1] - pa[1]) * t);
  const bl = Math.round(pa[2] + (pb[2] - pa[2]) * t);
  return 'rgb(' + r + ',' + g + ',' + bl + ')';
}

function parseHex(hex) {
  if (typeof hex !== 'string' || hex[0] !== '#') return null;
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
