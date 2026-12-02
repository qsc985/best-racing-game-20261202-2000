// The screenshot scenes behind ?shot=cover|start|race|finish. Each one plays the real rules
// forward from a fresh grid for a fixed number of steps, steered by a simple autopilot that
// aims at a point ahead on the centreline and brakes for sharp corners, so the frame is what
// a short race really looks like and the same seed always gives the same frame.

import { STEP } from './config.js';
import { angleDifference, sampleAhead } from './track.js';
import { EVENT_FINISH } from './world.js';
import { SCREEN_FINISHED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const SAMPLE = STEP;
/** Seconds of racing staged for the cover and mid-race shots. */
const COVER_SECONDS = 19;
const RACE_SECONDS = 8;
/** The finish scene gives the autopilot this long to complete three laps. */
const FINISH_LIMIT_SECONDS = 150;

/** Steering and throttle for a car chasing the centreline point ahead of it. The lookahead
 * grows with speed, so the car holds a smooth line on the straights and still turns in for
 * the hairpins; it only lifts off the throttle for a genuinely sharp corner. */
function autopilot(world, car) {
  const lookahead = 140 + Math.abs(car.speed) * 0.18;
  const target = sampleAhead(world.track.samples, car.sampleIndex, lookahead);
  const wanted = Math.atan2(target.y - car.y, target.x - car.x);
  const turn = angleDifference(car.angle, wanted);
  const steer = Math.max(-1, Math.min(1, turn * 2.2));
  const throttle = Math.abs(turn) < 1.45;
  return { steer: () => steer, throttle: () => throttle, brake: () => !throttle };
}

/**
 * Set `world` to the named scene (cover, start, race or finish; any other name is start) and
 * return the screen to draw over it and the best total time to show.
 */
export function stageShot(name, world) {
  const state = world.state;
  if (name !== 'race' && name !== 'cover' && name !== 'finish') {
    world.reset();
    return { screen: SCREEN_TITLE, best: 0 };
  }
  world.startCountdown();
  // Drive the countdown out, then race with the autopilot at the wheel.
  const limit = name === 'finish' ? FINISH_LIMIT_SECONDS : name === 'cover' ? COVER_SECONDS : RACE_SECONDS;
  let events = 0;
  for (let step = 0; step < limit / SAMPLE; step += 1) {
    const input = state.phase === 'racing' ? autopilot(world, state.player) : { steer: () => 0, throttle: () => false, brake: () => false };
    events = world.step(SAMPLE, input);
    if (events & EVENT_FINISH) break;
  }
  const finished = state.phase === 'finished';
  return { screen: finished ? SCREEN_FINISHED : SCREEN_PLAY, best: finished ? state.totalTimeMs : 0 };
}
