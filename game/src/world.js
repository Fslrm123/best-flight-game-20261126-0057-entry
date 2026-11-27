// Mission logic: the three contracts, their glowing 3D objectives (torus rings,
// a drop beacon, low canyon gates), scoring and the win/lose state. Objectives are
// placed from the seeded generator so a seed always builds the same course.

import * as THREE from 'three';
import { MISSIONS, RUNWAY, SCORE } from './config.js';
import { range } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_RING = 1;
export const EVENT_DROP = 2;
export const EVENT_GATE = 4;
export const EVENT_DONE = 8;
export const EVENT_FAIL = 16;

const GOLD = new THREE.MeshStandardMaterial({ color: 0xffc93c, emissive: 0xffa812, emissiveIntensity: 2.6, roughness: 0.3 });
const TEAL = new THREE.MeshStandardMaterial({ color: 0x2fd6c4, emissive: 0x12b5a3, emissiveIntensity: 1.1, roughness: 0.3 });
const DONE_MAT = new THREE.MeshStandardMaterial({ color: 0x8a93a0, emissive: 0x222222, roughness: 0.7 });

function ringMesh(radius) {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.045, 12, 42), TEAL.clone());
  mesh.castShadow = false;
  return mesh;
}

export function createWorld(random, heightAt) {
  const group = new THREE.Group();
  const state = {
    missionIndex: 0,
    score: 0,
    timeLeft: 0,
    objectiveIndex: 0,
    objectives: [],
    dropped: false,
    dropScore: 0,
    finished: false,
    failed: false,
    failReason: '',
    message: '',
    messageTime: 0,
  };
  let beacon = null;
  let beaconLight = null;

  function clearObjectives() {
    for (const o of state.objectives) group.remove(o.mesh);
    state.objectives = [];
    if (beacon) { group.remove(beacon); beacon = null; }
    if (beaconLight) { group.remove(beaconLight); beaconLight = null; }
  }

  function placeRings(count) {
    const pts = [];
    let x = 0;
    let z = 900;
    let heading = 0;
    for (let i = 0; i < count; i++) {
      heading += range(random, -0.55, 0.55);
      const dist = range(random, 520, 760);
      x += -Math.sin(heading) * dist;
      z += -Math.cos(heading) * dist;
      x = THREE.MathUtils.clamp(x, -1500, 1500);
      z = THREE.MathUtils.clamp(z, -1500, 1100);
      const y = Math.max(heightAt(x, z) + 90, 170) + range(random, 0, 90);
      pts.push(new THREE.Vector3(x, y, z));
    }
    return pts;
  }

  function placeGates(count) {
    const pts = [];
    for (let i = 0; i < count; i++) {
      const z = 520 - i * 300;
      const x = -820 + Math.sin(z * 0.0016) * 190 + range(random, -40, 40);
      const y = heightAt(x, z) + range(random, 42, 62);
      pts.push(new THREE.Vector3(x, y, z));
    }
    return pts;
  }

  function startMission(index) {
    clearObjectives();
    state.missionIndex = index;
    const mission = MISSIONS[index];
    state.timeLeft = mission.timeLimit;
    state.objectiveIndex = 0;
    state.dropped = false;
    state.dropScore = 0;
    state.finished = false;
    state.failed = false;
    state.failReason = '';
    if (mission.kind === 'rings' || mission.kind === 'gates') {
      const pts = mission.kind === 'rings' ? placeRings(mission.count) : placeGates(mission.count);
      const radius = mission.kind === 'rings' ? 26 : 20;
      for (const p of pts) {
        const mesh = ringMesh(radius);
        mesh.position.copy(p);
        group.add(mesh);
        state.objectives.push({ pos: p, radius, mesh, done: false });
      }
    } else {
      const x = range(random, -700, 700);
      const z = range(random, -900, -200);
      const y = heightAt(x, z);
      beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(16, 16, 3, 24),
        new THREE.MeshStandardMaterial({ color: 0xffc93c, emissive: 0xffa812, emissiveIntensity: 1.4 }),
      );
      beacon.position.set(x, y + 1.5, z);
      group.add(beacon);
      beaconLight = new THREE.PointLight(0xffc93c, 900, 320);
      beaconLight.position.set(x, y + 26, z);
      group.add(beaconLight);
      state.objectives.push({ pos: new THREE.Vector3(x, y, z), radius: 90, mesh: beacon, done: false });
    }
    refreshObjectiveColours();
    say(mission.brief);
  }

  function refreshObjectiveColours() {
    state.objectives.forEach((o, i) => {
      if (!o.mesh.material || o.mesh === beacon) return;
      o.mesh.material = o.done ? DONE_MAT : (i === state.objectiveIndex ? GOLD : TEAL);
    });
  }

  function say(text) {
    state.message = text;
    state.messageTime = 4.5;
  }

  function nextObjective() {
    return state.objectives[state.objectiveIndex] || null;
  }

  function objectivesDone() {
    return state.objectiveIndex >= state.objectives.length;
  }

  /**
   * Advance mission timers and objective checks. planePos is a THREE.Vector3.
   * dropPressed is true on the frame Space is hit (cargo mission). Returns EVENT_* flags.
   */
  function step(dt, planePos, dropPressed) {
    let events = EVENT_NONE;
    if (state.finished || state.failed) return events;
    state.timeLeft -= dt;
    if (state.messageTime > 0) state.messageTime -= dt;
    const mission = MISSIONS[state.missionIndex];
    const obj = nextObjective();
    // Pulse the active objective so the pilot's eye finds it.
    if (obj && obj.mesh !== beacon) {
      const s = 1 + Math.sin(performance.now() * 0.004) * 0.05;
      obj.mesh.scale.setScalar(s);
      obj.mesh.lookAt(planePos.x, obj.pos.y, planePos.z);
    }
    if (beaconLight) beaconLight.intensity = 700 + Math.sin(performance.now() * 0.005) * 300;

    if (mission.kind === 'rings' || mission.kind === 'gates') {
      if (obj && planePos.distanceTo(obj.pos) < obj.radius + 6) {
        obj.done = true;
        state.objectiveIndex += 1;
        state.score += mission.kind === 'rings' ? SCORE.ring : SCORE.gate;
        events |= mission.kind === 'rings' ? EVENT_RING : EVENT_GATE;
        say(objectivesDone() ? 'Course clear — bring her home and land on the strip.' : 'Through! Next marker ahead.');
        refreshObjectiveColours();
      }
    } else if (mission.kind === 'drop' && dropPressed && !state.dropped) {
      state.dropped = true;
      const d = Math.hypot(planePos.x - obj.pos.x, planePos.z - obj.pos.z);
      state.dropScore = d < 90 ? SCORE.dropHit : (d < 260 ? SCORE.dropNear : 0);
      state.score += state.dropScore;
      state.objectiveIndex = 1;
      events |= EVENT_DROP;
      say(state.dropScore === SCORE.dropHit ? 'Direct hit! Now land on the strip.'
        : state.dropScore > 0 ? 'Close enough — the sack is down. Land on the strip.'
        : 'Missed the beacon. Land anyway and try again.');
    }
    if (state.timeLeft <= 0 && !objectivesDone()) {
      state.failed = true;
      state.failReason = 'Out of time — the contract window closed.';
      events |= EVENT_FAIL;
    }
    return events;
  }

  function completeWithLanding(fuel, hull, gentle) {
    state.score += SCORE.landing + (gentle ? SCORE.gentleBonus : 0)
      + Math.round(fuel) * SCORE.fuelBonusPerPct
      + Math.round(hull) * SCORE.hullBonusPerPct;
    state.finished = true;
    return EVENT_DONE;
  }

  function fail(reason) {
    state.failed = true;
    state.failReason = reason;
    return EVENT_FAIL;
  }

  function mission() {
    return MISSIONS[state.missionIndex];
  }

  // Cached once: guidance asks for this every frame, so never allocate here.
  const runwayTargetPos = new THREE.Vector3(RUNWAY.x, RUNWAY.thresholdY, RUNWAY.z - RUNWAY.length / 2);
  function runwayTarget() {
    return runwayTargetPos;
  }

  return {
    group, state, startMission, step, say, nextObjective, objectivesDone,
    completeWithLanding, fail, mission, runwayTarget,
  };
}
