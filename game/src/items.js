// Canyon Dust Derby — items: glowing teal crates on the dirt grant one of five original
// pickups. Turbo Chili, Cactus Shield, Oil Slick, Homing Hawk and the Dust Devil can all
// flip a race in the last corner, which is exactly what they are for.

export const ITEM_DEFS = {
  boost:  { label: 'TURBO CHILI',  short: 'CHILI',  color: '#e63b2e', glyph: '🌶' },
  shield: { label: 'CACTUS SHIELD', short: 'SHIELD', color: '#2e933c', glyph: '🌵' },
  slick:  { label: 'OIL SLICK',    short: 'SLICK',  color: '#3e5c76', glyph: '🛢' },
  hawk:   { label: 'HOMING HAWK',  short: 'HAWK',   color: '#f28c28', glyph: '🦅' },
  devil:  { label: 'DUST DEVIL',   short: 'DEVIL',  color: '#b08968', glyph: '🌪' },
};
const ITEM_IDS = Object.keys(ITEM_DEFS);

// Position-weighted roulette: leaders get defensive tools, the back of the pack gets
// the race-flippers, so comebacks stay possible without punishing good driving.
export function rollItem(rank, fieldSize) {
  const backness = (rank - 1) / Math.max(1, fieldSize - 1);   // 0 leader, 1 last
  const weights = {
    boost: 26,
    shield: 24 - backness * 8,
    slick: 22 - backness * 6,
    hawk: 14 + backness * 20,
    devil: 3 + backness * 17,
  };
  let total = 0;
  for (const id of ITEM_IDS) total += weights[id];
  let roll = Math.random() * total;
  for (const id of ITEM_IDS) {
    roll -= weights[id];
    if (roll <= 0) return id;
  }
  return 'boost';
}

// Fire a kart's held item into the race. Returns a banner string for the HUD (player only
// shows it) or null. Mutates race.slicks / race.hawks and kart timers.
export function useItem(kart, race) {
  if (!kart.item || kart.stunT > 0) return null;
  const id = kart.item;
  kart.item = null;
  kart.itemCooldownT = 0.6;
  const backX = kart.x - Math.cos(kart.angle) * 44;
  const backY = kart.y - Math.sin(kart.angle) * 44;

  switch (id) {
    case 'boost':
      kart.boostT = Math.max(kart.boostT, 1.7);
      break;
    case 'shield':
      kart.shieldT = Math.max(kart.shieldT, 9);
      break;
    case 'slick':
      race.slicks.push({ x: backX, y: backY, r: 30, owner: kart, age: 0, lateralHint: kart.lateral });
      break;
    case 'hawk': {
      // The hawk hunts the kart one place ahead of the shooter.
      const sorted = race.standings();
      const myRank = sorted.indexOf(kart);
      const target = myRank > 0 ? sorted[myRank - 1] : sorted[sorted.length - 1];
      race.hawks.push({
        x: kart.x + Math.cos(kart.angle) * 40,
        y: kart.y + Math.sin(kart.angle) * 40,
        angle: kart.angle, speed: 430, target, owner: kart, age: 0, flap: Math.random() * 9,
      });
      break;
    }
    case 'devil':
      // A dust devil tears down the canyon: everyone else spins unless shielded.
      for (const other of race.karts) {
        if (other === kart || other.finished) continue;
        applyHit(other, race, 1.15);
      }
      race.devilFlashT = 0.9;
      break;
  }
  return ITEM_DEFS[id].label + '!';
}

// A hit spins the victim out — unless a cactus shield eats it, popping with a flash.
export function applyHit(victim, race, stunSeconds) {
  if (victim.shieldT > 0) {
    victim.shieldT = 0;
    race.spawnBurst(victim.x, victim.y, '#40e0d0', 16);
    return 'blocked';
  }
  victim.stunT = Math.max(victim.stunT, stunSeconds);
  victim.boostT = 0;
  race.spawnBurst(victim.x, victim.y, '#e8c39a', 20);
  return 'hit';
}

