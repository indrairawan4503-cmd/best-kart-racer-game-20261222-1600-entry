// Canyon Dust Derby — race orchestration: grid, countdown, three laps of drift-heavy
// canyon racing against seven AI rivals, items, podium, restart. Also stages the
// deterministic ?shot=cover|grid|item|finish scenes and exposes window.__kart for tests.

import { SAMPLE_COUNT, pointAt, buildCanyonDecor, buildItemBoxes } from './track.js';
import { KART_ROSTER, createKart, lapOf, speedOf } from './karts.js';
import { stepKart, resolveKartCollisions, dustRateFor } from './physics.js';
import { aiInput, rubberBandFactor, aiWantsToUseItem } from './ai.js';
import { updateItems, useItem } from './items.js';
import { drawWorld } from './render.js';
import { drawHud, drawCountdown, drawTitle, drawPodium, VIEW_W, VIEW_H } from './hud.js';
import { installInput, playerInput, consumeItemPress, consumeConfirm } from './input.js';
import { initAudio, updateEngine, sfx, setMuted, isMuted } from './audio.js';

const TOTAL_LAPS = 3;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const race = {
  state: 'title',            // title | countdown | race | finish
  karts: [],
  player: null,
  itemBoxes: [],
  slicks: [],
  hawks: [],
  particles: [],
  confetti: [],
  decor: buildCanyonDecor(),
  totalLaps: TOTAL_LAPS,
  raceTime: 0,
  countdownT: 0,
  lastCountdownBeep: 99,
  banner: '',
  bannerT: 0,
  finalLapFlashT: 0,
  devilFlashT: 0,
  finishDelayT: 0,
  autopilot: false,
  timeScale: 1,
  shotMode: null,
  standings() {
    return [...this.karts].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });
  },
  rankOf(kart) { return this.standings().indexOf(kart) + 1; },
  lapOfPlayer() { return lapOf(this.player, SAMPLE_COUNT, TOTAL_LAPS); },
  rubberBandFor(kart) { return rubberBandFactor(kart, this.player); },
  bestLapTime() {
    const laps = this.player.lapTimes;
    return laps.length ? Math.min(...laps) : this.raceTime;
  },
  spawnBurst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 190;
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        r: 4 + Math.random() * 8, age: 0, life: 0.45 + Math.random() * 0.5,
        color, alpha: 0.85, drag: 2.2,
      });
    }
  },
};

const camera = { x: 0, y: 0, scale: 1 };

// Grid order: rivals fill the front rows, the player starts 5th with work to do.
const GRID_ORDER = [1, 2, 3, 4, 0, 5, 6, 7];

