// Canyon Dust Derby — rendering: sun-baked sand, layered red-rock mesas, a hard-packed
// dirt track with painted curbs, drifting dust plumes and skid-darkened racing lines.
// Everything is drawn with canvas shapes; there are no image assets.

import { TRACK, TRACK_HALF_WIDTH, SAMPLE_COUNT, pointAt, seededRandom } from './track.js';
import { drawKart } from './karts.js';
import { drawItemBox, drawSlick, drawHawk } from './items.js';

// Sand speckle field, pre-scattered once across the world so the ground has texture.
const SPECKLES = (() => {
  const rand = seededRandom(777);
  const dots = [];
  for (let i = 0; i < 2600; i++) {
    dots.push({ x: -1600 + rand() * 3200, y: -1250 + rand() * 2500, r: 1.5 + rand() * 4.5, light: rand() < 0.5 });
  }
  return dots;
})();

function traceCentreline(ctx, lateral) {
  ctx.beginPath();
  for (let i = 0; i <= SAMPLE_COUNT; i += 3) {
    const p = pointAt(i % SAMPLE_COUNT, lateral);
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
}

function drawTrackRibbon(ctx) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Cliff shadow apron, pale sand shoulder, then the packed dirt itself.
  const layers = [
    [TRACK_HALF_WIDTH * 2 + 74, '#9c4a2d'],
    [TRACK_HALF_WIDTH * 2 + 34, '#e0aa6e'],
    [TRACK_HALF_WIDTH * 2, '#c97e45'],
    [TRACK_HALF_WIDTH * 2 - 52, '#d68f52'],
  ];
  for (const [width, color] of layers) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    traceCentreline(ctx, 0);
    ctx.stroke();
  }
  // Darkened tyre lines where generations of karts have polished the dirt.
  ctx.strokeStyle = 'rgba(110,58,28,0.20)';
  ctx.lineWidth = 30;
  for (const lateral of [-46, 46]) {
    traceCentreline(ctx, lateral);
    ctx.stroke();
  }
  // Red-and-cream curbs on both edges.
  for (const lateral of [-(TRACK_HALF_WIDTH + 4), TRACK_HALF_WIDTH + 4]) {
    ctx.lineWidth = 13;
    ctx.setLineDash([38, 38]);
    ctx.strokeStyle = '#e63b2e';
    traceCentreline(ctx, lateral);
    ctx.stroke();
    ctx.lineDashOffset = 38;
    ctx.strokeStyle = '#fff3d6';
    traceCentreline(ctx, lateral);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
  }
  // Dashed centre line.
  ctx.strokeStyle = 'rgba(255,243,214,0.5)';
  ctx.lineWidth = 5;
  ctx.setLineDash([26, 34]);
  traceCentreline(ctx, 0);
  ctx.stroke();
  ctx.setLineDash([]);
}

// Chequered start/finish line across the dirt at sample 0, with a painted banner shadow.
function drawStartLine(ctx) {
  const p = pointAt(0, 0);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  const rows = 8, cols = 2;
  const cellW = 17, cellH = (TRACK_HALF_WIDTH * 2) / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#1d1410' : '#fff7e6';
      ctx.fillRect(-cellW + c * cellW, -TRACK_HALF_WIDTH + r * cellH, cellW, cellH);
    }
  }
  ctx.restore();
}

