// main.js — boot and the game loop for ARUNIKA AIR POST. Owns the screens (title, flying,
// paused, mission end), the fixed-step simulation, seed handling, screenshot staging and
// the best-score memory. Everything else is delegated: physics to flight.js, contracts to
// world.js, pixels to render.js + hud.js, sound to audio.js, controls to input.js.

import { createFlight, stepFlight } from './flight.js';
import { createWorld, stepWorld, tryDropCargo } from './world.js';
import { buildClouds, buildTrees } from './terrain.js';
import { drawScene } from './render.js';
import { drawHud, drawCockpitPanel, drawTitlePanel, drawPausePanel, drawEndPanel } from './hud.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || '7') >>> 0 || 7;
const shotName = params.get('shot');

const view = { width: 0, height: 0, cx: 0, cy: 0, focal: 600 };
function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  view.width = canvas.width;
  view.height = canvas.height;
  view.cx = canvas.width / 2;
  view.cy = canvas.height / 2;
  view.focal = canvas.height * 0.95;
}
window.addEventListener('resize', resize);
resize();

const input = createInput(canvas);
const audio = createAudio();
const scenery = { clouds: buildClouds(seed), trees: buildTrees(seed) };

let best = Number(localStorage.getItem('arunika-best') || '0') || 0;
let screen = 'title';            // title | flying | paused | ended
let missionIndex = 0;
let flight = createFlight(seed);
let world = createWorld(seed, missionIndex);
let shotHints = { cockpit: false, showEndPanel: false };
let timeSec = 0;

function startMission(index) {
  missionIndex = index;
  flight = createFlight(seed);
  world = createWorld(seed, missionIndex);
  screen = 'flying';
  audio.ensureStarted();
  setStatus(world.mission.name + ' — ' + world.mission.brief);
}

function setStatus(text) {
  if (statusLine) statusLine.textContent = text;
}

function endMission() {
  screen = 'ended';
  if (world.score > best) {
    best = world.score;
    localStorage.setItem('arunika-best', String(best));
  }
  if (world.state === 'complete') audio.fanfare();
  else audio.crashNoise();
  setStatus(world.state === 'complete' ? 'Mission complete — score ' + world.score : 'Mission failed — score ' + world.score);
}

// Screenshot mode: stage the scene, render a few frames so clouds and rings settle,
// then tell the camera we are ready. No input, no clock surprises.
if (shotName) {
  if (statusLine) statusLine.style.display = 'none';
  flight = createFlight(seed);
  world = createWorld(seed, shotName === 'cockpit' ? 1 : 0);
  shotHints = stageShot(shotName, flight, world);
  screen = shotHints.showEndPanel ? 'ended' : 'flying';
  let frames = 0;
  const renderShot = () => {
    timeSec += 1 / 30;
    drawScene(ctx, view, flight, world, scenery, timeSec, { hideAircraft: shotHints.cockpit });
    if (shotHints.cockpit) drawCockpitPanel(ctx, view, flight);
    drawHud(ctx, view, flight, world);
    if (shotHints.showEndPanel) drawEndPanel(ctx, view, world, flight, best);
    frames++;
    if (frames >= 6) {
      window.__shotReady = true;
      setStatus('Shot staged: ' + shotName);
    } else {
      requestAnimationFrame(renderShot);
    }
  };
  requestAnimationFrame(renderShot);
} else {
  setStatus('ARUNIKA AIR POST — press Enter or click to fly.');
  const STEP = 1 / 60;
  let last = performance.now();
  let accumulator = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    let delta = (now - last) / 1000;
    last = now;
    if (delta > 0.25) delta = 0.25;
    accumulator += delta;
    timeSec += delta;

    const controls = input.readControls();
    if (controls.mute) audio.toggleMute();
    if (controls.anyKey) audio.ensureStarted();

    if (screen === 'title') {
      if (controls.confirm) startMission(missionIndex);
    } else if (screen === 'flying') {
      if (controls.pause) screen = 'paused';
      else if (controls.back) screen = 'title';
      else {
        while (accumulator >= STEP) {
          accumulator -= STEP;
          const events = stepFlight(flight, controls, STEP, world.mission.wind);
          if (controls.drop && tryDropCargo(world, flight)) audio.dropThunk();
          const outcome = stepWorld(world, flight, events, STEP);
          if (outcome.ringFlown) audio.ringChime();
          if (events.bounced) audio.roughThud();
          if (outcome.finished) { endMission(); break; }
        }
        audio.setEngine(flight.throttle, flight.speed);
      }
    } else if (screen === 'paused') {
      if (controls.pause || controls.confirm) screen = 'flying';
      else if (controls.back) screen = 'title';
      audio.setEngine(0, 0);
    } else if (screen === 'ended') {
      if (controls.confirm) startMission(world.state === 'complete' ? (missionIndex + 1) % 3 : missionIndex);
      else if (controls.back) screen = 'title';
      audio.setEngine(0, 0);
    }

    drawScene(ctx, view, flight, world, scenery, timeSec);
    if (screen !== 'title') drawHud(ctx, view, flight, world);
    if (screen === 'title') drawTitlePanel(ctx, view, best);
    else if (screen === 'paused') drawPausePanel(ctx, view);
    else if (screen === 'ended') drawEndPanel(ctx, view, world, flight, best);
  }
  requestAnimationFrame(frame);
}
