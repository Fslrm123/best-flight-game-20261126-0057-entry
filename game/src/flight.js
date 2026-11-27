// flight.js — the aeroplane: throttle, pitch, roll, lift, stall, fuel, damage and the
// moment of truth at touchdown. createFlight makes a fresh plane on the strip; stepFlight
// advances it one fixed tick and reports events (landed, crashed, stalled) to the world.

import { PLANE, RUNWAY } from './config.js';
import { terrainHeightAt, isOnRunway } from './terrain.js';

export function createFlight(seed) {
  return {
    seed,
    x: RUNWAY.x,
    y: RUNWAY.elevation + 2,
    z: RUNWAY.z + RUNWAY.length / 2 - 40,
    heading: 0,               // 0 = north (-z), grows clockwise seen from above
    pitch: 0,
    roll: 0,
    speed: 0,
    throttle: 0,
    fuel: PLANE.fuelCapacity,
    hull: PLANE.hullMax,
    airborne: false,
    landed: false,
    crashed: false,
    stalled: false,
    vy: 0,                    // vertical speed, metres per second
    groundSpeed: 0,
    windPhase: 0,
    smoke: 0,                 // 0..1 damage smoke intensity for the renderer
  };
}

// Forward unit vector for the current heading and pitch.
export function forwardVector(flight) {
  const cp = Math.cos(flight.pitch);
  return {
    x: Math.sin(flight.heading) * cp,
    y: Math.sin(flight.pitch),
    z: -Math.cos(flight.heading) * cp,
  };
}

// Advance the plane. `input` = {pitch:-1..1, roll:-1..1, throttleDelta, drop}.
// `wind` is the mission gust strength. Returns an events object for the world layer.
export function stepFlight(flight, input, dt, wind) {
  const events = { landed: false, crashed: false, tookOff: false, bounced: false };
  if (flight.crashed) return events;

  // --- controls -------------------------------------------------------------
  flight.throttle = clamp(flight.throttle + input.throttleDelta * dt * 0.9, 0, 1);
  const targetRoll = input.roll * PLANE.maxRoll;
  flight.roll += (targetRoll - flight.roll) * Math.min(1, PLANE.rollRate * dt);
  flight.pitch = clamp(flight.pitch + input.pitch * PLANE.pitchRate * dt, -PLANE.maxPitch, PLANE.maxPitch);
  // Banking turns the nose; the turn bites harder with speed.
  const turnAuthority = clamp(flight.speed / 40, 0.25, 1.4);
  flight.heading += Math.sin(flight.roll) * PLANE.turnRate * turnAuthority * dt;
  flight.heading = wrapAngle(flight.heading);

  // --- engine, drag, gravity along the flight path --------------------------
  const thrust = flight.throttle * 26;
  const drag = 0.012 * flight.speed * flight.speed * 0.04 + 0.25;
  const gravityAlongPath = -9.8 * Math.sin(flight.pitch) * 0.55;
  flight.speed = clamp(flight.speed + (thrust - drag + gravityAlongPath) * dt, 0, PLANE.maxSpeed);

  // --- fuel -----------------------------------------------------------------
  if (flight.fuel > 0) {
    const burn = PLANE.fuelBurnIdle + (PLANE.fuelBurnFull - PLANE.fuelBurnIdle) * flight.throttle;
    flight.fuel = Math.max(0, flight.fuel - burn * dt);
    if (flight.fuel === 0) flight.throttle = 0;
  } else {
    flight.throttle = 0;
  }

  // --- lift and stall ---------------------------------------------------------
  flight.stalled = flight.airborne && flight.speed < PLANE.minSpeed;
  let sink = 0;
  if (flight.stalled) {
    sink = 7 + (PLANE.minSpeed - flight.speed) * 0.8;
    flight.pitch = Math.max(flight.pitch - 0.5 * dt, -0.45); // nose drops in a stall
  }

  // --- wind gusts -------------------------------------------------------------
  flight.windPhase += dt;
  const gustX = Math.sin(flight.windPhase * 0.7) * wind * 2.2;
  const gustY = Math.sin(flight.windPhase * 1.7 + 1.3) * wind * 0.9;

  // --- move -------------------------------------------------------------------
  const fwd = forwardVector(flight);
  const prevY = flight.y;
  flight.x += (fwd.x * flight.speed + gustX) * dt;
  flight.z += fwd.z * flight.speed * dt;
  flight.y += (fwd.y * flight.speed - sink + gustY) * dt;
  flight.vy = dt > 0 ? (flight.y - prevY) / dt : 0;
  flight.groundSpeed = flight.speed * Math.cos(flight.pitch);

  // --- ground contact -----------------------------------------------------------
  const ground = terrainHeightAt(flight.x, flight.z, flight.seed);
  const gearClearance = 2.2;
  if (flight.y <= ground + gearClearance) {
    const sinkRate = -flight.vy;
    const onStrip = isOnRunway(flight.x, flight.z);
    const gentle = sinkRate <= PLANE.hardLandingSink && Math.abs(flight.roll) < 0.35;
    if (flight.airborne && sinkRate > PLANE.crashSink) {
      flight.crashed = true;
      flight.hull = 0;
      events.crashed = true;
    } else if (flight.airborne && !onStrip && sinkRate > PLANE.hardLandingSink + 2) {
      // Rough-field arrival: survivable, but the hull pays for it.
      damagePlane(flight, 34);
      events.bounced = true;
      flight.y = ground + gearClearance;
      flight.pitch = Math.max(flight.pitch, 0.05);
      flight.speed *= 0.55;
    } else if (flight.airborne && !gentle) {
      damagePlane(flight, 18);
      events.bounced = true;
      flight.y = ground + gearClearance;
      flight.speed *= 0.7;
    } else {
      // Rolling on the ground (or a clean touchdown).
      const wasAirborne = flight.airborne;
      flight.y = ground + gearClearance;
      flight.airborne = false;
      flight.pitch *= 0.6;
      if (wasAirborne) {
        flight.landed = true;
        events.landed = true;
        events.gentle = gentle;
        events.onStrip = onStrip;
      }
      // Ground roll: friction slows the plane unless the throttle pushes it back up.
      if (flight.throttle < 0.35) flight.speed = Math.max(0, flight.speed - 9 * dt);
    }
  } else if (flight.speed > PLANE.minSpeed + 4 && flight.pitch > 0.04) {
    if (!flight.airborne) events.tookOff = true;
    flight.airborne = true;
    flight.landed = false;
  }

  flight.smoke = clamp(1 - flight.hull / PLANE.hullMax, 0, 1);
  return events;
}

export function damagePlane(flight, amount) {
  flight.hull = Math.max(0, flight.hull - amount);
  if (flight.hull <= 0) flight.crashed = true;
}

// Altitude above the ground directly below (what the HUD calls AGL).
export function altitudeAboveGround(flight) {
  return Math.max(0, flight.y - terrainHeightAt(flight.x, flight.z, flight.seed));
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