function placeKart(kart, sampleFloat, lateral, totalProgress) {
  const p = pointAt(sampleFloat, lateral);
  kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
  kart.vx = 0; kart.vy = 0;
  kart.sampleIndex = ((Math.round(sampleFloat) % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
  kart.totalProgress = totalProgress;
  kart.lateral = lateral;
}

function resetRace() {
  race.karts = KART_ROSTER.map((entry, i) => createKart(entry, i));
  race.player = race.karts[0];
  GRID_ORDER.forEach((rosterIndex, slot) => {
    const row = Math.floor(slot / 2);
    const lateral = slot % 2 === 0 ? -50 : 50;
    const sample = -16 - row * 14;
    placeKart(race.karts[rosterIndex], sample, lateral, sample);
  });
  race.itemBoxes = buildItemBoxes();
  race.slicks = [];
  race.hawks = [];
  race.particles = [];
  race.confetti = [];
  race.raceTime = 0;
  race.banner = '';
  race.bannerT = 0;
  race.finalLapFlashT = 0;
  race.devilFlashT = 0;
  race.finishDelayT = 0;
  snapCameraToPlayer();
}

function snapCameraToPlayer() {
  camera.x = race.player.x;
  camera.y = race.player.y;
  camera.scale = 1;
}

function startCountdown() {
  resetRace();
  race.state = 'countdown';
  race.countdownT = 3.6;
  race.lastCountdownBeep = 99;
}

function showBanner(text) {
  race.banner = text;
  race.bannerT = 2.1;
}

// Dust plume emission, the visual signature of the derby.
function emitDust(kart, dt) {
  kart.dustT += dustRateFor(kart) * dt;
  while (kart.dustT >= 1) {
    kart.dustT -= 1;
    const backX = kart.x - Math.cos(kart.angle) * 24 + (Math.random() - 0.5) * 22;
    const backY = kart.y - Math.sin(kart.angle) * 24 + (Math.random() - 0.5) * 22;
    race.particles.push({
      x: backX, y: backY,
      vx: -kart.vx * 0.22 + (Math.random() - 0.5) * 46,
      vy: -kart.vy * 0.22 + (Math.random() - 0.5) * 46 - 12,
      r: kart.drifting ? 14 + Math.random() * 16 : 8 + Math.random() * 10,
      age: 0, life: 0.8 + Math.random() * 0.9,
      color: kart.offTrack ? '#f7e3bc' : '#f2d8ae',
      alpha: kart.drifting ? 0.8 : 0.45,
      drag: 1.4,
    });
  }
  if (race.particles.length > 900) race.particles.splice(0, race.particles.length - 900);
}

function updateParticles(dt) {
  for (const p of race.particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.exp(-p.drag * dt);
    p.vy *= Math.exp(-p.drag * dt);
  }
  race.particles = race.particles.filter((p) => p.age < p.life);
  for (const c of race.confetti) {
    c.y += c.vy * dt;
    c.x += Math.sin(c.y * 0.02 + c.phase) * 60 * dt;
    c.rot += c.spin * dt;
    if (c.y > VIEW_H + 20) c.y = -20;
  }
}

function spawnConfetti() {
  const colors = ['#e63b2e', '#f5c518', '#12b5a5', '#f28c28', '#7c3aed', '#fff3d6'];
  race.confetti = Array.from({ length: 130 }, (_, i) => ({
    x: Math.random() * VIEW_W,
    y: -Math.random() * VIEW_H,
    vy: 90 + Math.random() * 130,
    rot: Math.random() * Math.PI,
    spin: (Math.random() - 0.5) * 7,
    phase: Math.random() * 9,
    color: colors[i % colors.length],
    w: 7 + Math.random() * 7,
    h: 4 + Math.random() * 5,
  }));
}

function finishRace() {
  race.state = 'finish';
  // Project times for karts still running so the classification is complete.
  for (const kart of race.karts) {
    if (!kart.finished) {
      const remaining = Math.max(0, TOTAL_LAPS * SAMPLE_COUNT - kart.totalProgress);
      kart.finishTime = race.raceTime + remaining / 46;   // ~samples per second at pace
      kart.finished = true;
    }
  }
  spawnConfetti();
  sfx.finish(race.rankOf(race.player) === 1);
}

function updateRace(dt) {
  race.raceTime += dt;
  const playerLapBefore = race.lapOfPlayer();
  const itemPressed = consumeItemPress();

  for (const kart of race.karts) {
    let input;
    if (kart.isPlayer && !race.autopilot) {
      input = playerInput();
      if (itemPressed && kart.item) {
        const banner = useItem(kart, race);
        if (banner) { showBanner(banner); sfx.useItem(); if (kart.boostT > 0) sfx.boost(); }
      }
    } else {
      input = aiInput(kart, race, dt);
      if (aiWantsToUseItem(kart, race)) useItem(kart, race);
    }
    const driftChargeBefore = kart.driftCharge;
    const events = stepKart(kart, input, dt, race);
    if (kart.isPlayer) {
      if (events.driftReleased) { showBanner('DRIFT BOOST!'); sfx.boost(); }
      if (driftChargeBefore <= 0.45 && kart.driftCharge > 0.45) sfx.driftReady();
      if (events.hitCliff) sfx.cliffThud();
    }
    emitDust(kart, dt);

    // Lap bookkeeping and finish detection from unwrapped progress.
    const lapMark = Math.floor(kart.totalProgress / SAMPLE_COUNT);
    if (lapMark > kart.lastLapMark && kart.totalProgress > 0) {
      kart.lastLapMark = lapMark;
      if (kart.isPlayer && lapMark >= 1 && lapMark < TOTAL_LAPS) {
        kart.lapTimes.push(race.raceTime - (kart.lapTimes.reduce((a, b) => a + b, 0)));
        if (lapMark === TOTAL_LAPS - 1) { race.finalLapFlashT = 2.4; sfx.lap(); }
        else { showBanner(`LAP ${lapMark + 1}`); sfx.lap(); }
      }
    }
    if (!kart.finished && kart.totalProgress >= TOTAL_LAPS * SAMPLE_COUNT) {
      kart.finished = true;
      kart.finishTime = race.raceTime;
      if (kart.isPlayer) race.finishDelayT = 1.4;
    }
  }

  resolveKartCollisions(race.karts);
  updateItems(race, dt,
    (kart) => { if (kart.isPlayer) sfx.pickup(); },
    (kart, result) => {
      if (kart.isPlayer) { if (result === 'blocked') { showBanner('SHIELD BLOCKED IT!'); sfx.shieldPop(); } else sfx.hit(); }
    });

  if (race.finishDelayT > 0) {
    race.finishDelayT -= dt;
    if (race.finishDelayT <= 0) finishRace();
  }
  const playerLapAfter = race.lapOfPlayer();
  if (playerLapAfter !== playerLapBefore && playerLapAfter === TOTAL_LAPS) race.finalLapFlashT = 2.4;
}

function updateCountdown(dt) {
  race.countdownT -= dt;
  const beep = Math.ceil(race.countdownT - 0.6);
  if (beep !== race.lastCountdownBeep && beep >= 0 && beep <= 3) {
    race.lastCountdownBeep = beep;
    sfx.countdownBeep(beep === 0);
  }
  // Engines rev on the grid: dust puffs behind every kart.
  for (const kart of race.karts) {
    if (Math.random() < dt * 9) {
      race.particles.push({
        x: kart.x - Math.cos(kart.angle) * 26, y: kart.y - Math.sin(kart.angle) * 26,
        vx: -Math.cos(kart.angle) * 40, vy: -Math.sin(kart.angle) * 40,
        r: 6 + Math.random() * 7, age: 0, life: 0.6, color: '#d9a066', alpha: 0.4, drag: 1.6,
      });
    }
  }
  if (race.countdownT <= 0) {
    race.state = 'race';
    showBanner('GO!');
  }
}

function updateCamera(dt) {
  const p = race.player;
  const lookX = p.x + p.vx * 0.34;
  const lookY = p.y + p.vy * 0.34;
  const ease = 1 - Math.exp(-4.2 * dt);
  camera.x += (lookX - camera.x) * ease;
  camera.y += (lookY - camera.y) * ease;
  const targetScale = p.boostT > 0 ? 0.88 : 0.99;
  camera.scale += (targetScale - camera.scale) * (1 - Math.exp(-2.4 * dt));
}

// --- Deterministic screenshot staging --------------------------------------
// Each ?shot= scene freezes the karts mid-action (dust still billows) so screenshots
// are identical on every load and show the race exactly as a judge should see it.

function stageKart(kart, sample, lateral, total, speed, angleOffset = 0) {
  placeKart(kart, sample, lateral, total);
  kart.angle += angleOffset;
  kart.vx = Math.cos(pointAt(sample).angle) * speed;
  kart.vy = Math.sin(pointAt(sample).angle) * speed;
}

function stageShot(shot) {
  resetRace();
  race.shotMode = shot;
  const N = SAMPLE_COUNT;
  const byName = Object.fromEntries(race.karts.map((k) => [k.name, k]));

  if (shot === 'grid') {
    race.state = 'countdown';
    race.countdownT = 3.55;
    const mid = pointAt(-34, 0);
    camera.x = mid.x; camera.y = mid.y; camera.scale = 0.94;
    return;
  }
  if (shot === 'finish') {
    race.state = 'finish';
    race.raceTime = 96.4;
    const order = ['YOU', 'ROSA', 'PEPPER', 'DUSTY', 'COYOTE', 'MARIGOLD', 'SLATE', 'JUNIPER'];
    order.forEach((name, i) => {
      const kart = byName[name];
      kart.finished = true;
      kart.finishTime = 96.4 + i * 1.7;
      kart.totalProgress = TOTAL_LAPS * N - i * 12;
      placeKart(kart, 6 - i * 8, (i % 2 ? 48 : -48), kart.totalProgress);
    });
    race.player.lapTimes = [33.2, 31.8, 31.4];
    spawnConfetti();
    return;
  }
  // cover & item: mid-race pack action on lap 2.
  race.state = 'race';
  race.raceTime = shot === 'cover' ? 84.6 : 71.2;
  const base = N;   // one full lap banked
  if (shot === 'cover') {
    stageKart(byName.ROSA, 246, -34, base + 246, 338);
    stageKart(byName.PEPPER, 231, 44, base + 231, 330);
    stageKart(race.player, 216, -6, base + 216, 344, 0.52);   // mid-drift, tail out
    race.player.drifting = true;
    race.player.driftDir = 1;
    race.player.driftCharge = 0.82;
    race.player.item = 'shield';
    stageKart(byName.DUSTY, 201, -52, base + 201, 326);
    stageKart(byName.COYOTE, 187, 38, base + 187, 318);
    stageKart(byName.MARIGOLD, 173, -30, base + 173, 310);
    stageKart(byName.SLATE, 160, 52, base + 160, 302);
    stageKart(byName.JUNIPER, 147, -44, base + 147, 296);
    byName.COYOTE.item = 'slick';
    // An oil slick already dropped ahead of the pack.
    const slickAt = pointAt(238, 58);
    race.slicks.push({ x: slickAt.x, y: slickAt.y, r: 30, owner: byName.PEPPER, age: 3, lateralHint: 58 });
  } else {   // item
    stageKart(byName.ROSA, 392, -28, base + 392, 336);
    stageKart(race.player, 362, 10, base + 362, 470);
    race.player.boostT = 1.4;
    race.player.item = 'devil';
    stageKart(byName.PEPPER, 344, -48, base + 344, 322);
    stageKart(byName.DUSTY, 330, 42, base + 330, 316);
    stageKart(byName.COYOTE, 316, -36, base + 316, 308);
    stageKart(byName.MARIGOLD, 303, 50, base + 303, 300);
    stageKart(byName.SLATE, 290, -52, base + 290, 294);
    stageKart(byName.JUNIPER, 278, 30, base + 278, 288);
    byName.PEPPER.shieldT = 6;
    // Homing hawk already airborne, diving on Rosa.
    const hawkAt = pointAt(378, 6);
    race.hawks.push({
      x: hawkAt.x, y: hawkAt.y, angle: pointAt(378).angle, speed: 560,
      target: byName.ROSA, owner: race.player, age: 1, flap: 2.2,
    });
    showBanner('TURBO CHILI!');
    race.bannerT = 1.9;
  }
  // Pre-fill dust plumes so the frozen frame still billows.
  for (let i = 0; i < 46; i++) {
    for (const kart of race.karts) emitDust(kart, 1 / 30);
    updateParticles(1 / 30);
  }
  snapCameraToPlayer();
  camera.scale = 0.97;
}

// --- Main loop ---------------------------------------------------------------

let lastTimestamp = performance.now();
let timeNow = 0;

function frame(timestamp) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  timeNow += dt;
  dt *= race.timeScale;

  race.bannerT = Math.max(0, race.bannerT - dt);
  race.finalLapFlashT = Math.max(0, race.finalLapFlashT - dt);
  race.devilFlashT = Math.max(0, race.devilFlashT - dt);

  if (race.shotMode && race.shotMode !== 'finish') {
    // Frozen staging: dust keeps billowing, crates keep spinning, karts hold pose.
    for (const kart of race.karts) { emitDust(kart, dt); kart.wheelSpin += dt * 22; }
    for (const box of race.itemBoxes) box.spin += dt * 2.4;
    updateParticles(dt);
  } else if (race.state === 'countdown') {
    updateCountdown(dt);
    updateParticles(dt);
    updateCamera(dt);
  } else if (race.state === 'race') {
    // Sub-step so fast karts never tunnel through rivals or crates.
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    for (let i = 0; i < steps; i++) updateRace(dt / steps);
    updateParticles(dt);
    updateCamera(dt);
  } else {
    updateParticles(dt);
    if (consumeConfirm()) startCountdown();
  }

  if (race.state === 'title' && consumeConfirm()) startCountdown();

  // --- Draw ---
  drawWorld(ctx, race, camera, VIEW_W, VIEW_H, timeNow);
  if (race.devilFlashT > 0) {
    ctx.fillStyle = `rgba(232,195,154,${race.devilFlashT * 0.4})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  if (race.state === 'race' || race.state === 'countdown') drawHud(ctx, race, timeNow);
  if (race.state === 'countdown') drawCountdown(ctx, race);
  if (race.state === 'title') drawTitle(ctx, timeNow);
  if (race.state === 'finish') {
    drawPodium(ctx, race, timeNow);
    for (const c of race.confetti) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }
  }

  updateEngine(
    Math.min(1, speedOf(race.player) / 500),
    race.player.boostT > 0,
    race.state === 'race' || race.state === 'countdown',
  );
}

// --- Boot --------------------------------------------------------------------

installInput(canvas, {
  onAnyGesture: () => initAudio(),
  onMute: () => setMuted(!isMuted()),
  onRestart: () => { if (!race.shotMode) startCountdown(); },
});

const shot = new URLSearchParams(location.search).get('shot');
if (shot && ['cover', 'grid', 'item', 'finish'].includes(shot)) {
  stageShot(shot);
} else {
  resetRace();
  race.state = 'title';
  const mid = pointAt(-30, 0);
  camera.x = mid.x; camera.y = mid.y; camera.scale = 0.94;
}
requestAnimationFrame(frame);

// Test/automation surface: inspect state, start a race, hand the player kart to the AI.
window.__kart = {
  race,
  get state() { return race.state; },
  get lap() { return race.lapOfPlayer(); },
  get position() { return race.rankOf(race.player); },
  get raceTime() { return race.raceTime; },
  get playerFinished() { return race.player.finished; },
  get standings() { return race.standings().map((k) => k.name); },
  start() { race.shotMode = null; startCountdown(); },
  setAutopilot(value) { race.autopilot = !!value; },
  setTimeScale(value) { race.timeScale = value; },
};
