// Canyon Dust Derby — track geometry: a closed Catmull-Rom loop through a desert canyon,
// sampled into evenly spaced points that physics, AI, items and the minimap all share.

export const TRACK_HALF_WIDTH = 112;   // drivable dirt half-width in world units
export const CLIFF_LIMIT = 196;        // beyond this from the centreline the cliff wall stops you
export const SAMPLE_COUNT = 720;       // centreline samples around the whole lap

// Hand-shaped canyon loop: a fast start straight, a hairpin around a mesa, an S-bend
// between cliff walls, and a long sweeping final corner back to the line.
const CONTROL_POINTS = [
  [-760, -430], [-260, -600], [330, -580], [800, -360], [720, 10],
  [950, 360], [540, 620], [30, 500], [-420, 660], [-860, 400],
  [-660, 20], [-950, -250],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Build the sampled centreline once: position, tangent angle and left normal per sample.
export function buildTrackSamples() {
  const pts = CONTROL_POINTS;
  const n = pts.length;
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let s = 0; s < 80; s++) raw.push(catmullRom(p0, p1, p2, p3, s / 80));
  }
  // Resample evenly by arc length so "samples ahead" means the same distance everywhere.
  const lengths = [0];
  for (let i = 1; i <= raw.length; i++) {
    const a = raw[i - 1], b = raw[i % raw.length];
    lengths.push(lengths[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const totalLength = lengths[lengths.length - 1];
  const samples = [];
  let seg = 1;
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const target = (i / SAMPLE_COUNT) * totalLength;
    while (seg < lengths.length - 1 && lengths[seg] < target) seg++;
    const a = raw[(seg - 1) % raw.length], b = raw[seg % raw.length];
    const span = Math.max(1e-6, lengths[seg] - lengths[seg - 1]);
    const f = (target - lengths[seg - 1]) / span;
    samples.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f });
  }
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const prev = samples[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT];
    const next = samples[(i + 1) % SAMPLE_COUNT];
    const dx = next.x - prev.x, dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    samples[i].angle = Math.atan2(dy, dx);
    samples[i].nx = -dy / len;  // left normal
    samples[i].ny = dx / len;
  }
  return { samples, totalLength, spacing: totalLength / SAMPLE_COUNT };
}

export const TRACK = buildTrackSamples();

// Point on the centreline at a fractional sample index, offset sideways by `lateral`.
export function pointAt(sampleFloat, lateral = 0) {
  const n = SAMPLE_COUNT;
  const wrapped = ((sampleFloat % n) + n) % n;
  const i = Math.floor(wrapped);
  const j = (i + 1) % n;
  const f = wrapped - i;
  const a = TRACK.samples[i], b = TRACK.samples[j];
  const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
  const nx = a.nx + (b.nx - a.nx) * f, ny = a.ny + (b.ny - a.ny) * f;
  let angle = a.angle + shortestAngle(b.angle - a.angle) * f;
  return { x: x + nx * lateral, y: y + ny * lateral, angle, nx, ny };
}

export function shortestAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Nearest centreline sample to a world position, searching a window around the last known
// index so a kart can never "teleport" its progress across the canyon to a parallel straight.
export function nearestSample(x, y, hintIndex) {
  const n = SAMPLE_COUNT;
  let best = hintIndex, bestDist = Infinity;
  for (let off = -70; off <= 70; off++) {
    const i = ((hintIndex + off) % n + n) % n;
    const s = TRACK.samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestDist) { bestDist = d; best = i; }
  }
  const s = TRACK.samples[best];
  const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny;
  return { index: best, distance: Math.sqrt(bestDist), lateral };
}

// Deterministic pseudo-random generator so canyon decoration is identical every load.
export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// Canyon dressing placed once: mesas and cliff rocks outside the walls, cacti and scrub on
// the sand, bones and barrels near the edges. Kept clear of the drivable dirt.
export function buildCanyonDecor() {
  const rand = seededRandom(20261222);
  const decor = [];
  let guard = 0;
  while (decor.length < 340 && guard++ < 6000) {
    const x = -1500 + rand() * 3000;
    const y = -1150 + rand() * 2300;
    let minDist = Infinity;
    for (let i = 0; i < SAMPLE_COUNT; i += 6) {
      const s = TRACK.samples[i];
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < minDist) minDist = d;
    }
    if (minDist < CLIFF_LIMIT + 26) continue;              // never on or beside the track
    const far = minDist > 520;
    const kind = far ? (rand() < 0.55 ? 'mesa' : 'rock')
      : (rand() < 0.42 ? 'cactus' : rand() < 0.72 ? 'rock' : rand() < 0.88 ? 'scrub' : 'bones');
    decor.push({
      kind, x, y,
      size: kind === 'mesa' ? 150 + rand() * 230 : kind === 'rock' ? 22 + rand() * 52 : 16 + rand() * 26,
      rot: rand() * Math.PI * 2,
      shade: rand(),
    });
  }
  decor.sort((a, b) => (a.kind === 'mesa' ? -1 : 1) - (b.kind === 'mesa' ? -1 : 1));
  return decor;
}

// Item box rows: three across the dirt at chosen samples so every racing line can grab one.
export const ITEM_BOX_ROWS = [96, 232, 368, 505, 640];
export function buildItemBoxes() {
  const boxes = [];
  for (const row of ITEM_BOX_ROWS) {
    for (const lateral of [-58, 0, 58]) {
      const p = pointAt(row, lateral);
      boxes.push({ x: p.x, y: p.y, sample: row, lateral, active: true, respawnT: 0, spin: (row + lateral) * 0.01 });
    }
  }
  return boxes;
}
