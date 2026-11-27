// shots.js — staged scenes for the entry screenshots. Each scene parks the plane at a
// deterministic spot (seeded world, fixed numbers), flies a short scripted approach so the
// instruments and scenery read as real flight, then flags window.__shotReady for the camera.
// Scenes: cover (chase view toward a glowing ring at golden hour), cockpit (panel close-up),
// landing (final approach to the strip), complete (mission-complete panel over the island).

import { RUNWAY } from './config.js';
import { terrainHeightAt } from './terrain.js';

// Place the flight + world into the named scene. Returns render hints for main.js.
export function stageShot(name, flight, world) {
  const hints = { cockpit: false, showEndPanel: false };
  if (name === 'cover') {
    // Airborne, lined up on the first ring of the ring-run course, ring dead ahead.
    const ring = world.rings[0] || { x: 0, y: 320, z: -900 };
    flight.x = ring.x - Math.sin(ring.heading || 0) * 150;
    flight.z = ring.z + Math.cos(ring.heading || 0) * 150;
    flight.y = ring.y - 2;
    flight.heading = Math.atan2(ring.x - flight.x, -(ring.z - flight.z));
    flight.pitch = 0.03;
    flight.roll = -0.14;
    flight.speed = 52;
    flight.throttle = 0.62;
    flight.fuel = 78;
    flight.hull = 100;
    flight.airborne = true;
    world.score = 500;
    world.ringsFlown = 2;
    world.message = 'Through! Next ring ahead.';
    world.messageTimer = 99;
  } else if (name === 'cockpit') {
    // Cruise over the coast, panel lit, gentle bank.
    flight.x = -420;
    flight.z = -980;
    flight.y = 380;
    flight.heading = 0.5;
    flight.pitch = 0.05;
    flight.roll = 0.22;
    flight.speed = 58;
    flight.throttle = 0.7;
    flight.fuel = 64;
    flight.hull = 92;
    flight.airborne = true;
    hints.cockpit = true;
    world.score = 750;
    world.message = 'Cargo secure. Drop zone beacon ahead.';
    world.messageTimer = 99;
  } else if (name === 'landing') {
    // Short final: strip ahead, gear down, sink gentle.
    flight.x = RUNWAY.x + 8;
    flight.z = RUNWAY.z + RUNWAY.length / 2 + 340;
    flight.y = RUNWAY.elevation + 58;
    flight.heading = 0;
    flight.pitch = -0.09;
    flight.roll = 0.03;
    flight.speed = 34;
    flight.throttle = 0.28;
    flight.fuel = 41;
    flight.hull = 88;
    flight.airborne = true;
    world.score = 2400;
    world.nextRing = world.rings.length;
    world.message = 'Course clear — bring her home and land on the strip.';
    world.messageTimer = 99;
  } else if (name === 'complete') {
    // Parked on the strip after a delivery; end panel over the island backdrop.
    flight.x = RUNWAY.x;
    flight.z = RUNWAY.z - 60;
    flight.y = RUNWAY.elevation + 2.2;
    flight.heading = 0;
    flight.pitch = 0;
    flight.roll = 0;
    flight.speed = 0;
    flight.throttle = 0;
    flight.fuel = 37;
    flight.hull = 84;
    flight.airborne = false;
    flight.landed = true;
    world.state = 'complete';
    world.score = 3120;
    world.elapsed = 168;
    world.failReason = 'Delivered and down safe. The valley mail flies again tomorrow.';
    hints.showEndPanel = true;
  }
  // Keep the plane above local terrain in airborne scenes.
  if (flight.airborne) {
    const ground = terrainHeightAt(flight.x, flight.z, flight.seed);
    if (flight.y < ground + 40) flight.y = ground + 40;
  }
  return hints;
}
