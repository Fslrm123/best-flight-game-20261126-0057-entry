// hud.js — the instruments the pilot actually flies by: altitude, speed and heading in big
// numerals, a heading tape, an artificial horizon, fuel and hull gauges, a minimap with the
// objective, and the mission message line. Also draws the cockpit panel used in close view
// and every full-screen panel (title, pause, complete, over).

import { PALETTE, CONTROLS_TEXT, WORLD, RUNWAY } from './config.js';
import { altitudeAboveGround } from './flight.js';
import { currentObjective, objectiveLabel } from './world.js';

export function drawHud(ctx, view, flight, world) {
  const w = view.width;
  const h = view.height;
  const alt = Math.round(flight.y);
  const agl = Math.round(altitudeAboveGround(flight));
  const spd = Math.round(flight.speed * 3.6); // km/h for the gauge
  const hdg = Math.round(((flight.heading * 180) / Math.PI + 360) % 360);

  // Top instrument bar: ALT / SPD / HDG, big enough to read at a glance.
  ctx.fillStyle = PALETTE.hudPanel;
  roundRect(ctx, w / 2 - 310, 12, 620, 64, 10);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudAccent;
  ctx.font = 'bold 15px monospace';
  ctx.fillText('ALTITUDE', w / 2 - 205, 34);
  ctx.fillText('SPEED', w / 2, 34);
  ctx.fillText('HEADING', w / 2 + 205, 34);
  ctx.fillStyle = PALETTE.hudInk;
  ctx.font = 'bold 30px monospace';
  ctx.fillText(alt + ' m', w / 2 - 205, 66);
  ctx.fillText(spd + ' km/h', w / 2, 66);
  ctx.fillText(pad3(hdg) + '°', w / 2 + 205, 66);

  drawHeadingTape(ctx, view, hdg);
  drawHorizon(ctx, view, flight);
  drawGauges(ctx, view, flight);
  drawMinimap(ctx, view, flight, world);
  drawMissionLine(ctx, view, world, agl);

  if (flight.stalled) {
    ctx.fillStyle = PALETTE.hudWarn;
    ctx.font = 'bold 26px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('STALL — NOSE DOWN, ADD POWER', w / 2, h * 0.3);
  }
  if (flight.fuel <= 0 && flight.airborne) {
    ctx.fillStyle = PALETTE.hudWarn;
    ctx.font = 'bold 22px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('FUEL EMPTY — GLIDE TO THE STRIP', w / 2, h * 0.36);
  }
}

function drawHeadingTape(ctx, view, hdg) {
  const cx = view.width / 2;
  const y = 86;
  ctx.fillStyle = PALETTE.hudPanel;
  roundRect(ctx, cx - 180, y, 360, 26, 6);
  ctx.fill();
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'center';
  for (let d = -40; d <= 40; d += 10) {
    const deg = ((hdg + d) % 360 + 360) % 360;
    const x = cx + d * 4;
    ctx.fillStyle = d === 0 ? PALETTE.hudAccent : PALETTE.hudInk;
    ctx.fillText(deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(Math.round(deg / 10) % 36), x, y + 18);
  }
  ctx.fillStyle = PALETTE.hudAccent;
  ctx.beginPath();
  ctx.moveTo(cx - 6, y + 26);
  ctx.lineTo(cx + 6, y + 26);
  ctx.lineTo(cx, y + 33);
  ctx.closePath();
  ctx.fill();
}

function drawHorizon(ctx, view, flight) {
  const cx = 86;
  const cy = view.height - 110;
  const r = 52;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-flight.roll);
  const pitchPx = flight.pitch * 70;
  ctx.fillStyle = '#4a90d9';
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#7a5a34';
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r * 1.6, pitchPx);
  ctx.lineTo(r * 1.6, pitchPx);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = PALETTE.hudInk;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = PALETTE.hudAccent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 26, cy);
  ctx.lineTo(cx - 8, cy);
  ctx.lineTo(cx, cy + 6);
  ctx.lineTo(cx + 8, cy);
  ctx.lineTo(cx + 26, cy);
  ctx.stroke();
  ctx.fillStyle = PALETTE.hudInk;
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('HORIZON', cx, cy + r + 16);
}

