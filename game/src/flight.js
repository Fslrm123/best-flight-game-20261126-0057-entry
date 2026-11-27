// The flight model: throttle, pitch, roll and yaw with lift, stall, wind gusts,
// fuel burn and hull damage. Pure numbers in, pure numbers out — the 3D view only
// reads this state. Heading 0 flies north (-Z); pitch and roll are radians.

import * as THREE from 'three';
import { BOOST, PLANE, RUNWAY } from './config.js';

export const EVENT_NONE = 0;
export const EVENT_LANDED = 1;
export const EVENT_CRASHED = 2;
export const EVENT_STALL = 4;
export const EVENT_DAMAGE = 8;

export function createFlight() {
  const state = {
    pos: new THREE.Vector3(0, PLANE.startAltitude, 1450),
    heading: 0,
    pitch: 0,
    roll: 0,
    speed: PLANE.startSpeed, // km/h
    verticalSpeed: 0,        // m/s
    throttle: 0.55,
    fuel: PLANE.fuelCapacity,
    hull: 100,
    boost: BOOST.max,   // afterburner meter, 0..BOOST.max
    boosting: false,    // true while the burner is actually lit this step
    airborne: true,
    stalled: false,
    windPhase: 0,
    touchdownSink: 0,
  };

  function reset(fuel) {
    state.pos.set(0, PLANE.startAltitude, 1450);
    state.heading = 0;
    state.pitch = 0;
    state.roll = 0;
    state.speed = PLANE.startSpeed;
    state.verticalSpeed = 0;
    state.throttle = 0.55;
    state.fuel = fuel;
    state.hull = 100;
    state.boost = BOOST.max;
    state.boosting = false;
    state.airborne = true;
    state.stalled = false;
    state.touchdownSink = 0;
  }

  function onRunway(x, z) {
    return Math.abs(x - RUNWAY.x) < RUNWAY.width / 2 + 4
      && z < RUNWAY.z + 10 && z > RUNWAY.z - RUNWAY.length - 10;
  }

  /** Refill part of the afterburner meter (ring/gate threaded). */
  function rewardBoost() {
    state.boost = Math.min(BOOST.max, state.boost + BOOST.ringReward);
  }

  /**
   * Advance one fixed step. input: {pitch -1..1, roll -1..1, throttleDelta -1..1, boost}.
   * heightAt(x, z) gives terrain height. Returns EVENT_* flags.
   */
  function step(dt, input, heightAt) {
    let events = EVENT_NONE;
    if (!state.airborne) return events;
    state.windPhase += dt;
    // Afterburner: lit only with meter left and fuel in the tanks; drains the
    // meter while lit, refills slowly otherwise. Boosting burns fuel faster.
    state.boosting = Boolean(input.boost) && state.boost > 0 && state.fuel > 0;
    if (state.boosting) {
      state.boost = Math.max(0, state.boost - BOOST.drainPerSec * dt);
    } else {
      state.boost = Math.min(BOOST.max, state.boost + BOOST.regenPerSec * dt);
    }
    // Throttle lever eases toward the pilot's input; fuel burns with power.
    state.throttle = THREE.MathUtils.clamp(state.throttle + input.throttleDelta * PLANE.throttleRate * dt, 0, 1);
    const burn = PLANE.fuelBurnCruise * (0.35 + state.throttle * 1.5)
      * (state.boosting ? BOOST.fuelFactor : 1);
    state.fuel = Math.max(0, state.fuel - burn * dt);
    const power = state.fuel > 0 ? state.throttle : 0;

    // Attitude: pitch and roll chase the stick, heading follows bank.
    const targetPitch = input.pitch * 0.42;
    const targetRoll = input.roll * 0.85;
    state.pitch += (targetPitch - state.pitch) * Math.min(1, dt * 3.4);
    state.roll += (targetRoll - state.roll) * Math.min(1, dt * PLANE.rollRate);
    state.heading -= Math.sin(state.roll) * PLANE.turnRate * dt * (state.speed / PLANE.cruiseSpeed);

    // Speed: thrust minus drag minus climb cost; dive trades height for speed.
    // The afterburner adds thrust and raises the speed ceiling while lit.
    const thrust = power * 46 + (state.boosting ? BOOST.extraThrust : 0);
    const drag = (state.speed - 40) * 0.16;
    const climbCost = Math.sin(state.pitch) * 26;
    const speedCap = state.boosting ? PLANE.maxSpeed * BOOST.speedFactor : PLANE.maxSpeed;
    state.speed = THREE.MathUtils.clamp(state.speed + (thrust - drag - climbCost) * dt, 0, speedCap);
    state.stalled = state.speed < PLANE.minSpeed;
    if (state.stalled) events |= EVENT_STALL;

    // Vertical speed from pitch and lift; a stall drops the nose and the plane.
    const lift = THREE.MathUtils.clamp((state.speed - PLANE.minSpeed) / 90, 0, 1.4);
    state.verticalSpeed = Math.sin(state.pitch) * PLANE.climbRate * lift * 2.1
      - (state.stalled ? 7.5 : 0.6);

    const ground = heightAt(state.pos.x, state.pos.z);
    const agl = state.pos.y - ground;
    // Gusts push harder near the ground and in the canyon.
    const gust = Math.sin(state.windPhase * 0.7) * 1.6 + Math.sin(state.windPhase * 2.3) * 0.7;
    const gustScale = agl < 120 ? 1 : 0.35;

    const ms = state.speed / 3.6;
    state.pos.x += -Math.sin(state.heading) * ms * dt + gust * gustScale * dt * 2.2;
    state.pos.z += -Math.cos(state.heading) * ms * dt;
    state.pos.y += state.verticalSpeed * dt;

    const newGround = heightAt(state.pos.x, state.pos.z);
    const wheelY = newGround + 1.6;
    if (state.pos.y <= wheelY) {
      state.touchdownSink = Math.abs(state.verticalSpeed);
      const aligned = Math.abs(THREE.MathUtils.euclideanModulo(state.heading + Math.PI, Math.PI * 2) - Math.PI) < 0.35
        || Math.abs(THREE.MathUtils.euclideanModulo(state.heading, Math.PI * 2) - Math.PI) < 0.35;
      const gentle = state.touchdownSink <= PLANE.gentleTouchdown;
      const survivable = state.touchdownSink <= PLANE.hardTouchdown && Math.abs(state.roll) < 0.5;
      state.pos.y = wheelY;
      state.airborne = false;
      if (onRunway(state.pos.x, state.pos.z) && aligned && survivable) {
        if (!gentle) { state.hull = Math.max(0, state.hull - 18); events |= EVENT_DAMAGE; }
        events |= EVENT_LANDED;
      } else if (survivable && newGround > 1) {
        state.hull = Math.max(0, state.hull - 42);
        events |= EVENT_LANDED | EVENT_DAMAGE;
      } else {
        state.hull = 0;
        events |= EVENT_CRASHED;
      }
    }
    return events;
  }

  return { state, reset, step, rewardBoost };
}
