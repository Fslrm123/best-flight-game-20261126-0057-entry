// Boot and the one loop: fixed 1/60 s simulation steps, Three.js rendering, HUD
// updates, and the five screens (title, play, paused, complete, over). ?seed=N fixes
// the course; ?shot=cover|cockpit|landing|complete stages a screenshot scene and
// sets window.__shotReady after two rendered frames.

import * as THREE from 'three';
import { BEST_KEY, CONTROLS_TEXT, MISSIONS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createScene } from './scene3d.js';
import { buildTerrain } from './terrain3d.js';
import { buildAircraft, updateChaseCamera, updateCockpitCamera } from './aircraft3d.js';
import { createFlight, EVENT_CRASHED, EVENT_DAMAGE, EVENT_LANDED, EVENT_STALL } from './flight.js';
import { createFx } from './fx.js';
import { createWorld, EVENT_DROP, EVENT_FAIL, EVENT_GATE, EVENT_RING } from './world.js';
import { createHud } from './hud.js';
import { ACTION_CAMERA, ACTION_CONFIRM, ACTION_DROP, ACTION_MUTE, ACTION_PAUSE, ACTION_TITLE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const MAX_STEPS = 4; // cap catch-up steps per frame so a stall never spirals
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const panel = document.getElementById('panel');
const panelTitle = document.getElementById('panel-title');
const panelBody = document.getElementById('panel-body');
const panelPrompt = document.getElementById('panel-prompt');

const random = createRandom(seed);
const view = createScene(canvas, random);
const terrain = buildTerrain();
view.scene.add(terrain.group);
const aircraft = buildAircraft();
view.scene.add(aircraft.group);
const flight = createFlight();
const world = createWorld(random, terrain.heightAt);
view.scene.add(world.group);
const hud = createHud();
const audio = createAudio();
const fx = createFx();
view.scene.add(fx.points);

// Screen shake + afterburner FOV state (render-side only; sim stays fixed-step).
let shakeAmp = 0;
let fovAmt = 0;
let stallPulseAt = 0;

function addShake(amount) {
  shakeAmp = Math.min(1.6, shakeAmp + amount);
}

let screen = 'title';
let cameraMode = 'chase';
let best = 0;
try { best = Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0; } catch { best = 0; }

function saveBest(value) {
  try { window.localStorage.setItem(BEST_KEY, String(value)); } catch { /* private window */ }
}

function announce(text) {
  status.textContent = text;
}

function showPanel(title, bodyLines, prompt) {
  panelTitle.textContent = title;
  panelBody.textContent = bodyLines.join('\n');
  panelPrompt.textContent = prompt;
  panel.style.display = 'block';
}

function hidePanel() {
  panel.style.display = 'none';
}

function setScreen(next) {
  screen = next;
  if (next === 'title') {
    showPanel('ARUNIKA AIR POST', [
      'Tactical courier flights from the carrier deck at golden hour.',
      ...CONTROLS_TEXT,
      'Best score ' + best,
    ], 'Press Enter or click to fly');
    announce('ARUNIKA AIR POST. Press Enter to fly.');
  } else if (next === 'paused') {
    showPanel('Paused', ['The mail waits for no one — except now.'], 'Press P to resume');
  } else if (next === 'complete') {
    const m = world.mission();
    showPanel('MISSION COMPLETE', [
      m.name,
      'Delivered and down safe. The valley mail flies again tomorrow.',
      'SCORE ' + world.state.score,
      'Fuel left ' + Math.round(flight.state.fuel) + '%  ·  Hull ' + Math.round(flight.state.hull) + '%',
    ], 'Enter — next contract · Esc — title');
  } else if (next === 'over') {
    showPanel('CONTRACT LOST', [
      world.state.failReason || 'The sortie ended early.',
      'SCORE ' + world.state.score,
      'Best ' + best,
    ], 'Enter — fly again · Esc — title');
  } else {
    hidePanel();
  }
}

function startMission(index) {
  const mission = MISSIONS[index];
  flight.reset(mission.fuel);
  world.startMission(index);
  hud.setMission(mission.name + ' — ' + mission.brief);
  setScreen('play');
  announce(mission.name + '. ' + mission.brief);
}

function finishRun(success, reason) {
  if (world.state.score > best) {
    best = world.state.score;
    saveBest(best);
  }
  if (success) {
    audio.fanfare();
    setScreen('complete');
    announce('Mission complete. Score ' + world.state.score + '.');
  } else {
    world.fail(reason);
    audio.thud();
    setScreen('over');
    announce('Contract lost. ' + reason);
  }
}

function guidanceTarget() {
  const obj = world.nextObjective();
  if (obj && !world.objectivesDone()) return obj.pos;
  return world.runwayTarget();
}

function renderFrame(dt) {
  const f = flight.state;
  aircraft.setPose(f.pos, f.heading, f.pitch, f.roll);
  aircraft.tick(dt, f.throttle, f.boosting);
  fx.update(dt);
  // FOV kick eases in/out with the burner so speed reads on screen.
  const fovTarget = f.boosting && screen === 'play' ? 1 : 0;
  fovAmt += (fovTarget - fovAmt) * Math.min(1, dt * 3.5);
  view.setFovBoost(fovAmt);
  aircraft.cockpit.visible = cameraMode === 'cockpit';
  aircraft.group.visible = true;
  // In cockpit view hide the airframe so the pilot sees out through the canopy.
  for (const child of aircraft.group.children) {
    if (child === aircraft.cockpit) continue;
    child.visible = cameraMode !== 'cockpit';
  }
  terrain.update(dt);
  if (cameraMode === 'cockpit') {
    updateCockpitCamera(view.camera, f.pos, f.heading, f.pitch, f.roll);
  } else {
    updateChaseCamera(view.camera, f.pos, f.heading, f.pitch, f.roll, dt, shot !== null);
  }
  // Screen shake: small decaying jitter on top of the solved camera pose.
  if (shakeAmp > 0.002) {
    view.camera.position.x += (Math.random() - 0.5) * shakeAmp * 1.4;
    view.camera.position.y += (Math.random() - 0.5) * shakeAmp * 1.1;
    view.camera.rotation.z += (Math.random() - 0.5) * shakeAmp * 0.02;
    shakeAmp *= Math.exp(-dt * 5.5);
  } else {
    shakeAmp = 0;
  }
  view.update(f.pos);
  view.renderer.render(view.scene, view.camera);
  hud.update(f, world.state, guidanceTarget());
  audio.setEngine(f.throttle, f.airborne && screen === 'play', f.boosting);
}

if (shot) {
  const api = {
    flight,
    world,
    setScreen,
    setCameraMode: (mode) => { cameraMode = mode; },
  };
  stageShot(shot, api);
  hud.setMission(world.mission().name + ' — ' + world.mission().brief);
  let frames = 0;
  function paint() {
    renderFrame(STEP);
    frames += 1;
    if (frames < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
} else {
  const input = createInput();
  world.startMission(0);
  hud.setMission(MISSIONS[0].name + ' — ' + MISSIONS[0].brief);
  setScreen('title');
  let accumulator = 0;
  let last = performance.now();
  // Adaptive quality: track an EMA of frame time; if the machine cannot hold
  // ~50 fps, step the renderer down (pixel ratio, then shadows) via scene3d.
  let frameEmaMs = 16.7;
  let qualityLevel = 0;
  let qualityCooldown = 0;

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) audio.toggleMute();
    if (actions & ACTION_CAMERA) cameraMode = cameraMode === 'chase' ? 'cockpit' : 'chase';
    if (actions & ACTION_TITLE && screen !== 'title') { setScreen('title'); return; }
    if (screen === 'title' && (actions & ACTION_CONFIRM)) { audio.unlock(); startMission(0); return; }
    if (screen === 'play' && (actions & ACTION_PAUSE)) { setScreen('paused'); return; }
    if (screen === 'paused' && (actions & (ACTION_PAUSE | ACTION_CONFIRM))) { setScreen('play'); return; }
    if (screen === 'complete' && (actions & ACTION_CONFIRM)) {
      const next = (world.state.missionIndex + 1) % MISSIONS.length;
      startMission(next);
      return;
    }
    if (screen === 'over' && (actions & ACTION_CONFIRM)) { startMission(world.state.missionIndex); }
  }

  function stepOnce() {
    const axes = input.axes();
    const actions = input.takeActions();
    const dropPressed = (actions & ACTION_DROP) !== 0;
    if (actions & ACTION_MUTE) audio.toggleMute();
    if (actions & ACTION_CAMERA) cameraMode = cameraMode === 'chase' ? 'cockpit' : 'chase';
    if (actions & ACTION_TITLE) { setScreen('title'); return; }
    if (actions & ACTION_PAUSE) { setScreen('paused'); return; }
    const fevents = flight.step(STEP, axes, terrain.heightAt);
    const objectiveBefore = world.nextObjective();
    const wevents = world.step(STEP, flight.state.pos, dropPressed);
    if (wevents & (EVENT_RING | EVENT_GATE)) {
      audio.chime();
      flight.rewardBoost();
      if (objectiveBefore) fx.burst(objectiveBefore.pos, 0xffc93c, 26, 16, 0.8);
    }
    if (wevents & EVENT_DROP) {
      audio.drop();
      fx.burst(flight.state.pos, 0x2fd6c4, 22, 10, 0.9);
    }
    if (fevents & EVENT_DAMAGE) {
      addShake(0.55);
      fx.burst(flight.state.pos, 0xff5a4a, 30, 13, 0.7);
    }
    if (fevents & EVENT_STALL) {
      world.say('STALL — nose down, speed up!');
      const nowMs = performance.now();
      if (nowMs - stallPulseAt > 450) { stallPulseAt = nowMs; addShake(0.14); }
    }
    if (fevents & EVENT_CRASHED) {
      addShake(1.2);
      fx.burst(flight.state.pos, 0xff5a4a, 44, 18, 1.1);
      finishRun(false, 'Crashed — the mail did not make it.');
      return;
    }
    if (fevents & EVENT_LANDED) {
      const gentle = flight.state.touchdownSink <= 3.2;
      if (!gentle) addShake(Math.min(0.9, 0.3 + flight.state.touchdownSink * 0.08));
      if (world.objectivesDone()) {
        world.completeWithLanding(flight.state.fuel, flight.state.hull, gentle);
        finishRun(true, '');
      } else {
        finishRun(false, 'Landed early — the contract was not finished.');
      }
      return;
    }
    if (wevents & EVENT_FAIL) finishRun(false, world.state.failReason);
    if (flight.state.fuel <= 0 && flight.state.pos.y > terrain.heightAt(flight.state.pos.x, flight.state.pos.z) + 400) {
      world.say('Tanks dry — glide for the strip!');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const rawDt = (now - last) / 1000;
    last = now;
    // Auto-tuner (skip the first second while shaders compile).
    if (rawDt > 0 && rawDt < 0.5) {
      frameEmaMs += (rawDt * 1000 - frameEmaMs) * 0.05;
      qualityCooldown -= rawDt;
      if (qualityCooldown <= 0 && frameEmaMs > 20 && qualityLevel < 3) {
        qualityLevel += 1;
        view.setQuality(qualityLevel);
        qualityCooldown = 2.5;
        frameEmaMs = 16.7;
      }
    }
    accumulator += Math.min(rawDt, MAX_FRAME);
    if (screen === 'play') {
      let steps = 0;
      while (accumulator >= STEP && screen === 'play' && steps < MAX_STEPS) {
        stepOnce();
        accumulator -= STEP;
        steps += 1;
      }
      if (accumulator >= STEP) accumulator = 0; // drop the backlog, stay smooth
    } else {
      handleActions();
      accumulator = 0;
    }
    // Camera + particles use the real (clamped) frame delta so motion is equally
    // smooth on 60 Hz and 120 Hz displays; simulation stays fixed-step.
    renderFrame(Math.min(Math.max(rawDt, 0.001), 0.05));
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play') setScreen('paused');
  });
  requestAnimationFrame(frame);
}