function drawGauges(ctx, view, flight) {
  const x = view.width - 216;
  let y = view.height - 150;
  gauge(ctx, x, y, 190, 'FUEL', flight.fuel / 100, flight.fuel < 20 ? PALETTE.hudWarn : PALETTE.hudAccent);
  y += 34;
  gauge(ctx, x, y, 190, 'HULL', flight.hull / 100, flight.hull < 30 ? PALETTE.hudWarn : PALETTE.hudOk);
  y += 34;
  gauge(ctx, x, y, 190, 'THROTTLE', flight.throttle, PALETTE.hudInk);
}

function gauge(ctx, x, y, w, label, frac, colour) {
  ctx.fillStyle = PALETTE.hudPanel;
  roundRect(ctx, x - 8, y - 6, w + 16, 30, 6);
  ctx.fill();
  ctx.fillStyle = PALETTE.hudInk;
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y + 8);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(x + 74, y - 2, w - 74, 12);
  ctx.fillStyle = colour;
  ctx.fillRect(x + 74, y - 2, (w - 74) * Math.max(0, Math.min(1, frac)), 12);
}

function drawMinimap(ctx, view, flight, world) {
  const size = 150;
  const x = view.width - size - 16;
  const y = 96;
  ctx.fillStyle = PALETTE.hudPanel;
  roundRect(ctx, x - 6, y - 6, size + 12, size + 30, 8);
  ctx.fill();
  ctx.fillStyle = '#1d4e63';
  ctx.fillRect(x, y, size, size);
  const toMap = (wx, wz) => ({
    x: x + ((wx / WORLD.size) + 0.5) * size,
    y: y + ((wz / WORLD.size) + 0.5) * size,
  });
  // Runway
  const rp = toMap(RUNWAY.x, RUNWAY.z);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(rp.x - 2, rp.y - 7, 4, 14);
  // Rings
  world.rings.forEach((ring, i) => {
    const p = toMap(ring.x, ring.z);
    ctx.fillStyle = ring.done ? 'rgba(120,220,160,0.5)' : i === world.nextRing ? PALETTE.hudAccent : '#37e0c8';
    ctx.beginPath();
    ctx.arc(p.x, p.y, i === world.nextRing ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
  });
  if (world.dropZone && !world.cargoDropped) {
    const p = toMap(world.dropZone.x, world.dropZone.z);
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Plane arrow
  const pp = toMap(flight.x, flight.z);
  ctx.save();
  ctx.translate(pp.x, pp.y);
  ctx.rotate(flight.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(5, 6);
  ctx.lineTo(-5, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = PALETTE.hudInk;
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('MAP · ' + objectiveLabel(world), x + size / 2, y + size + 16);
}

function drawMissionLine(ctx, view, world, agl) {
  const w = view.width;
  ctx.fillStyle = PALETTE.hudPanel;
  roundRect(ctx, 14, 12, 330, 86, 10);
  ctx.fill();
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.hudAccent;
  ctx.font = 'bold 16px monospace';
  ctx.fillText(world.mission.name.toUpperCase(), 26, 36);
  ctx.fillStyle = PALETTE.hudInk;
  ctx.font = 'bold 15px monospace';
  const mins = Math.max(0, Math.floor(world.timeLeft / 60));
  const secs = Math.max(0, Math.floor(world.timeLeft % 60));
  ctx.fillText('SCORE ' + world.score + '   TIME ' + mins + ':' + String(secs).padStart(2, '0') + '   AGL ' + agl + ' m', 26, 60);
  ctx.font = '13px monospace';
  ctx.fillText(objectiveLabel(world) + ' → follow the gold marker', 26, 82);

  // Objective distance, bottom centre.
  const target = currentObjective(world);
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px monospace';
  ctx.fillStyle = PALETTE.hudAccent;
  ctx.fillText('▼ ' + objectiveLabel(world), w / 2, view.height - 18);
  void target;

  if (world.messageTimer > 0) {
    ctx.font = 'bold 17px monospace';
    ctx.fillStyle = PALETTE.hudInk;
    const tw = ctx.measureText(world.message).width;
    ctx.fillStyle = PALETTE.hudPanel;
    roundRect(ctx, w / 2 - tw / 2 - 16, view.height - 64, tw + 32, 34, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudInk;
    ctx.fillText(world.message, w / 2, view.height - 41);
  }
}

// --- Cockpit close view: glareshield, lit gauges, stick. Used by the cockpit shot. ---
export function drawCockpitPanel(ctx, view, flight) {
  const w = view.width;
  const h = view.height;
  const panelY = h * 0.66;
  // Glareshield + panel
  ctx.fillStyle = '#20262e';
  ctx.beginPath();
  ctx.moveTo(0, panelY + 30);
  ctx.quadraticCurveTo(w / 2, panelY - 46, w, panelY + 30);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2c333d';
  ctx.fillRect(0, panelY + 44, w, h - panelY);
  // Windscreen frame pillars
  ctx.fillStyle = '#20262e';
  ctx.fillRect(w * 0.06, 0, 14, panelY + 20);
  ctx.fillRect(w * 0.94 - 14, 0, 14, panelY + 20);
  ctx.fillRect(w / 2 - 5, 0, 10, panelY - 10);

  const alt = Math.round(flight.y);
  const spd = Math.round(flight.speed * 3.6);
  const hdg = Math.round(((flight.heading * 180) / Math.PI + 360) % 360);
  dial(ctx, w * 0.24, panelY + 108, 62, 'ALTITUDE', alt + ' m', (alt % 1000) / 1000);
  dial(ctx, w * 0.42, panelY + 108, 62, 'SPEED', spd + ' km/h', spd / 330);
  dial(ctx, w * 0.58, panelY + 108, 62, 'HEADING', pad3(hdg) + '°', hdg / 360);
  dial(ctx, w * 0.76, panelY + 108, 62, 'FUEL', Math.round(flight.fuel) + '%', flight.fuel / 100);

  // Warning lamps
  lamp(ctx, w * 0.33, panelY + 196, 'STALL', flight.stalled);
  lamp(ctx, w * 0.5, panelY + 196, 'LOW FUEL', flight.fuel < 20);
  lamp(ctx, w * 0.67, panelY + 196, 'HULL', flight.hull < 40);

  // Control stick
  ctx.strokeStyle = '#11151b';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.moveTo(w / 2, h);
  ctx.lineTo(w / 2 - flight.roll * 46, panelY + 170 + flight.pitch * 30);
  ctx.stroke();
  ctx.fillStyle = '#11151b';
  ctx.beginPath();
  ctx.arc(w / 2 - flight.roll * 46, panelY + 166 + flight.pitch * 30, 13, 0, Math.PI * 2);
  ctx.fill();
}

function dial(ctx, cx, cy, r, label, value, frac) {
  ctx.fillStyle = '#10141a';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#5a6572';
  ctx.lineWidth = 3;
  ctx.stroke();
  // Tick marks
  ctx.strokeStyle = '#cfe8ff';
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 8), cy + Math.sin(a) * (r - 8));
    ctx.lineTo(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3));
    ctx.stroke();
  }
  const needle = -Math.PI * 0.75 + frac * Math.PI * 1.5;
  ctx.strokeStyle = PALETTE.hudAccent;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(needle) * (r - 12), cy + Math.sin(needle) * (r - 12));
  ctx.stroke();
  ctx.fillStyle = '#cfe8ff';
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + r * 0.42);
  ctx.font = 'bold 15px monospace';
  ctx.fillText(value, cx, cy + r * 0.68);
}

