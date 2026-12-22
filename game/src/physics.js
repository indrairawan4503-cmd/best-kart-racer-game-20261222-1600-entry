// Canyon Dust Derby — kart physics: arcade velocity model where grip, drifting and
// dust are the stars. Holding Shift through a corner breaks rear grip, charges a meter,
// and releasing fires a drift boost — the fastest way around the canyon.

import { TRACK, TRACK_HALF_WIDTH, CLIFF_LIMIT, SAMPLE_COUNT, nearestSample } from './track.js';
import { speedOf } from './karts.js';

export const BASE_TOP_SPEED = 372;     // world units per second on clean dirt
export const BOOST_TOP_SPEED = 545;
export const OFFTRACK_TOP_SPEED = 205; // soft sand drags hard

// Advance one kart by dt under an input {throttle -1..1, steer -1..1, drift bool}.
// Returns events the caller turns into dust, sound and HUD feedback.
export function stepKart(kart, input, dt, race) {
  const events = { driftReleased: false, hitCliff: false, wasOffTrack: kart.offTrack };

  kart.boostT = Math.max(0, kart.boostT - dt);
  kart.shieldT = Math.max(0, kart.shieldT - dt);
  kart.itemCooldownT = Math.max(0, kart.itemCooldownT - dt);

  const forwardX = Math.cos(kart.angle), forwardY = Math.sin(kart.angle);
  let forwardSpeed = kart.vx * forwardX + kart.vy * forwardY;
  let lateralSpeed = -kart.vx * forwardY + kart.vy * forwardX;

  if (kart.stunT > 0) {
    // Spun out: kart pirouettes, controls dead, speed bleeds away.
    kart.stunT -= dt;
    kart.spinAngle += dt * 11;
    input = { throttle: 0, steer: 0, drift: false };
    kart.drifting = false;
    kart.driftCharge = 0;
  } else {
    kart.spinAngle = 0;
  }

  // --- Drift state -------------------------------------------------------
  const wantDrift = input.drift && Math.abs(input.steer) > 0.25 && forwardSpeed > 190;
  if (wantDrift && !kart.drifting) {
    kart.drifting = true;
    kart.driftDir = Math.sign(input.steer);
    kart.driftCharge = 0;
  }
  if (kart.drifting) {
    if (!input.drift || forwardSpeed < 130) {
      // Release: a well-held drift pays out as boost, a tap does nothing.
      if (kart.driftCharge > 0.45) {
        kart.boostT = Math.max(kart.boostT, 0.55 + kart.driftCharge * 0.95);
        events.driftReleased = true;
      }
      kart.drifting = false;
      kart.driftCharge = 0;
    } else {
      kart.driftCharge = Math.min(1, kart.driftCharge + dt * 0.85);
    }
  }

  // --- Steering ----------------------------------------------------------
  const speedFactor = Math.min(1, Math.abs(forwardSpeed) / 240);
  const steerRate = (kart.drifting ? 3.35 : 2.45) * speedFactor;
  kart.angle += input.steer * steerRate * dt * (forwardSpeed < 0 ? -1 : 1);

  // --- Engine, brakes, drag ----------------------------------------------
  const paceTop = BASE_TOP_SPEED * kart.pace * (race.rubberBandFor ? race.rubberBandFor(kart) : 1);
  let topSpeed = kart.boostT > 0 ? BOOST_TOP_SPEED : paceTop;
  if (kart.offTrack && kart.boostT <= 0) topSpeed = Math.min(topSpeed, OFFTRACK_TOP_SPEED);

  if (input.throttle > 0) {
    const accel = kart.boostT > 0 ? 620 : 470;
    forwardSpeed += accel * input.throttle * dt * Math.max(0.12, 1 - forwardSpeed / (topSpeed * 1.25));
  } else if (input.throttle < 0) {
    forwardSpeed += (forwardSpeed > 30 ? -640 : -260) * dt;  // brake, then reverse
  }
  // Rolling drag pulls speed toward the cap instead of a hard clamp, so boosts decay.
  const drag = kart.offTrack ? 1.55 : 0.32;
  forwardSpeed -= forwardSpeed * drag * dt * (Math.abs(forwardSpeed) > topSpeed ? 2.6 : 0.35);
  forwardSpeed = Math.max(-135, Math.min(BOOST_TOP_SPEED + 40, forwardSpeed));

  // --- Grip: lateral velocity is killed fast normally, slowly in a drift -
  const grip = kart.drifting ? 1.7 : 9.5;
  lateralSpeed *= Math.exp(-grip * dt);
  if (kart.drifting) lateralSpeed += kart.driftDir * 150 * dt;  // tail steps out

  const newForwardX = Math.cos(kart.angle), newForwardY = Math.sin(kart.angle);
  kart.vx = newForwardX * forwardSpeed - newForwardY * lateralSpeed;
  kart.vy = newForwardY * forwardSpeed + newForwardX * lateralSpeed;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.wheelSpin += forwardSpeed * dt * 0.09;

  // --- Track position, progress, cliff walls -----------------------------
  const near = nearestSample(kart.x, kart.y, kart.sampleIndex);
  let delta = near.index - kart.sampleIndex;
  if (delta > SAMPLE_COUNT / 2) delta -= SAMPLE_COUNT;
  if (delta < -SAMPLE_COUNT / 2) delta += SAMPLE_COUNT;
  kart.totalProgress += delta;
  kart.sampleIndex = near.index;
  kart.lateral = near.lateral;
  kart.offTrack = Math.abs(near.lateral) > TRACK_HALF_WIDTH;

  if (Math.abs(near.lateral) > CLIFF_LIMIT) {
    // Cliff wall: push back onto the sand apron and scrub speed with a thud.
    const s = TRACK.samples[near.index];
    const clamped = Math.sign(near.lateral) * CLIFF_LIMIT;
    kart.x = s.x + s.nx * clamped + (kart.x - (s.x + s.nx * near.lateral)) * 0.2;
    kart.y = s.y + s.ny * clamped + (kart.y - (s.y + s.ny * near.lateral)) * 0.2;
    const intoWall = kart.vx * s.nx * Math.sign(near.lateral) + kart.vy * s.ny * Math.sign(near.lateral);
    if (intoWall > 0) {
      kart.vx -= s.nx * Math.sign(near.lateral) * intoWall * 1.35;
      kart.vy -= s.ny * Math.sign(near.lateral) * intoWall * 1.35;
      events.hitCliff = intoWall > 90;
    }
    kart.vx *= 0.72;
    kart.vy *= 0.72;
  }

  return events;
}

// Kart-to-kart contact: circles push apart and trade a little momentum, so bumping a
// rival wide in a corner is a real (if rude) overtaking tool.
export function resolveKartCollisions(karts) {
  const MIN_DIST = 46;
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist === 0 || dist >= MIN_DIST) continue;
      const nx = dx / dist, ny = dy / dist;
      const push = (MIN_DIST - dist) / 2;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      const relative = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (relative < 0) {
        const impulse = -relative * 0.55;
        a.vx -= nx * impulse; a.vy -= ny * impulse;
        b.vx += nx * impulse; b.vy += ny * impulse;
      }
    }
  }
}

// Dust emission rate for a kart: drifting and off-track sand throw the big plumes the
// canyon is famous for; clean dirt only kicks a light trail at speed.
export function dustRateFor(kart) {
  const speed = speedOf(kart);
  if (speed < 60) return 0;
  if (kart.drifting) return 90;
  if (kart.offTrack) return 65;
  if (kart.boostT > 0) return 42;
  return speed > 260 ? 16 : 6;
}
