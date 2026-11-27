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
    // First-person through the canopy frame and HUD glass toward the skyline.
    world.startMission(1);
    world.state.score = 750;
    f.pos.set(-120, 230, 520);
    f.heading = 0.18;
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
    // Afterburner lit low over the sea on the run in to the carrier deck:
    // twin plumes, contrails, boost bar.
    world.startMission(0);
    world.state.score = 900;
    f.pos.set(0, 40, 830);
    f.heading = 0;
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
    world.say('Afterburner lit — carrier deck ahead!');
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
  // cover (default): chase view low over the carrier deck, damaged city beyond.
  world.startMission(0);
  world.state.score = 500;
  f.pos.set(26, 52, 720);
  f.heading = 0.06;
  f.pitch = 0.03;
  f.roll = 0.08;
  f.speed = 215;
  f.throttle = 0.6;
  f.fuel = 78;
  f.hull = 100;
  api.setCameraMode('chase');
  api.setScreen('play');
  world.say('Carrier in sight — city beyond the deck.');
  return 'play';
}
