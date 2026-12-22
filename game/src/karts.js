// Canyon Dust Derby — the eight racers: one player kart and seven original AI rivals,
// each with its own paint, driver colours, pace and temperament.

export const KART_ROSTER = [
  { name: 'YOU',        body: '#0fb5ae', accent: '#fff3d6', helmet: '#ffcf3f', isPlayer: true,  pace: 1.0,   aggression: 0.5 },
  { name: 'ROSA',       body: '#e63b2e', accent: '#ffe9c9', helmet: '#ffffff', isPlayer: false, pace: 0.995, aggression: 0.85 },
  { name: 'DUSTY',      body: '#f28c28', accent: '#5b2d16', helmet: '#274156', isPlayer: false, pace: 0.982, aggression: 0.55 },
  { name: 'PEPPER',     body: '#7c3aed', accent: '#ffd6f2', helmet: '#ff8fab', isPlayer: false, pace: 0.976, aggression: 0.7 },
  { name: 'COYOTE',     body: '#8a5a33', accent: '#f2d5a0', helmet: '#3f6212', isPlayer: false, pace: 0.968, aggression: 0.9 },
  { name: 'MARIGOLD',   body: '#f5c518', accent: '#7a2e0e', helmet: '#e63b2e', isPlayer: false, pace: 0.962, aggression: 0.4 },
  { name: 'SLATE',      body: '#3e5c76', accent: '#cfe8ff', helmet: '#f28c28', isPlayer: false, pace: 0.955, aggression: 0.6 },
  { name: 'JUNIPER',    body: '#2e933c', accent: '#eaffd0', helmet: '#fff3d6', isPlayer: false, pace: 0.948, aggression: 0.35 },
];

export function createKart(rosterEntry, gridSlot) {
  return {
    ...rosterEntry,
    gridSlot,
    x: 0, y: 0, angle: 0,
    vx: 0, vy: 0,
    sampleIndex: 0,          // nearest centreline sample (progress hint)
    totalProgress: 0,        // unwrapped samples travelled; the ranking key
    lateral: 0,
    offTrack: false,
    drifting: false,
    driftCharge: 0,          // 0..1, releasing a full drift fires the boost
    driftDir: 0,
    boostT: 0,               // turbo timer (item or drift release)
    shieldT: 0,
    stunT: 0,                // spun out: no control, heavy slowdown
    spinAngle: 0,
    item: null,              // held item id, shown in the HUD slot
    itemCooldownT: 0,
    finished: false,
    finishTime: 0,
    lapTimes: [],
    lastLapMark: 0,
    aiLineOffset: 0,         // preferred lateral line, wanders over time
    aiWanderT: Math.random() * 4,
    wheelSpin: 0,
    dustT: 0,
  };
}

// Current lap 1..3 from unwrapped progress (grid sits just behind the line, so lap 1
// starts the moment the kart first crosses it).
export function lapOf(kart, sampleCount, totalLaps) {
  const lap = Math.floor(kart.totalProgress / sampleCount) + 1;
  return Math.max(1, Math.min(totalLaps, lap));
}

export function speedOf(kart) {
  return Math.hypot(kart.vx, kart.vy);
}

