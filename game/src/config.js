// config.js — every tuning number, colour and mission definition for ARUNIKA AIR POST.
// One job: constants. Nothing in here moves; the other modules read these values.

export const WORLD = {
  size: 5200,            // island is a square this many metres across, centred on 0,0
  waterLevel: 2,         // terrain below this height is sea
  gridStep: 55,          // terrain mesh spacing in metres
  viewDistance: 2600,    // how far the terrain mesh reaches from the camera
  cloudCount: 26,
  treeCount: 240,
};

export const RUNWAY = {
  x: 0, z: 300,          // centre of the home strip
  length: 420, width: 34,
  heading: 0,            // strip runs north-south (along -z)
  elevation: 14,
};

export const PLANE = {
  startAltitude: 260,
  startSpeed: 38,        // metres per second
  minSpeed: 14,          // below this the wing stalls
  maxSpeed: 92,
  cruiseThrottle: 0.55,
  turnRate: 0.85,        // radians per second at full bank
  pitchRate: 0.55,
  rollRate: 2.4,
  maxRoll: 1.05,
  maxPitch: 0.62,
  fuelCapacity: 100,
  fuelBurnIdle: 0.22,    // units per second at zero throttle
  fuelBurnFull: 1.55,    // units per second at full throttle
  hullMax: 100,
  hardLandingSink: 6.5,  // sink rate above this on touchdown costs hull
  crashSink: 13,         // sink rate above this on touchdown wrecks the plane
};

export const SCORE = {
  ring: 250,
  gate: 300,
  drop: 600,
  landing: 800,
  gentleLanding: 400,    // bonus for a soft touchdown
  fuelLeftEach: 6,       // points per unit of fuel remaining at mission end
  hullLeftEach: 4,
};

export const PALETTE = {
  skyTop: '#2e6db4',
  skyMid: '#7db3e8',
  skyHorizon: '#f7c98b',
  sunCore: '#fff3c4',
  sunGlow: 'rgba(255,214,120,0.35)',
  sea: '#1d6f9f',
  seaShallow: '#3f9ec4',
  sand: '#e6cf9a',
  grassLow: '#5da653',
  grassHigh: '#3f7d3c',
  rock: '#8a8378',
  snow: '#f4f6f8',
  runway: '#3c4048',
  runwayLine: '#f2f2f2',
  ringNext: '#ffd23e',
  ringLater: '#37e0c8',
  ringDone: 'rgba(120,220,160,0.35)',
  planeBody: '#e8572a',
  planeWing: '#f4f1e6',
  planeTrim: '#26324a',
  hudInk: '#eafff2',
  hudPanel: 'rgba(8,22,30,0.62)',
  hudAccent: '#ffd23e',
  hudWarn: '#ff5a4e',
  hudOk: '#52e08a',
};

// The three courier contracts. `kind` selects the goal logic in world.js.
export const MISSIONS = [
  {
    id: 'ring-run',
    name: 'Mission 1 — Ring Run',
    brief: 'Fly through all 8 sky rings in order, then land on the home strip.',
    kind: 'rings',
    ringCount: 8,
    ringRadius: 26,
    timeLimit: 240,
    wind: 0.6,
  },
  {
    id: 'cargo-drop',
    name: 'Mission 2 — Cargo Drop',
    brief: 'Reach the drop zone beacon, release the crate with Space, then land.',
    kind: 'drop',
    ringCount: 0,
    ringRadius: 26,
    timeLimit: 300,
    wind: 1.1,
  },
  {
    id: 'canyon-dash',
    name: 'Mission 3 — Canyon Dash',
    brief: 'Thread 6 low gates down the canyon before the fuel runs out. Stay low, stay fast.',
    kind: 'gates',
    ringCount: 6,
    ringRadius: 20,
    timeLimit: 200,
    wind: 1.7,
  },
];

export const CONTROLS_TEXT = [
  'W / ↑  pitch up        S / ↓  pitch down',
  'A / ←  bank left       D / →  bank right',
  'Shift  throttle up     Ctrl  throttle down  (or R / F)',
  'Mouse  steer toward cursor · wheel = throttle',
  'Space  drop cargo / confirm    P  pause    M  mute',
  'Enter  start / next mission    Esc  back to title',
];