function lamp(ctx, cx, cy, label, on) {
  ctx.fillStyle = on ? '#ff5a4e' : '#3a2a28';
  ctx.beginPath();
  ctx.arc(cx, cy, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#cfe8ff';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + 26);
}

// --- Full-screen panels -----------------------------------------------------
export function drawTitlePanel(ctx, view, best) {
  panelBackdrop(ctx, view);
  const w = view.width;
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudAccent;
  ctx.font = 'bold 52px monospace';
  ctx.fillText('ARUNIKA AIR POST', w / 2, view.height * 0.24);
  ctx.fillStyle = PALETTE.hudInk;
  ctx.font = '19px monospace';
  ctx.fillText('Island mail, flown by hand. Three contracts over the archipelago:', w / 2, view.height * 0.24 + 38);
  ctx.font = 'bold 18px monospace';
  ctx.fillText('1 · RING RUN   2 · CARGO DROP   3 · CANYON DASH', w / 2, view.height * 0.24 + 72);
  ctx.font = '16px monospace';
  CONTROLS_TEXT.forEach((line, i) => ctx.fillText(line, w / 2, view.height * 0.44 + i * 26));
  ctx.font = 'bold 22px monospace';
  ctx.fillStyle = PALETTE.hudAccent;
  ctx.fillText('PRESS ENTER OR CLICK TO FLY', w / 2, view.height * 0.44 + CONTROLS_TEXT.length * 26 + 36);
  if (best > 0) {
    ctx.fillStyle = PALETTE.hudInk;
    ctx.font = '16px monospace';
    ctx.fillText('Best score so far: ' + best, w / 2, view.height * 0.44 + CONTROLS_TEXT.length * 26 + 68);
  }
}

export function drawPausePanel(ctx, view) {
  panelBackdrop(ctx, view);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudInk;
  ctx.font = 'bold 40px monospace';
  ctx.fillText('PAUSED', view.width / 2, view.height * 0.42);
  ctx.font = '18px monospace';
  ctx.fillText('P to resume · Esc for title', view.width / 2, view.height * 0.42 + 40);
}

export function drawEndPanel(ctx, view, world, flight, best) {
  panelBackdrop(ctx, view);
  const w = view.width;
  const won = world.state === 'complete';
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? PALETTE.hudOk : PALETTE.hudWarn;
  ctx.font = 'bold 44px monospace';
  ctx.fillText(won ? 'MISSION COMPLETE' : 'MISSION FAILED', w / 2, view.height * 0.3);
  ctx.fillStyle = PALETTE.hudInk;
  ctx.font = '18px monospace';
  ctx.fillText(world.mission.name, w / 2, view.height * 0.3 + 40);
  ctx.fillText(world.failReason, w / 2, view.height * 0.3 + 70);
  ctx.font = 'bold 24px monospace';
  ctx.fillText('SCORE ' + world.score, w / 2, view.height * 0.3 + 116);
  ctx.font = '16px monospace';
  ctx.fillText('Fuel left ' + Math.round(flight.fuel) + '% · Hull ' + Math.round(flight.hull) + '% · Time ' + Math.round(world.elapsed) + 's', w / 2, view.height * 0.3 + 146);
  if (best > 0) ctx.fillText('Best score: ' + best, w / 2, view.height * 0.3 + 174);
  ctx.fillStyle = PALETTE.hudAccent;
  ctx.font = 'bold 20px monospace';
  ctx.fillText(won ? 'ENTER — NEXT CONTRACT' : 'ENTER — TRY AGAIN', w / 2, view.height * 0.3 + 220);
  ctx.fillStyle = PALETTE.hudInk;
  ctx.font = '15px monospace';
  ctx.fillText('Esc — back to title', w / 2, view.height * 0.3 + 248);
}

function panelBackdrop(ctx, view) {
  ctx.fillStyle = 'rgba(6,14,22,0.55)';
  ctx.fillRect(0, 0, view.width, view.height);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function pad3(n) {
  return String(n).padStart(3, '0');
}
