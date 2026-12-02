// Neon Apex: Midnight Circuit — every tuning number, colour and track point in one place.
// The world is a fixed 1280x720 logical area; the renderer scales it to the window, so no rule
// below depends on the screen size.

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Logical playfield size. The whole circuit fits inside it, so one screenshot shows it all. */
export const WORLD = { width: 1280, height: 720 };

/** How many laps make a race, and the track's half-width in world pixels. */
export const RACE = { laps: 3, trackHalfWidth: 55 };

/** Control points of the closed circuit, in order. Catmull-Rom smoothing turns them into the
 * centreline; the loop runs clockwise starting at the bottom-left hairpin. */
export const TRACK_POINTS = [
  [180, 310], [250, 190], [450, 135], [700, 125], [940, 150], [1085, 255],
  [1075, 415], [1000, 505], [950, 595], [770, 620], [520, 605], [310, 560], [175, 450],
];

/** Player car tuning: acceleration, braking, top speed and how sharply it turns. */
export const CAR = {
  length: 34,
  width: 18,
  accel: 310,
  brake: 560,
  reverseMax: 150,
  topSpeed: 430,
  /** Steering rate in radians per second at full lock and moderate speed. */
  steerRate: 2.7,
  /** Off the asphalt the car is dragged down hard and capped well below top speed. */
  offTrackDrag: 1.7,
  offTrackTopSpeed: 175,
};

/** The three AI rivals: their colour, how fast they aim to go and their racing-line offset. */
export const RIVALS = [
  { name: 'VEX', colour: '#ff4d6d', topSpeed: 382, offset: -18 },
  { name: 'ORION', colour: '#b388ff', topSpeed: 368, offset: 16 },
  { name: 'JUNO', colour: '#4dd0e1', topSpeed: 352, offset: 2 },
];

/** Seconds of countdown before the lights go out. */
export const COUNTDOWN_SECONDS = 3;

/** A skid mark lives this long before it fades out completely. */
export const SKID_LIFE = 4;

/** How many skid-mark points are kept; the pool is allocated once, at boot. */
export const SKID_POOL = 900;

export const PALETTE = {
  ground: '#0b1020',
  groundPatch: '#0e1526',
  asphalt: '#232838',
  asphaltEdge: '#2e3550',
  kerbRed: '#ff3b5c',
  kerbWhite: '#f5f7fa',
  centreDash: '#8f9bb8',
  startLine: '#f5f7fa',
  neonCyan: '#22e6ff',
  neonPink: '#ff2e88',
  neonAmber: '#ffb020',
  grassGlow: '#12351f',
  tree: '#1d5c33',
  treeDark: '#14401f',
  tyre: '#151a26',
  tyreRing: '#3a4157',
  hudPanel: 'rgba(8, 12, 24, 0.72)',
  hudText: '#f2f6ff',
  hudMuted: '#9aa7c7',
  hudGood: '#3dff9e',
  hudWarn: '#ffb020',
  playerCar: '#ffb020',
  playerCarDark: '#c47f00',
  titleGlow: '#22e6ff',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best total race time is kept between visits (this browser only). */
export const BEST_KEY = 'neon-apex.best-total-ms';
