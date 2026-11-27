// Screenshot staging behind ?shot=cover|cockpit|boost|landing|complete. Each scene puts
// the plane on a real approach vector with the mission state to match, so the frame
// is what playing the game looks like — deterministic for a given seed.

import * as THREE from 'three';
import { RUNWAY } from './config.js';

/**
 * Stage a scene. api: {flight, world, setScreen, setCameraMode}.
 * Returns the screen name to show. The caller renders two frames, then sets
 * window.__shotReady so a screenshot tool knows the frame is final.
 */
export function stageShot(name, api) {
  const { flight, world } = api;
  const f = flight.state;
  if (name === 'cockpit') {
    world.startMission(1);
    world.state.score = 750;
    f.pos.set(-260, 380, 420);
    f.heading = 0.5;
    f.pitch = 0.02;
    f.roll = -0.06;
    f.speed = 209;
    f.throttle = 0.62;
    f.fuel = 64;
    f.hull = 100;
    api.setCameraMode('cockpit');
    api.setScreen('play');
    return 'play';
  }
  if (name === 'boost') {
    // Afterburner lit on the run to the first ring: plume, contrails, boost bar.
    world.startMission(0);
    world.state.score = 900;
    const ring = world.state.objectives[0];
    if (ring) {
      const dir = new THREE.Vector3(0.25, 0, -1).normalize();
      f.pos.copy(ring.pos).addScaledVector(dir, -240);
      f.pos.y = ring.pos.y + 4;
      f.heading = Math.atan2(-dir.x, -dir.z);
    } else {
      f.pos.set(0, 353, 900);
      f.heading = 0;
    }
    f.pitch = 0.02;
    f.roll = 0.06;
    f.speed = 372;
    f.throttle = 0.85;
    f.fuel = 71;
    f.hull = 100;
    f.boost = 68;
    f.boosting = true;
    api.setCameraMode('chase');
    api.setScreen('play');
    world.say('Afterburner lit — next ring ahead!');
    return 'play';
  }
  if (name === 'landing') {
    world.startMission(0);
    world.state.score = 2400;
    world.state.objectiveIndex = world.state.objectives.length;
    for (const o of world.state.objectives) o.done = true;
    f.pos.set(RUNWAY.x, RUNWAY.thresholdY + 72, RUNWAY.z + 310);
    f.heading = 0;
    f.pitch = -0.13;
    f.roll = 0;
    f.speed = 122;
    f.throttle = 0.3;
    f.fuel = 41;
    f.hull = 96;
    api.setCameraMode('chase');
    api.setScreen('play');
    world.say('Course clear — bring her home and land on the strip.');
    return 'play';
  }
  if (name === 'complete') {
    world.startMission(0);
    world.state.score = 3120;
    world.state.finished = true;
    f.pos.set(RUNWAY.x, RUNWAY.thresholdY + 2, RUNWAY.z - 240);
    f.heading = 0;
    f.pitch = 0;
    f.roll = 0;
    f.speed = 0;
    f.throttle = 0;
    f.fuel = 37;
    f.hull = 84;
    f.airborne = false;
    api.setCameraMode('chase');
    api.setScreen('complete');
    return 'complete';
  }
  // cover (default): chase view toward the first gold ring over the island.
  world.startMission(0);
  world.state.score = 500;
  const ring = world.state.objectives[0];
  if (ring) {
    const dir = new THREE.Vector3(0.25, 0, -1).normalize();
    f.pos.copy(ring.pos).addScaledVector(dir, -260);
    f.pos.y = ring.pos.y + 6;
    f.heading = Math.atan2(-dir.x, -dir.z);
  } else {
    f.pos.set(0, 353, 900);
    f.heading = 0;
  }
  f.pitch = 0.03;
  f.roll = 0.1;
  f.speed = 187;
  f.throttle = 0.58;
  f.fuel = 78;
  f.hull = 100;
  api.setCameraMode('chase');
  api.setScreen('play');
  world.say('Through! Next ring ahead.');
  return 'play';
}
