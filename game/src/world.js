// world.js — the courier contracts: ring courses, the cargo drop zone, scoring, the clock
// and the win/lose calls. createWorld lays out a mission from the seed; stepWorld watches
// the plane and turns its flight into progress, points and endings.

import { MISSIONS, SCORE, RUNWAY } from './config.js';
import { makeRandom } from './random.js';
import { terrainHeightAt } from './terrain.js';

export function createWorld(seed, missionIndex) {
  const mission = MISSIONS[missionIndex % MISSIONS.length];
  const rand = makeRandom(seed + missionIndex * 977);
  const world = {
    seed,
    mission,
    missionIndex,
    rings: [],
    nextRing: 0,
    dropZone: null,
    cargoDropped: false,
    cargoHit: false,
    score: 0,
    timeLeft: mission.timeLimit,
    elapsed: 0,
    state: 'flying',        // flying | complete | failed
    failReason: '',
    message: mission.brief,
    messageTimer: 6,
    ringsFlown: 0,
  };

  if (mission.kind === 'rings') {
    // A rising circuit out over the island and back toward the strip.
    let angle = -0.4;
    let radius = 700;
    for (let i = 0; i < mission.ringCount; i++) {
      angle += 0.55 + rand() * 0.3;
      radius += 90 + rand() * 160;
      const x = Math.sin(angle) * radius;
      const z = -Math.cos(angle) * radius + RUNWAY.z;
      const y = Math.max(terrainHeightAt(x, z, seed) + 90, 150) + rand() * 130;
      world.rings.push({ x, y, z, radius: mission.ringRadius, done: false, heading: angle + Math.PI / 2 });
    }
  } else if (mission.kind === 'gates') {
    // Low gates threaded down the eastern canyon.
    for (let i = 0; i < mission.ringCount; i++) {
      const z = -1500 + i * 520 + rand() * 120;
      const x = 1250 + Math.sin(z / 420) * 260 + (rand() - 0.5) * 60;
      const y = terrainHeightAt(x, z, seed) + 55 + rand() * 25;
      world.rings.push({ x, y, z, radius: mission.ringRadius, done: false, heading: 0 });
    }
  } else if (mission.kind === 'drop') {
    const angle = rand() * Math.PI * 2;
    const dist = 1500 + rand() * 700;
    const x = Math.sin(angle) * dist;
    const z = -Math.cos(angle) * dist + RUNWAY.z;
    world.dropZone = { x, z, y: terrainHeightAt(x, z, seed), radius: 90 };
  }
  return world;
}

// The current objective position (for the HUD arrow and the minimap).
export function currentObjective(world) {
  if (world.mission.kind === 'drop' && !world.cargoDropped) return world.dropZone;
  if (world.nextRing < world.rings.length) return world.rings[world.nextRing];
  return { x: RUNWAY.x, y: RUNWAY.elevation, z: RUNWAY.z };
}

export function objectiveLabel(world) {
  if (world.mission.kind === 'drop' && !world.cargoDropped) return 'DROP ZONE';
  if (world.nextRing < world.rings.length) {
    return (world.mission.kind === 'gates' ? 'GATE ' : 'RING ') + (world.nextRing + 1) + '/' + world.rings.length;
  }
  return 'LAND ON STRIP';
}

// Advance mission logic. `flight` is the plane, `events` came from stepFlight.
// Returns {ringFlown, dropped, finished} flags for sound and screen changes.
export function stepWorld(world, flight, events, dt) {
  const out = { ringFlown: false, dropped: false, finished: false };
  if (world.state !== 'flying') return out;

  world.elapsed += dt;
  world.timeLeft -= dt;
  if (world.messageTimer > 0) world.messageTimer -= dt;

  // Ring / gate check: close enough to the ring centre counts as through.
  const ring = world.rings[world.nextRing];
  if (ring) {
    const dx = flight.x - ring.x;
    const dy = flight.y - ring.y;
    const dz = flight.z - ring.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist < ring.radius + 6) {
      ring.done = true;
      world.nextRing++;
      world.ringsFlown++;
      world.score += world.mission.kind === 'gates' ? SCORE.gate : SCORE.ring;
      out.ringFlown = true;
      setMessage(world, world.nextRing >= world.rings.length
        ? 'Course clear — bring her home and land on the strip.'
        : 'Through! Next ' + (world.mission.kind === 'gates' ? 'gate' : 'ring') + ' ahead.');
    }
  }

  // Cargo drop: judged on horizontal distance to the beacon.
  if (world.mission.kind === 'drop' && !world.cargoDropped && flight.airborne) {
    // (the drop itself is triggered by input; see tryDropCargo)
  }

  // Endings.
  if (flight.crashed) {
    finish(world, false, 'The courier plane is wrecked. The cargo will have to wait.');
    out.finished = true;
  } else if (events.landed) {
    const goalsDone = world.mission.kind === 'drop'
      ? world.cargoDropped
      : world.nextRing >= world.rings.length;
    if (goalsDone && events.onStrip) {
      world.score += SCORE.landing;
      if (events.gentle) world.score += SCORE.gentleLanding;
      world.score += Math.round(flight.fuel * SCORE.fuelLeftEach);
      world.score += Math.round(flight.hull * SCORE.hullLeftEach);
      finish(world, true, 'Delivered and down safe. The valley mail flies again tomorrow.');
      out.finished = true;
    } else if (goalsDone && !events.onStrip) {
      finish(world, false, 'Down in the rough — the delivery counts, the landing does not.');
      out.finished = true;
    } else {
      setMessage(world, 'Touchdown! Take off again — the contract is not finished yet.');
    }
  } else if (world.timeLeft <= 0) {
    finish(world, false, 'Out of time. The customer has gone home.');
    out.finished = true;
  } else if (flight.fuel <= 0 && !flight.airborne && flight.speed < 1) {
    finish(world, false, 'Tanks dry on the ground. No fuel, no delivery.');
    out.finished = true;
  }
  return out;
}

// Called when the pilot presses the drop key.
export function tryDropCargo(world, flight) {
  if (world.mission.kind !== 'drop' || world.cargoDropped || !flight.airborne) return false;
  world.cargoDropped = true;
  const dx = flight.x - world.dropZone.x;
  const dz = flight.z - world.dropZone.z;
  const dist = Math.sqrt(dx * dx + dz * dz);
  world.cargoHit = dist <= world.dropZone.radius;
  if (world.cargoHit) {
    world.score += SCORE.drop;
    setMessage(world, 'Crate away — dead centre! Now land on the home strip.');
  } else {
    setMessage(world, 'Crate away… it landed wide. Land on the strip to close the contract.');
  }
  return true;
}

function setMessage(world, text) {
  world.message = text;
  world.messageTimer = 5;
}

function finish(world, won, reason) {
  world.state = won ? 'complete' : 'failed';
  world.failReason = reason;
  world.message = reason;
  world.messageTimer = 999;
}
