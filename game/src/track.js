// The circuit: a closed Catmull-Rom spline through TRACK_POINTS, sampled into a dense
// centreline, plus everything that is asked of it — where a point is on the track, how far
// along the lap it is, where the quarter checkpoints sit, and where the scenery goes.
//
// Samples are spaced about 8 world pixels apart, so the nearest sample to a car is never far
// from the car's true nearest point on the centreline.

import { RACE, TRACK_POINTS, WORLD } from './config.js';
import { createRandom, range } from './random.js';

const SAMPLE_SPACING = 8;
/** Catmull-Rom samples per control-point span; more samples, smoother curves. */
const SPLINE_STEPS = 24;

/** One Catmull-Rom point between p1 and p2, with p0 and p3 as neighbours. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Distance from a point to a line segment, and the closest point on it. */
function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy;
  let t = lengthSq === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / lengthSq;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + dx * t;
  const cy = ay + dy * t;
  return { distance: Math.hypot(px - cx, py - cy), x: cx, y: cy, t };
}

/** Normalise an angle to (-PI, PI]. */
export function angleDifference(from, to) {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff <= -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Build the track from the control points. Returns the sampled centreline (one entry per
 * sample, each with x, y, the tangent angle and the distance along the lap), the lap length,
 * the start/finish sample, the three quarter checkpoints, and the scenery placed beside it.
 */
export function createTrack(seed) {
  const points = TRACK_POINTS;
  const count = points.length;
  const raw = [];
  for (let index = 0; index < count; index += 1) {
    const p0 = points[(index - 1 + count) % count];
    const p1 = points[index];
    const p2 = points[(index + 1) % count];
    const p3 = points[(index + 2) % count];
    for (let step = 0; step < SPLINE_STEPS; step += 1) {
      raw.push(catmullRom(p0, p1, p2, p3, step / SPLINE_STEPS));
    }
  }

  // Re-sample the spline at even spacing so "one sample" always means the same distance.
  const samples = [];
  let accumulated = 0;
  let carried = 0;
  for (let index = 0; index < raw.length; index += 1) {
    const a = raw[index];
    const b = raw[(index + 1) % raw.length];
    const segment = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let along = carried;
    while (along + SAMPLE_SPACING <= segment) {
      along += SAMPLE_SPACING;
      const t = along / segment;
      samples.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, s: accumulated + along });
    }
    carried = along - segment;
    accumulated += segment;
  }
  const lapLength = accumulated;
  for (let index = 0; index < samples.length; index += 1) {
    const a = samples[index];
    const b = samples[(index + 1) % samples.length];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
    a.nx = Math.cos(a.angle + Math.PI / 2);
    a.ny = Math.sin(a.angle + Math.PI / 2);
  }

  // The start/finish line sits at the first sample; the checkpoints at the quarter marks.
  const startIndex = 0;
  const checkpoints = [0.25, 0.5, 0.75].map((fraction) => Math.floor(samples.length * fraction));

  // Scenery: trees and tyre stacks scattered clear of the asphalt, fixed by the seed.
  const random = createRandom(seed);
  const decorations = [];
  const half = RACE.trackHalfWidth;
  for (let attempt = 0; attempt < 420 && decorations.length < 90; attempt += 1) {
    const x = range(random, 40, WORLD.width - 40);
    const y = range(random, 40, WORLD.height - 40);
    const nearest = nearestSample(samples, x, y, 0);
    if (nearest.distance < half + 34) continue;
    if (decorations.some((d) => Math.hypot(d.x - x, d.y - y) < 26)) continue;
    const kind = random() < 0.62 ? 'tree' : 'tyres';
    decorations.push({ kind, x, y, size: kind === 'tree' ? range(random, 9, 16) : range(random, 7, 11) });
  }

  return { samples, lapLength, startIndex, checkpoints, decorations };
}

/**
 * The centreline sample nearest to (x, y). The search starts at `hint` (the car's last known
 * sample) and scans a window around it, so a car that cuts across the infield cannot jump its
 * lap progress: the window only ever moves a few samples per step.
 */
export function nearestSample(samples, x, y, hint) {
  const window = 48;
  const total = samples.length;
  let bestIndex = hint;
  let bestDistance = Infinity;
  let bestX = samples[hint].x;
  let bestY = samples[hint].y;
  for (let offset = -window; offset <= window; offset += 1) {
    const index = (hint + offset + total) % total;
    const sample = samples[index];
    const distance = Math.hypot(x - sample.x, y - sample.y);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = index;
      bestX = sample.x;
      bestY = sample.y;
    }
  }
  return { index: bestIndex, distance: bestDistance, x: bestX, y: bestY };
}

/** The centreline point `ahead` pixels along the lap from sample `index` (wraps the lap). */
export function sampleAhead(samples, index, ahead) {
  const step = SAMPLE_SPACING;
  const jump = Math.round(ahead / step);
  const target = (index + jump + samples.length) % samples.length;
  return samples[target];
}

/** Signed distance from the centreline: positive to the left of the driving direction. */
export function lateralOffset(track, x, y, hint) {
  const nearest = nearestSample(track.samples, x, y, hint);
  const sample = track.samples[nearest.index];
  const dx = x - sample.x;
  const dy = y - sample.y;
  return { index: nearest.index, distance: nearest.distance, offset: dx * sample.nx + dy * sample.ny };
}

/** Distance from a point to the centreline, searching the whole loop (used once, at setup). */
export function fullNearestSample(samples, x, y) {
  let best = 0;
  let bestDistance = Infinity;
  for (let index = 0; index < samples.length; index += 1) {
    const distance = Math.hypot(x - samples[index].x, y - samples[index].y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  }
  return { index: best, distance: bestDistance };
}

export { distanceToSegment };
