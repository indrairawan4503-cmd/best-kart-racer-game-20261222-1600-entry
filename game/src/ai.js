// Canyon Dust Derby — rival AI: each kart chases a look-ahead point on the racing line,
// brakes for hairpins, drifts the long corners, dodges oil, uses items, and rubber-bands
// gently so first place is earnable but never gifted.

import { pointAt, shortestAngle, TRACK_HALF_WIDTH } from './track.js';
import { speedOf } from './karts.js';

// How sharply the track bends ahead of a sample, used to pick braking points.
function curvatureAhead(sampleIndex) {
  const here = pointAt(sampleIndex).angle;
  const ahead = pointAt(sampleIndex + 34).angle;
  return Math.abs(shortestAngle(ahead - here));
}

// Produce a driving input for an AI kart (or the player under autopilot).
export function aiInput(kart, race, dt) {
  // Wander the preferred line so rivals don't run in single file.
  kart.aiWanderT -= dt;
  if (kart.aiWanderT <= 0) {
    kart.aiWanderT = 2.2 + Math.random() * 3.2;
    kart.aiLineOffset = (Math.random() * 2 - 1) * (TRACK_HALF_WIDTH - 42);
  }

  const speed = speedOf(kart);
  const lookAhead = 16 + speed * 0.085;             // samples ahead to aim at
  let targetLateral = kart.aiLineOffset;

  // Steer around oil slicks sitting on the line.
  for (const slick of race.slicks) {
    const dx = slick.x - kart.x, dy = slick.y - kart.y;
    const aheadDist = dx * Math.cos(kart.angle) + dy * Math.sin(kart.angle);
    if (aheadDist > 0 && aheadDist < 190 && Math.hypot(dx, dy) < 200) {
      targetLateral += (kart.lateral >= slick.lateralHint ? 62 : -62);
    }
  }
  // Nudge away from a kart directly alongside to avoid grinding.
  for (const other of race.karts) {
    if (other === kart) continue;
    const dx = other.x - kart.x, dy = other.y - kart.y;
    if (Math.hypot(dx, dy) < 74) targetLateral += (kart.lateral >= other.lateral ? 34 : -34) * kart.aggression;
  }
  targetLateral = Math.max(-(TRACK_HALF_WIDTH - 26), Math.min(TRACK_HALF_WIDTH - 26, targetLateral));

  const target = pointAt(kart.sampleIndex + lookAhead, targetLateral);
  const desiredAngle = Math.atan2(target.y - kart.y, target.x - kart.x);
  const angleError = shortestAngle(desiredAngle - kart.angle);
  const steer = Math.max(-1, Math.min(1, angleError * 2.6));

  // Brake (or lift) when the canyon bends hard and we're carrying too much speed.
  const bend = curvatureAhead(kart.sampleIndex + 6);
  const cornerSpeed = 372 - Math.min(185, bend * 235) * (1.06 - kart.pace * 0.12);
  let throttle = 1;
  if (speed > cornerSpeed + 46) throttle = -0.55;
  else if (speed > cornerSpeed) throttle = 0.15;
  if (Math.abs(angleError) > 1.15 && speed < 90) throttle = 0.7;  // recover from a spin

  // Drift the sweeping corners: hold Shift while the bend is long, release for boost.
  const drift = bend > 0.34 && bend < 1.05 && speed > 235 && Math.abs(steer) > 0.42;

  return { throttle, steer, drift };
}

// Gentle rubber-banding relative to the player: rivals far behind gain a few percent,
// rivals far ahead ease off a touch. The player's own factor is always 1.
export function rubberBandFactor(kart, player) {
  if (kart.isPlayer) return 1;
  const gapSamples = player.totalProgress - kart.totalProgress;  // >0 means AI behind
  const factor = 1 + Math.max(-0.045, Math.min(0.075, gapSamples * 0.00042));
  return factor;
}

// Decide whether an AI kart fires its held item this tick. Aggressive rivals shoot
// homing hawks and dust devils sooner; everyone saves shields for when it matters.
export function aiWantsToUseItem(kart, race) {
  if (!kart.item || kart.itemCooldownT > 0 || kart.stunT > 0) return false;
  const rank = race.rankOf(kart);
  switch (kart.item) {
    case 'boost': return curvatureAhead(kart.sampleIndex) < 0.4 && Math.random() < 0.05;
    case 'shield': return Math.random() < 0.012;
    case 'slick': return rank <= 4 && Math.random() < 0.03;
    case 'hawk': return rank > 1 && Math.random() < 0.02 + kart.aggression * 0.035;
    case 'devil': return rank >= 4 && Math.random() < 0.016 + kart.aggression * 0.02;
    default: return false;
  }
}
