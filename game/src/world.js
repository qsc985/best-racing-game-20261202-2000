// The race itself: the player's car physics, three AI rivals following the racing line,
// lap and checkpoint rules, the countdown, skid marks, and the race clock. The world advances
// in fixed steps; the renderer only paints what is here.
//
// Lap rule: a lap counts only after the car has passed all three quarter checkpoints in
// order since the last lap. Cutting across the infield skips a checkpoint, so the lap does not
// count and the HUD says so. Progress along the lap is tracked by the nearest centreline
// sample, searched in a small window around the last known sample, so a shortcut cannot jump
// the car forward along the track.

import { CAR, COUNTDOWN_SECONDS, RACE, RIVALS, SKID_LIFE, SKID_POOL, STEP } from './config.js';
import { angleDifference, createTrack, lateralOffset, nearestSample, sampleAhead } from './track.js';

export const EVENT_FINISH = 1;
export const EVENT_LAP = 2;
export const EVENT_CHECKPOINT = 4;
export const EVENT_COUNTDOWN_TICK = 8;
export const EVENT_GO = 16;

/** A car at the start line: grid slots sit behind the line, staggered across the track. */
function gridSpot(track, slot) {
  const behind = 46 + slot * 42;
  const index = (track.samples.length - Math.round(behind / 8) + track.samples.length) % track.samples.length;
  const sample = track.samples[index];
  const across = slot % 2 === 0 ? -20 : 20;
  return {
    x: sample.x + sample.nx * across,
    y: sample.y + sample.ny * across,
    angle: sample.angle,
    sampleIndex: index,
  };
}

function makeCar(colour, name, topSpeed) {
  return {
    colour,
    name,
    topSpeed,
    x: 0,
    y: 0,
    angle: 0,
    speed: 0,
    steer: 0,
    sampleIndex: 0,
    lap: 1,
    lapProgress: 0,
    totalProgress: 0,
    checkpointsPassed: 0,
    /** True once the car has crossed the start line for the first time (starting lap 1). */
    started: false,
    finished: false,
    finishTimeMs: 0,
    skidding: false,
    offTrack: false,
  };
}