// Draw one kart top-down: shadow, four wheels, painted body with racing stripe, seat,
// driver torso and helmet, exhaust puffs while boosting, name plate for rivals.
export function drawKart(ctx, kart, timeNow) {
  ctx.save();
  ctx.translate(kart.x, kart.y);

  // Soft shadow offset toward the south-east sun side.
  ctx.fillStyle = 'rgba(70,32,10,0.35)';
  ctx.beginPath();
  ctx.ellipse(5, 8, 27, 17, kart.angle, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(kart.angle + (kart.stunT > 0 ? kart.spinAngle : 0));

  // Boost flames behind the exhausts.
  if (kart.boostT > 0) {
    const flicker = 16 + Math.sin(timeNow * 55 + kart.gridSlot * 7) * 7;
    for (const side of [-9, 9]) {
      const grad = ctx.createLinearGradient(-24, side, -24 - flicker - 22, side);
      grad.addColorStop(0, 'rgba(255,240,170,0.95)');
      grad.addColorStop(0.45, 'rgba(255,140,40,0.9)');
      grad.addColorStop(1, 'rgba(230,59,46,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-22, side - 5);
      ctx.lineTo(-24 - flicker - 24, side);
      ctx.lineTo(-22, side + 5);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Wheels with spinning hub marks.
  ctx.fillStyle = '#241a14';
  for (const [wx, wy] of [[15, -17], [15, 17], [-16, -18], [-16, 18]]) {
    ctx.save();
    ctx.translate(wx, wy);
    roundRect(ctx, -8, -5, 16, 10, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,243,214,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const a = kart.wheelSpin;
    ctx.moveTo(Math.cos(a) * 5, Math.sin(a) * 3);
    ctx.lineTo(-Math.cos(a) * 5, -Math.sin(a) * 3);
    ctx.stroke();
    ctx.restore();
  }

  // Body shell: nose cone, side pods and rear wing in team paint.
  ctx.fillStyle = kart.body;
  ctx.strokeStyle = 'rgba(40,18,6,0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(28, 0);
  ctx.quadraticCurveTo(24, -13, 8, -15);
  ctx.lineTo(-14, -16);
  ctx.quadraticCurveTo(-25, -15, -25, -6);
  ctx.lineTo(-25, 6);
  ctx.quadraticCurveTo(-25, 15, -14, 16);
  ctx.lineTo(8, 15);
  ctx.quadraticCurveTo(24, 13, 28, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Racing stripe down the spine.
  ctx.fillStyle = kart.accent;
  ctx.beginPath();
  ctx.moveTo(27, -3.5);
  ctx.lineTo(-24, -3.5);
  ctx.lineTo(-24, 3.5);
  ctx.lineTo(27, 3.5);
  ctx.quadraticCurveTo(29, 0, 27, -3.5);
  ctx.fill();

  // Rear wing.
  ctx.fillStyle = kart.body;
  roundRect(ctx, -29, -19, 7, 38, 3);
  ctx.fill();
  ctx.stroke();

  // Cockpit, driver torso and helmet.
  ctx.fillStyle = '#2b1c12';
  ctx.beginPath();
  ctx.ellipse(-4, 0, 13, 10.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = kart.accent;
  ctx.beginPath();
  ctx.ellipse(-6, 0, 8.5, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = kart.helmet;
  ctx.beginPath();
  ctx.arc(-3, 0, 7.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,18,6,0.5)';
  ctx.stroke();
  // Visor.
  ctx.fillStyle = '#17323f';
  ctx.beginPath();
  ctx.ellipse(1.5, 0, 3.4, 5.4, 0, -Math.PI / 2, Math.PI / 2);
  ctx.fill();

  ctx.restore();

  // Shield bubble rides above the kart, unrotated.
  if (kart.shieldT > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    const pulse = 36 + Math.sin(timeNow * 6 + kart.gridSlot) * 2.5;
    ctx.fillStyle = 'rgba(64,224,208,0.16)';
    ctx.strokeStyle = 'rgba(64,224,208,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, pulse - 4, -2.4, -1.5);
    ctx.stroke();
    ctx.restore();
  }

  // Name plate so rivals read as racers, not traffic (hidden on the podium, where
  // the classification already names everyone).
  if (kart.hidePlate) return;
  ctx.save();
  ctx.translate(kart.x, kart.y - 40);
  ctx.font = '700 13px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  const label = kart.isPlayer ? '▼ YOU' : kart.name;
  const w = ctx.measureText(label).width + 12;
  ctx.fillStyle = kart.isPlayer ? 'rgba(6,94,90,0.88)' : 'rgba(43,24,10,0.72)';
  roundRect(ctx, -w / 2, -11, w, 19, 9);
  ctx.fill();
  ctx.fillStyle = '#fff7e6';
  ctx.fillText(label, 0, 3.5);
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