// Per-tick item world updates: crate respawns, pickups, slicks, hawks.
export function updateItems(race, dt, onPickup, onHit) {
  for (const box of race.itemBoxes) {
    if (!box.active) {
      box.respawnT -= dt;
      if (box.respawnT <= 0) box.active = true;
    }
    box.spin += dt * 2.4;
  }

  for (const kart of race.karts) {
    if (kart.finished) continue;
    // Crate pickup: only when hands are empty.
    if (!kart.item) {
      for (const box of race.itemBoxes) {
        if (!box.active) continue;
        if (Math.hypot(box.x - kart.x, box.y - kart.y) < 42) {
          box.active = false;
          box.respawnT = 6;
          kart.item = rollItem(race.rankOf(kart), race.karts.length);
          race.spawnBurst(box.x, box.y, '#40e0d0', 14);
          if (onPickup) onPickup(kart);
          break;
        }
      }
    }
    // Oil slicks: the owner is immune for the first second after dropping.
    for (const slick of race.slicks) {
      if (slick.owner === kart && slick.age < 1) continue;
      if (kart.stunT > 0) continue;
      if (Math.hypot(slick.x - kart.x, slick.y - kart.y) < slick.r + 14) {
        slick.dead = true;
        const result = applyHit(kart, race, 1.5);
        if (onHit) onHit(kart, result, 'slick');
      }
    }
  }
  race.slicks = race.slicks.filter((s) => !s.dead && (s.age += dt) < 26);

  // Homing hawks steer toward their target and dive on contact.
  for (const hawk of race.hawks) {
    hawk.age += dt;
    hawk.flap += dt * 16;
    const t = hawk.target;
    if (t && !t.finished) {
      const desired = Math.atan2(t.y - hawk.y, t.x - hawk.x);
      let diff = desired - hawk.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      hawk.angle += Math.max(-2.9 * dt, Math.min(2.9 * dt, diff));
      hawk.speed = Math.min(640, hawk.speed + 260 * dt);
      if (Math.hypot(t.x - hawk.x, t.y - hawk.y) < 40) {
        hawk.dead = true;
        const result = applyHit(t, race, 1.7);
        if (onHit) onHit(t, result, 'hawk');
      }
    }
    hawk.x += Math.cos(hawk.angle) * hawk.speed * dt;
    hawk.y += Math.sin(hawk.angle) * hawk.speed * dt;
    if (hawk.age > 9) hawk.dead = true;
  }
  race.hawks = race.hawks.filter((h) => !h.dead);
}

// --- Drawing ---------------------------------------------------------------

// A glowing teal crate with a question mark, bobbing and spinning over the dirt.
export function drawItemBox(ctx, box, timeNow) {
  if (!box.active) return;
  const bob = Math.sin(timeNow * 3.2 + box.spin) * 4;
  ctx.save();
  ctx.translate(box.x, box.y + bob);
  ctx.fillStyle = 'rgba(70,32,10,0.30)';
  ctx.beginPath();
  ctx.ellipse(3, 16 - bob, 20, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  const squash = 0.82 + Math.abs(Math.sin(box.spin)) * 0.18;
  ctx.scale(squash, 1);
  const grad = ctx.createLinearGradient(0, -22, 0, 22);
  grad.addColorStop(0, '#7ff5e8');
  grad.addColorStop(0.55, '#12b5a5');
  grad.addColorStop(1, '#07756c');
  ctx.fillStyle = grad;
  ctx.strokeStyle = '#eafffb';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-21, -21, 42, 42, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 30px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 2);
  ctx.restore();
}

export function drawSlick(ctx, slick, timeNow) {
  ctx.save();
  ctx.translate(slick.x, slick.y);
  ctx.fillStyle = 'rgba(24,20,28,0.88)';
  ctx.beginPath();
  ctx.ellipse(0, 0, slick.r, slick.r * 0.72, slick.x * 0.01, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = `rgba(150,180,255,${0.35 + Math.sin(timeNow * 4 + slick.x) * 0.15})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(-6, -4, slick.r * 0.55, slick.r * 0.34, 0.4, Math.PI * 0.9, Math.PI * 1.7);
  ctx.stroke();
  ctx.restore();
}

// The homing hawk: brown wings flapping, hooked beak, target locked.
export function drawHawk(ctx, hawk) {
  ctx.save();
  ctx.translate(hawk.x, hawk.y);
  ctx.fillStyle = 'rgba(70,32,10,0.30)';
  ctx.beginPath();
  ctx.ellipse(4, 14, 18, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(hawk.angle);
  const flap = Math.sin(hawk.flap) * 13;
  ctx.fillStyle = '#8a5a33';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(2, side * 4);
    ctx.quadraticCurveTo(-4, side * (20 + flap), -16, side * (30 + flap));
    ctx.quadraticCurveTo(-8, side * 12, -10, side * 3);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#a9713f';
  ctx.beginPath();
  ctx.ellipse(0, 0, 17, 7.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath();
  ctx.arc(14, 0, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f5c518';
  ctx.beginPath();
  ctx.moveTo(19, -3);
  ctx.lineTo(27, 0);
  ctx.lineTo(19, 3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
