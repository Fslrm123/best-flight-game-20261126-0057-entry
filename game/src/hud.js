// The heads-up display: big ALT / SPD / HDG numerals that survive being shrunk to a
// contact sheet, a compass tape, an artificial horizon, fuel/hull/throttle bars, a
// minimap with the next objective, and the mission banner. DOM + one small canvas,
// updated only when values change so a frame allocates nothing.

function el(id) {
  return document.getElementById(id);
}

export function createHud() {
  const alt = el('hud-alt');
  const spd = el('hud-spd');
  const hdg = el('hud-hdg');
  const missionLine = el('hud-mission');
  const scoreLine = el('hud-score');
  const message = el('hud-message');
  const fuelBar = el('bar-fuel');
  const hullBar = el('bar-hull');
  const thrBar = el('bar-throttle');
  const boostBar = el('bar-boost');
  const boostTop = el('bar-boost-top');
  const horizon = el('horizon').getContext('2d');
  const minimap = el('minimap').getContext('2d');
  const tape = el('hud-tape');
  const cache = { alt: -1, spd: -1, hdg: -1, score: '', mission: '', msg: '', fuel: -1, hull: -1, thr: -1, boost: -1, boosting: null, pitch: 99, roll: 99 };
  let frameCount = 0;

  function drawHorizon(pitch, roll) {
    const w = 120;
    const h = 120;
    horizon.clearRect(0, 0, w, h);
    horizon.save();
    horizon.beginPath();
    horizon.arc(60, 60, 56, 0, Math.PI * 2);
    horizon.clip();
    horizon.translate(60, 60);
    horizon.rotate(-roll);
    horizon.translate(0, pitch * 90);
    horizon.fillStyle = '#4a90c4';
    horizon.fillRect(-90, -120, 180, 120);
    horizon.fillStyle = '#7a5a34';
    horizon.fillRect(-90, 0, 180, 120);
    horizon.strokeStyle = '#ffffff';
    horizon.lineWidth = 2;
    horizon.beginPath();
    horizon.moveTo(-90, 0);
    horizon.lineTo(90, 0);
    horizon.stroke();
    horizon.restore();
    horizon.strokeStyle = '#ffd98a';
    horizon.lineWidth = 3;
    horizon.beginPath();
    horizon.moveTo(38, 60);
    horizon.lineTo(54, 60);
    horizon.lineTo(60, 66);
    horizon.lineTo(66, 60);
    horizon.lineTo(82, 60);
    horizon.stroke();
  }

  function drawMinimap(planePos, heading, target, objectives) {
    const w = 150;
    const h = 150;
    minimap.clearRect(0, 0, w, h);
    minimap.fillStyle = 'rgba(10,30,40,0.85)';
    minimap.fillRect(0, 0, w, h);
    const toMap = (x, z) => [75 + (x / 2000) * 70, 75 + (z / 2000) * 70];
    minimap.fillStyle = '#2fd6c4';
    for (const o of objectives) {
      if (o.done) continue;
      const [mx, my] = toMap(o.pos.x, o.pos.z);
      minimap.beginPath();
      minimap.arc(mx, my, 3, 0, Math.PI * 2);
      minimap.fill();
    }
    if (target) {
      const [tx, ty] = toMap(target.x, target.z);
      minimap.fillStyle = '#ffc93c';
      minimap.beginPath();
      minimap.arc(tx, ty, 5, 0, Math.PI * 2);
      minimap.fill();
    }
    const [px, py] = toMap(planePos.x, planePos.z);
    minimap.save();
    minimap.translate(px, py);
    minimap.rotate(heading);
    minimap.fillStyle = '#ffffff';
    minimap.beginPath();
    minimap.moveTo(0, -8);
    minimap.lineTo(5, 6);
    minimap.lineTo(-5, 6);
    minimap.closePath();
    minimap.fill();
    minimap.restore();
  }

  function drawTape(headingDeg) {
    const parts = [];
    for (let d = -30; d <= 30; d += 10) {
      const v = ((headingDeg + d) % 360 + 360) % 360;
      const label = v === 0 ? 'N' : String(Math.round(v / 10)).padStart(2, '0');
      parts.push(d === 0 ? '[' + label + ']' : label);
    }
    tape.textContent = parts.join('  ');
  }

  /** flight: flight state; world: world state; target: next objective Vector3 or runway. */
  function update(flight, world, target) {
    const altV = Math.round(flight.pos.y);
    const spdV = Math.round(flight.speed);
    const hdgV = Math.round(((flight.heading * 180) / Math.PI % 360 + 360) % 360);
    if (altV !== cache.alt) { cache.alt = altV; alt.textContent = altV + ' m'; }
    if (spdV !== cache.spd) { cache.spd = spdV; spd.textContent = spdV + ' km/h'; }
    if (hdgV !== cache.hdg) {
      cache.hdg = hdgV;
      hdg.textContent = String(hdgV).padStart(3, '0') + '°';
      drawTape(hdgV);
    }
    const scoreText = 'SCORE ' + world.score + '   TIME ' + Math.max(0, Math.ceil(world.timeLeft)) + 's';
    if (scoreText !== cache.score) { cache.score = scoreText; scoreLine.textContent = scoreText; }
    // Bars: touch the DOM only when the rounded value actually moves.
    const fuelV = Math.round(Math.max(0, flight.fuel));
    if (fuelV !== cache.fuel) { cache.fuel = fuelV; fuelBar.style.width = fuelV + '%'; }
    const hullV = Math.round(Math.max(0, flight.hull));
    if (hullV !== cache.hull) { cache.hull = hullV; hullBar.style.width = hullV + '%'; }
    const thrV = Math.round(flight.throttle * 100);
    if (thrV !== cache.thr) { cache.thr = thrV; thrBar.style.width = thrV + '%'; }
    const boostV = Math.round(Math.max(0, flight.boost ?? 0));
    if (boostV !== cache.boost) {
      cache.boost = boostV;
      boostBar.style.width = boostV + '%';
      boostTop.style.width = boostV + '%';
    }
    const boostingNow = Boolean(flight.boosting);
    if (boostingNow !== cache.boosting) {
      cache.boosting = boostingNow;
      boostTop.parentElement.classList.toggle('lit', boostingNow);
      boostBar.parentElement.parentElement.classList.toggle('lit', boostingNow);
    }
    // Horizon redraws only on a visible attitude change; minimap runs at 10 Hz.
    if (Math.abs(flight.pitch - cache.pitch) > 0.004 || Math.abs(flight.roll - cache.roll) > 0.004) {
      cache.pitch = flight.pitch;
      cache.roll = flight.roll;
      drawHorizon(flight.pitch, flight.roll);
    }
    frameCount += 1;
    if (frameCount % 6 === 1) drawMinimap(flight.pos, flight.heading, target, world.objectives);
    const msg = world.messageTime > 0 ? world.message : '';
    if (msg !== cache.msg) { cache.msg = msg; message.textContent = msg; }
  }

  function setMission(text) {
    if (text !== cache.mission) { cache.mission = text; missionLine.textContent = text; }
  }

  return { update, setMission };
}