function drawMesa(ctx, d) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.rotate(d.rot);
  const w = d.size, h = d.size * 0.62;
  // Ground shadow, then strata bands from dark base to sunlit cap.
  ctx.fillStyle = 'rgba(90,40,14,0.30)';
  ctx.beginPath();
  ctx.ellipse(w * 0.1, h * 0.34, w * 0.62, h * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  const bands = ['#8c3b22', '#a84a28', '#c05a30', '#d1713d', '#e08a4e'];
  for (let i = 0; i < bands.length; i++) {
    const f = i / bands.length;
    const bw = w * (1 - f * 0.34), bh = h * (1 - f * 0.52);
    ctx.fillStyle = bands[i];
    ctx.beginPath();
    ctx.moveTo(-bw / 2, bh * 0.42);
    ctx.lineTo(-bw * 0.34, -bh * 0.5);
    ctx.lineTo(bw * 0.36, -bh * 0.5);
    ctx.lineTo(bw / 2, bh * 0.42);
    ctx.quadraticCurveTo(0, bh * 0.62, -bw / 2, bh * 0.42);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,214,160,0.5)';
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.24, w * 0.3, h * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawRock(ctx, d) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.rotate(d.rot);
  ctx.fillStyle = 'rgba(90,40,14,0.28)';
  ctx.beginPath();
  ctx.ellipse(d.size * 0.16, d.size * 0.3, d.size * 0.62, d.size * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = d.shade < 0.5 ? '#a85638' : '#96502f';
  ctx.beginPath();
  const n = 7;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = d.size * (0.55 + 0.3 * Math.abs(Math.sin(i * 2.7 + d.shade * 9)));
    const x = Math.cos(a) * r, y = Math.sin(a) * r * 0.74;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,205,150,0.45)';
  ctx.beginPath();
  ctx.ellipse(-d.size * 0.14, -d.size * 0.2, d.size * 0.3, d.size * 0.16, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCactus(ctx, d) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.rotate(d.rot);
  const s = d.size / 22;
  ctx.scale(s, s);
  ctx.fillStyle = 'rgba(90,40,14,0.28)';
  ctx.beginPath();
  ctx.ellipse(4, 10, 15, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2e7d4f';
  ctx.strokeStyle = '#1e5c39';
  ctx.lineWidth = 1.6;
  // Trunk and two arms, top-down-ish with a slight tilt for readability.
  ctx.beginPath(); ctx.roundRect(-5, -20, 10, 34, 5); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(-15, -12, 7, 16, 3.5); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(-15, -3, 11, 6, 3); ctx.fill();
  ctx.beginPath(); ctx.roundRect(8, -16, 7, 18, 3.5); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(4, -6, 11, 6, 3); ctx.fill();
  ctx.fillStyle = '#ff8fab';
  ctx.beginPath(); ctx.arc(0, -21, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawScrub(ctx, d) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.strokeStyle = 'rgba(122,110,52,0.85)';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 9; i++) {
    const a = d.rot + (i / 9) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(Math.cos(a) * d.size * 0.5, Math.sin(a) * d.size * 0.5 - 4,
      Math.cos(a) * d.size, Math.sin(a) * d.size);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBones(ctx, d) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.rotate(d.rot);
  ctx.strokeStyle = '#f4ead2';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.arc(i * 7, 0, 13 - Math.abs(i) * 2, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-20, 2);
  ctx.lineTo(24, 2);
  ctx.stroke();
  ctx.restore();
}

const DECOR_DRAWERS = { mesa: drawMesa, rock: drawRock, cactus: drawCactus, scrub: drawScrub, bones: drawBones };

// Full world render under the camera transform. view = visible world rect for culling.
export function drawWorld(ctx, race, camera, viewW, viewH, timeNow) {
  ctx.save();
  ctx.translate(viewW / 2, viewH / 2);
  ctx.scale(camera.scale, camera.scale);
  ctx.translate(-camera.x, -camera.y);

  const view = {
    left: camera.x - viewW / 2 / camera.scale - 320,
    right: camera.x + viewW / 2 / camera.scale + 320,
    top: camera.y - viewH / 2 / camera.scale - 320,
    bottom: camera.y + viewH / 2 / camera.scale + 320,
  };
  const visible = (x, y, pad = 0) => x > view.left - pad && x < view.right + pad && y > view.top - pad && y < view.bottom + pad;

  // Sand base with warm radial light toward the track centre.
  ctx.fillStyle = '#eec27f';
  ctx.fillRect(view.left, view.top, view.right - view.left, view.bottom - view.top);
  const glow = ctx.createRadialGradient(0, 0, 200, 0, 0, 1500);
  glow.addColorStop(0, 'rgba(255,232,170,0.35)');
  glow.addColorStop(1, 'rgba(196,110,52,0.30)');
  ctx.fillStyle = glow;
  ctx.fillRect(view.left, view.top, view.right - view.left, view.bottom - view.top);

  for (const dot of SPECKLES) {
    if (!visible(dot.x, dot.y)) continue;
    ctx.fillStyle = dot.light ? 'rgba(255,238,196,0.5)' : 'rgba(176,104,52,0.35)';
    ctx.beginPath();
    ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mesas first (they tower behind everything), then the track, then small dressing.
  for (const d of race.decor) if (d.kind === 'mesa' && visible(d.x, d.y, d.size)) drawMesa(ctx, d);

  drawTrackRibbon(ctx);
  drawStartLine(ctx);

  for (const d of race.decor) {
    if (d.kind === 'mesa' || !visible(d.x, d.y, d.size + 30)) continue;
    DECOR_DRAWERS[d.kind](ctx, d);
  }

  for (const slick of race.slicks) drawSlick(ctx, slick, timeNow);
  for (const box of race.itemBoxes) if (visible(box.x, box.y, 60)) drawItemBox(ctx, box, timeNow);

  // Dust and burst particles under the karts.
  for (const p of race.particles) {
    const f = 1 - p.age / p.life;
    ctx.fillStyle = p.color;
    ctx.globalAlpha = Math.max(0, f) * p.alpha;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * (1.6 - f * 0.6), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Karts sorted by y so overlaps read naturally; player last (always on top).
  const sorted = [...race.karts].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0) || a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, timeNow);
  for (const hawk of race.hawks) drawHawk(ctx, hawk);

  ctx.restore();
}
