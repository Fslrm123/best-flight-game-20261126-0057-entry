// ARUNIKA AIR POST — every tuning number for the 3D island courier game in one place.
// Units are metres, seconds and km/h on the HUD. The world is a 4 km square archipelago
// at golden hour: sea at y = 0, one main island with a volcano and a canyon, one runway.

export const STEP = 1 / 60;
export const BEST_KEY = 'arunika-air-post.best';

export const WORLD = {
  size: 4000,          // terrain square edge, centred on the origin
  seaLevel: 0,
  sunAzimuth: -0.9,    // radians; low sun in the west for long shadows
  sunElevation: 0.32,
  fogNear: 900,
  fogFar: 5200,
  cloudCount: 24,
  cloudFloor: 420,
  cloudCeil: 640,
};

export const RUNWAY = {
  x: 0,
  z: 620,              // south end of the strip; the strip runs north (-Z)
  heading: 0,          // 0 = north on the HUD compass
  length: 520,
  width: 52,           // carrier deck landing width (deck visual is a little wider)
  thresholdY: 14,      // terrain is flattened to this height under the strip
};

export const PLANE = {
  minSpeed: 62,        // km/h; below this the wing stalls
  cruiseSpeed: 185,
  maxSpeed: 320,
  climbRate: 9.5,      // m/s at full pitch and cruise
  turnRate: 0.62,      // rad/s at full bank
  pitchRate: 0.55,
  rollRate: 2.4,
  throttleRate: 0.55,  // per second toward the lever position
  fuelCapacity: 100,
  fuelBurnCruise: 0.55, // percent per second at cruise throttle
  startAltitude: 340,
  startSpeed: 190,
  gentleTouchdown: 3.2, // m/s sink below which a landing is gentle
  hardTouchdown: 6.5,
};

export const BOOST = {
  max: 100,            // afterburner meter capacity
  drainPerSec: 18,     // meter spent per second while boosting
  regenPerSec: 6,      // meter recovered per second while not boosting
  ringReward: 25,      // meter refunded for each ring or gate threaded
  speedFactor: 1.6,    // top-speed multiplier while the burner is lit
  extraThrust: 62,     // km/h per second of added thrust while boosting
  fuelFactor: 1.5,     // fuel burn multiplier while boosting
  fovKick: 6,          // degrees of extra field of view at full boost
};

export const SCORE = {
  ring: 300,
  gate: 220,
  dropHit: 900,
  dropNear: 350,
  landing: 800,
  gentleBonus: 400,
  fuelBonusPerPct: 6,
  hullBonusPerPct: 4,
};

export const MISSIONS = [
  {
    id: 'ring-run',
    name: 'Mission 1 — Ring Run',
    brief: 'Fly through all 8 sky rings in order, then land on the home strip.',
    kind: 'rings',
    count: 8,
    timeLimit: 240,
    fuel: 100,
  },
  {
    id: 'cargo-drop',
    name: 'Mission 2 — Cargo Drop',
    brief: 'Carry the mail sack to the beacon, drop it with Space, then land.',
    kind: 'drop',
    count: 1,
    timeLimit: 300,
    fuel: 100,
  },
  {
    id: 'canyon-dash',
    name: 'Mission 3 — Canyon Dash',
    brief: 'Thread 6 low canyon gates before the fuel runs out, then land.',
    kind: 'gates',
    count: 6,
    timeLimit: 210,
    fuel: 82,
  },
];

export const CONTROLS_TEXT = [
  'W / S or ↑ / ↓ — pitch      A / D or ← / → — bank',
  'Shift / Ctrl or R / F — throttle      Mouse steers, wheel = throttle',
  'Hold Space or B — afterburner (boost meter; rings refill it)',
  'Tap Space — drop cargo / confirm      P — pause      M — mute',
  'Enter — start / next contract      Esc — title',
];