/** The world: the track, the cars, the clock and the skid marks. */
export function createWorld(random, seed) {
  const track = createTrack(seed);
  const player = makeCar('#ffb020', 'YOU', CAR.topSpeed);
  const rivals = RIVALS.map((rival) => makeCar(rival.colour, rival.name, rival.topSpeed));
  const cars = [player, ...rivals];

  const state = {
    track,
    player,
    rivals,
    cars,
    phase: 'title',
    countdown: COUNTDOWN_SECONDS,
    countdownShown: COUNTDOWN_SECONDS,
    raceTimeMs: 0,
    lapStartMs: 0,
    currentLapMs: 0,
    lastLapMs: 0,
    bestLapMs: 0,
    totalTimeMs: 0,
    bestTotalMs: 0,
    missedCheckpoint: false,
    position: 4,
    skidMarks: [],
    elapsed: 0,
  };

  function placeOnGrid() {
    // The player starts last, behind the three rivals, so there is someone to chase.
    const order = [rivals[0], rivals[1], rivals[2], player];
    order.forEach((car, slot) => {
      const spot = gridSpot(track, slot);
      car.x = spot.x;
      car.y = spot.y;
      car.angle = spot.angle;
      car.speed = 0;
      car.sampleIndex = spot.sampleIndex;
      car.lap = 1;
      car.lapProgress = 0;
      car.totalProgress = 0;
      car.checkpointsPassed = 0;
      car.started = false;
      car.finished = false;
      car.finishTimeMs = 0;
    });
  }

  function reset() {
    placeOnGrid();
    state.phase = 'title';
    state.countdown = COUNTDOWN_SECONDS;
    state.countdownShown = COUNTDOWN_SECONDS;
    state.raceTimeMs = 0;
    state.lapStartMs = 0;
    state.currentLapMs = 0;
    state.lastLapMs = 0;
    state.bestLapMs = 0;
    state.totalTimeMs = 0;
    state.missedCheckpoint = false;
    state.position = 4;
    state.skidMarks = [];
    state.elapsed = 0;
  }

  function startCountdown() {
    reset();
    state.phase = 'countdown';
  }

  /** Advance a car's lap bookkeeping from its nearest centreline sample. */
  function updateLap(car, events) {
    const nearest = nearestSample(track.samples, car.x, car.y, car.sampleIndex);
    const total = track.samples.length;
    const previousIndex = car.sampleIndex;
    let delta = nearest.index - previousIndex;
    if (delta > total / 2) delta -= total;
    if (delta < -total / 2) delta += total;
    // A jump bigger than a step's travel means the search window slid, not the car: ignore it.
    if (Math.abs(delta) > 6) delta = 0;
    car.sampleIndex = nearest.index;
    car.lapProgress = nearest.index / total;
    const checkpointIndex = Math.floor(nearest.index / (total / 4));
    const nextCheckpoint = car.checkpointsPassed + 1;
    if (checkpointIndex === nextCheckpoint && nextCheckpoint <= 3) {
      car.checkpointsPassed = nextCheckpoint;
      if (car === player) {
        events.value |= EVENT_CHECKPOINT;
        state.missedCheckpoint = false;
      }
    }
    // Crossing the start line. The first crossing only starts lap 1, so it neither counts
    // a lap nor misses one; later crossings count a lap only with all three checkpoints.
    const crossed = previousIndex > total - 8 && car.sampleIndex < 8;
    if (crossed && !car.finished) {
      if (!car.started) {
        car.started = true;
        car.checkpointsPassed = 0;
      } else if (car.checkpointsPassed === 3) {
        car.lap += 1;
        car.checkpointsPassed = 0;
        if (car === player) {
          state.missedCheckpoint = false;
          events.value |= EVENT_LAP;
          state.lastLapMs = state.raceTimeMs - state.lapStartMs;
          if (state.bestLapMs === 0 || state.lastLapMs < state.bestLapMs) state.bestLapMs = state.lastLapMs;
          state.lapStartMs = state.raceTimeMs;
          if (car.lap > RACE.laps) {
            car.finished = true;
            car.finishTimeMs = state.raceTimeMs;
            state.totalTimeMs = state.raceTimeMs;
            state.phase = 'finished';
            events.value |= EVENT_FINISH;
          }
        } else if (car.lap > RACE.laps) {
          car.finished = true;
          car.finishTimeMs = state.raceTimeMs;
        }
      } else if (car === player) {
        state.missedCheckpoint = true;
      }
    }
    car.totalProgress = (car.lap - 1) * track.lapLength + track.samples[nearest.index].s;
    return events;
  }

  /** One physics step for the player's car. */
  function stepPlayer(dt, input) {
    const car = player;
    const steer = input.steer();
    const throttle = input.throttle();
    const brake = input.brake();
    const nearest = lateralOffset(track, car.x, car.y, car.sampleIndex);
    const half = 55;
    car.offTrack = nearest.distance > half - 4;
    const moving = Math.abs(car.speed) > 1;

    if (throttle) car.speed += CAR.accel * dt;
    if (brake) {
      if (car.speed > 5) car.speed -= CAR.brake * dt;
      else car.speed -= CAR.accel * 0.55 * dt;
    }
    // Drag, and a hard cap plus extra drag off the asphalt.
    car.speed -= car.speed * 0.32 * dt;
    if (car.offTrack) {
      car.speed -= car.speed * CAR.offTrackDrag * dt;
      if (car.speed > CAR.offTrackTopSpeed) car.speed = CAR.offTrackTopSpeed;
    }
    if (car.speed > car.topSpeed) car.speed = car.topSpeed;
    if (car.speed < -CAR.reverseMax) car.speed = -CAR.reverseMax;
    if (!throttle && !brake && Math.abs(car.speed) < 4) car.speed = 0;

    // Steering bites harder the faster the car goes, then eases off near top speed so the
    // car stays controllable; it reverses when the car reverses.
    const speedRatio = Math.min(1, Math.abs(car.speed) / CAR.topSpeed);
    const grip = moving ? Math.min(1, Math.abs(car.speed) / 130) * (1 - 0.3 * speedRatio) : 0;
    car.angle += steer * CAR.steerRate * grip * dt * Math.sign(car.speed || 1);
    car.steer = steer;

    // Skid: hard steering at speed, or sliding sideways off the track.
    car.skidding = moving && Math.abs(steer) > 0.55 && Math.abs(car.speed) > 250;
    if (car.skidding || (car.offTrack && Math.abs(car.speed) > 200)) {
      dropSkidMarks(car);
    }

    car.x += Math.cos(car.angle) * car.speed * dt;
    car.y += Math.sin(car.angle) * car.speed * dt;

    // A soft push back toward the centreline when the car strays far off the asphalt, so it
    // never gets lost in the scenery: the track edge slows the car, it does not trap it.
    if (nearest.distance > half + 46) {
      const sample = track.samples[nearest.index];
      const toCentreX = sample.x - car.x;
      const toCentreY = sample.y - car.y;
      const length = Math.hypot(toCentreX, toCentreY) || 1;
      car.x += (toCentreX / length) * 90 * dt;
      car.y += (toCentreY / length) * 90 * dt;
      car.speed *= 1 - 1.4 * dt;
    }
  }

  /** One step for a rival: it follows the racing line at its own target speed. */
  function stepRival(car, dt, offset) {
    if (state.phase !== 'racing' && state.phase !== 'finished') return;
    if (car.finished) {
      car.speed = Math.max(0, car.speed - 220 * dt);
    } else {
      const target = car.topSpeed * (0.94 + 0.06 * Math.sin(state.elapsed * 0.4 + car.name.length));
      car.speed += Math.sign(target - car.speed) * 300 * dt;
      if (car.speed > target) car.speed = target;
    }
    const look = sampleAhead(track.samples, car.sampleIndex, 130);
    const lateral = offset + Math.sin(state.elapsed * 0.23 + car.name.length * 2) * 7;
    const tx = look.x + look.nx * lateral;
    const ty = look.y + look.ny * lateral;
    const wanted = Math.atan2(ty - car.y, tx - car.x);
    car.angle += angleDifference(car.angle, wanted) * Math.min(1, 5.2 * dt);
    car.x += Math.cos(car.angle) * car.speed * dt;
    car.y += Math.sin(car.angle) * car.speed * dt;
  }

  /** Two skid marks, one per rear wheel, fading over SKID_LIFE seconds. */
  function dropSkidMarks(car) {
    const rearX = car.x - Math.cos(car.angle) * (CAR.length / 2);
    const rearY = car.y - Math.sin(car.angle) * (CAR.length / 2);
    const nx = Math.cos(car.angle + Math.PI / 2);
    const ny = Math.sin(car.angle + Math.PI / 2);
    for (const side of [-1, 1]) {
      state.skidMarks.push({
        x: rearX + nx * (CAR.width / 2 - 2) * side,
        y: rearY + ny * (CAR.width / 2 - 2) * side,
        age: 0,
      });
    }
    if (state.skidMarks.length > SKID_POOL) {
      state.skidMarks.splice(0, state.skidMarks.length - SKID_POOL);
    }
  }

  /** Keep the cars from driving through each other: a gentle push apart. */
  function separateCars() {
    for (let a = 0; a < cars.length; a += 1) {
      for (let b = a + 1; b < cars.length; b += 1) {
        const first = cars[a];
        const second = cars[b];
        const dx = second.x - first.x;
        const dy = second.y - first.y;
        const distance = Math.hypot(dx, dy);
        const min = CAR.length * 0.85;
        if (distance > 0.01 && distance < min) {
          const push = (min - distance) / 2;
          const ux = dx / distance;
          const uy = dy / distance;
          first.x -= ux * push;
          first.y -= uy * push;
          second.x += ux * push;
          second.y += uy * push;
          first.speed *= 0.985;
          second.speed *= 0.985;
        }
      }
    }
  }

  function updatePosition() {
    const order = [...cars].sort((a, b) => b.totalProgress - a.totalProgress);
    state.position = order.indexOf(player) + 1;
  }

  /**
   * Advance the world one fixed step. `input` drives the player; during the countdown and
   * after the finish the cars hold still. Returns an event bitmask (see EVENT_* above).
   */
  function step(dt, input) {
    const events = { value: 0 };
    state.elapsed += dt;
    for (const mark of state.skidMarks) mark.age += dt;
    while (state.skidMarks.length > 0 && state.skidMarks[0].age > SKID_LIFE) state.skidMarks.shift();

    if (state.phase === 'countdown') {
      const before = state.countdown;
      state.countdown -= dt;
      const shown = Math.ceil(state.countdown);
      if (shown !== state.countdownShown && shown > 0) {
        state.countdownShown = shown;
        events.value |= EVENT_COUNTDOWN_TICK;
      }
      if (before > 0 && state.countdown <= 0) {
        state.phase = 'racing';
        state.lapStartMs = 0;
        state.raceTimeMs = 0;
        events.value |= EVENT_GO;
      }
      return events.value;
    }

    if (state.phase === 'racing' || state.phase === 'finished') {
      if (state.phase === 'racing') {
        state.raceTimeMs += dt * 1000;
        state.currentLapMs = state.raceTimeMs - state.lapStartMs;
        stepPlayer(dt, input);
      }
      rivals.forEach((rival, index) => stepRival(rival, dt, RIVALS[index].offset));
      separateCars();
      for (const car of cars) updateLap(car, events);
      updatePosition();
      if (state.phase === 'finished') {
        // The rivals keep circulating behind the winner so the finish shot stays alive.
        player.speed = Math.max(0, player.speed - 260 * dt);
        player.x += Math.cos(player.angle) * player.speed * dt;
        player.y += Math.sin(player.angle) * player.speed * dt;
      }
    }
    return events.value;
  }

  reset();
  return { state, track, reset, startCountdown, step };
}
