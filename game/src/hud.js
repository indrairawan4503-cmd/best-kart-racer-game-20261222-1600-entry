// Canyon Dust Derby — HUD and screens: big readable position and lap panels, live
// standings, minimap, item slot, drift meter, countdown, title and the finish podium.
// Text is deliberately huge: the race state must read at a glance, even in a thumbnail.

import { TRACK, SAMPLE_COUNT } from './track.js';
import { roundRect } from './karts.js';
import { ITEM_DEFS } from './items.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
const FONT = '"Trebuchet MS", Verdana, sans-serif';

export function ordinal(n) {
  return n + (['th', 'st', 'nd', 'rd'][((n % 100) > 10 && (n % 100) < 14) ? 0 : Math.min(n % 10, 4)] || 'th');
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function panel(ctx, x, y, w, h, fill = 'rgba(43,24,10,0.78)') {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,150,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color = '#fff7e6', align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(43,24,10,0.55)';
  ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

// Minimap: the whole canyon loop with a dot per kart, player ringed in teal.
function drawMinimap(ctx, race, x, y, w, h) {
  panel(ctx, x, y, w, h, 'rgba(43,24,10,0.66)');
  const mapX = (wx) => x + 14 + ((wx + 1150) / 2300) * (w - 28);
  const mapY = (wy) => y + 12 + ((wy + 850) / 1700) * (h - 24);
  ctx.strokeStyle = 'rgba(255,214,150,0.85)';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i <= SAMPLE_COUNT; i += 8) {
    const s = TRACK.samples[i % SAMPLE_COUNT];
    if (i === 0) ctx.moveTo(mapX(s.x), mapY(s.y)); else ctx.lineTo(mapX(s.x), mapY(s.y));
  }
  ctx.closePath();
  ctx.stroke();
  // Start tick.
  const start = TRACK.samples[0];
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(mapX(start.x) - 2, mapY(start.y) - 7, 4, 14);
  for (const kart of race.karts) {
    ctx.fillStyle = kart.body;
    ctx.beginPath();
    ctx.arc(mapX(kart.x), mapY(kart.y), kart.isPlayer ? 7 : 5.5, 0, Math.PI * 2);
    ctx.fill();
    if (kart.isPlayer) {
      ctx.strokeStyle = '#40e0d0';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }
}

// Live standings tower on the left edge.
function drawStandings(ctx, race) {
  const standings = race.standings();
  panel(ctx, 16, 118, 168, 30 + standings.length * 27, 'rgba(43,24,10,0.62)');
  text(ctx, 'STANDINGS', 30, 144, 15, '#ffd696');
  standings.forEach((kart, i) => {
    const y = 172 + i * 27;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(15,181,174,0.35)';
      roundRect(ctx, 22, y - 18, 156, 24, 7);
      ctx.fill();
    }
    ctx.fillStyle = kart.body;
    ctx.beginPath();
    ctx.arc(38, y - 5, 7, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, `${i + 1}  ${kart.name}`, 52, y, 16, kart.isPlayer ? '#a7fff5' : '#fff7e6');
  });
}

// The item slot: empty dashed box, or the held item with its glyph and SPACE hint.
function drawItemSlot(ctx, race) {
  const player = race.player;
  const x = VIEW_W - 196, y = VIEW_H - 128;
  panel(ctx, x, y, 180, 112);
  text(ctx, 'ITEM  [SPACE]', x + 90, y + 26, 15, '#ffd696', 'center');
  if (player.item) {
    const def = ITEM_DEFS[player.item];
    ctx.fillStyle = def.color;
    roundRect(ctx, x + 18, y + 36, 144, 62, 11);
    ctx.fill();
    text(ctx, `${def.glyph} ${def.short}`, x + 90, y + 76, 25, '#ffffff', 'center', 900);
  } else {
    ctx.strokeStyle = 'rgba(255,214,150,0.6)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 7]);
    roundRect(ctx, x + 18, y + 36, 144, 62, 11);
    ctx.stroke();
    ctx.setLineDash([]);
    text(ctx, '— empty —', x + 90, y + 76, 19, 'rgba(255,247,230,0.65)', 'center');
  }
}

// Drift charge meter: fills teal, flashes gold when the boost is armed.
function drawDriftMeter(ctx, race, timeNow) {
  const player = race.player;
  const x = VIEW_W / 2 - 150, y = VIEW_H - 52;
  panel(ctx, x - 12, y - 30, 324, 58, 'rgba(43,24,10,0.62)');
  text(ctx, player.drifting ? 'DRIFT!' : 'DRIFT  [SHIFT]', x, y - 8, 15,
    player.driftCharge > 0.45 ? '#ffd23f' : '#ffd696');
  ctx.fillStyle = 'rgba(255,247,230,0.18)';
  roundRect(ctx, x, y, 300, 14, 7);
  ctx.fill();
  if (player.driftCharge > 0) {
    const armed = player.driftCharge > 0.45;
    ctx.fillStyle = armed ? (Math.sin(timeNow * 14) > 0 ? '#ffd23f' : '#ff9f1c') : '#12b5a5';
    roundRect(ctx, x, y, 300 * player.driftCharge, 14, 7);
    ctx.fill();
  }
  // Armed threshold tick.
  ctx.fillStyle = '#fff7e6';
  ctx.fillRect(x + 300 * 0.45 - 1.5, y - 3, 3, 20);
}

export function drawHud(ctx, race, timeNow) {
  const player = race.player;
  const rank = race.rankOf(player);
  const lap = race.lapOfPlayer();

  // Position, huge, top-left.
  panel(ctx, 16, 14, 196, 92);
  text(ctx, ordinal(rank), 30, 84, 58, rank === 1 ? '#ffd23f' : '#ffffff', 'left', 900);
  text(ctx, `/ ${race.karts.length}`, 200, 84, 28, '#ffd696', 'right');

  // Lap and race clock, top-centre.
  panel(ctx, VIEW_W / 2 - 168, 14, 336, 92);
  text(ctx, `LAP ${lap}/${race.totalLaps}`, VIEW_W / 2, 62, 44, '#ffffff', 'center', 900);
  text(ctx, formatTime(race.raceTime), VIEW_W / 2, 94, 24, '#ffd696', 'center');

  drawMinimap(ctx, race, VIEW_W - 252, 14, 236, 168);
  drawStandings(ctx, race);
  drawItemSlot(ctx, race);
  drawDriftMeter(ctx, race, timeNow);

  // Speed readout bottom-left.
  const kmh = Math.round(Math.hypot(player.vx, player.vy) * 0.62);
  panel(ctx, 16, VIEW_H - 96, 168, 80);
  text(ctx, `${kmh}`, 34, VIEW_H - 42, 46, '#ffffff', 'left', 900);
  text(ctx, 'km/h', 118, VIEW_H - 42, 19, '#ffd696');

  if (player.boostT > 0) {
    text(ctx, 'BOOST!', VIEW_W / 2, 150, 34, '#ffd23f', 'center', 900);
  }
  if (race.bannerT > 0 && race.banner) {
    const scale = 1 + Math.max(0, race.bannerT - 1.6) * 0.9;
    ctx.save();
    ctx.translate(VIEW_W / 2, 196);
    ctx.scale(scale, scale);
    text(ctx, race.banner, 0, 0, 40, '#7ff5e8', 'center', 900);
    ctx.restore();
  }
  if (race.finalLapFlashT > 0) {
    text(ctx, 'FINAL LAP!', VIEW_W / 2, 250, 52, '#ffd23f', 'center', 900);
  }
}

// 3-2-1-GO over the grid.
export function drawCountdown(ctx, race) {
  const t = race.countdownT;   // counts down from 3.6
  const label = t > 0.6 ? String(Math.ceil(t - 0.6)) : 'GO!';
  ctx.fillStyle = 'rgba(43,24,10,0.22)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const frac = t > 0.6 ? 1 - ((t - 0.6) % 1) : 1;
  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H / 2 - 40);
  const scale = 1.25 - frac * 0.25;
  ctx.scale(scale, scale);
  text(ctx, label, 0, 60, 170, label === 'GO!' ? '#2ee66b' : '#ffd23f', 'center', 900);
  ctx.restore();
  text(ctx, 'CANYON DUST DERBY — 3 LAPS', VIEW_W / 2, 142, 34, '#ffffff', 'center', 900);
  text(ctx, 'WASD / arrows drive · SHIFT drift · SPACE item', VIEW_W / 2, VIEW_H - 112, 24, '#fff7e6', 'center');
}

// Title screen over the staged grid.
export function drawTitle(ctx, timeNow) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, 'rgba(90,34,12,0.42)');
  grad.addColorStop(0.55, 'rgba(43,24,10,0.18)');
  grad.addColorStop(1, 'rgba(43,24,10,0.55)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'CANYON', VIEW_W / 2, 148, 96, '#ffd23f', 'center', 900);
  text(ctx, 'DUST DERBY', VIEW_W / 2, 240, 96, '#ffffff', 'center', 900);
  text(ctx, '8 karts · 3 laps · drift is king', VIEW_W / 2, 292, 30, '#7ff5e8', 'center');
  const pulse = 0.75 + Math.sin(timeNow * 4) * 0.25;
  ctx.globalAlpha = pulse;
  panel(ctx, VIEW_W / 2 - 250, 330, 500, 64, 'rgba(6,94,90,0.9)');
  text(ctx, 'CLICK or press ENTER to race', VIEW_W / 2, 372, 30, '#ffffff', 'center', 900);
  ctx.globalAlpha = 1;
  text(ctx, 'WASD / arrows drive · SHIFT drift for boost · SPACE use item · M mute',
    VIEW_W / 2, VIEW_H - 40, 23, '#fff7e6', 'center');
}

// Finish podium: sunset canyon, top three on blocks, full classification beside them.
export function drawPodium(ctx, race, timeNow) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#f7b267');
  grad.addColorStop(0.55, '#e07a3f');
  grad.addColorStop(1, '#8c3b22');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Sun disc and mesa silhouettes.
  ctx.fillStyle = '#ffe9b0';
  ctx.beginPath();
  ctx.arc(1010, 150, 74, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(120,48,24,0.75)';
  for (const [x, w, h] of [[-60, 420, 190], [300, 300, 130], [880, 460, 220]]) {
    ctx.beginPath();
    ctx.moveTo(x, VIEW_H);
    ctx.lineTo(x + w * 0.18, VIEW_H - h);
    ctx.lineTo(x + w * 0.82, VIEW_H - h);
    ctx.lineTo(x + w, VIEW_H);
    ctx.closePath();
    ctx.fill();
  }

  const standings = race.standings();
  const playerRank = race.rankOf(race.player);
  text(ctx, playerRank === 1 ? '🏆 YOU WIN!' : `FINISHED ${ordinal(playerRank).toUpperCase()}`,
    430, 108, 74, '#ffffff', 'center', 900);
  text(ctx, `Your time ${formatTime(race.player.finishTime || race.raceTime)} · best lap ${formatTime(race.bestLapTime())}`,
    430, 152, 27, '#ffe9c9', 'center');

  // Podium blocks: 2nd left, 1st centre tall, 3rd right, karts parked on top.
  const blocks = [
    { kart: standings[1], x: 190, top: 470, label: '2' },
    { kart: standings[0], x: 430, top: 400, label: '1' },
    { kart: standings[2], x: 670, top: 510, label: '3' },
  ];
  for (const block of blocks) {
    if (!block.kart) continue;
    ctx.fillStyle = block.label === '1' ? '#f5c518' : block.label === '2' ? '#d9dee6' : '#d98a4b';
    roundRect(ctx, block.x - 105, block.top, 210, VIEW_H - block.top, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(70,32,10,0.6)';
    ctx.lineWidth = 3;
    ctx.stroke();
    text(ctx, block.label, block.x, block.top + 92, 72, 'rgba(70,32,10,0.75)', 'center', 900);
    // Parked kart, scaled up, gentle idle bob for the winner.
    ctx.save();
    ctx.translate(block.x, block.top - 52 + (block.label === '1' ? Math.sin(timeNow * 5) * 4 : 0));
    ctx.scale(1.7, 1.7);
    ctx.translate(-block.kart.x, -block.kart.y);
    const savedAngle = block.kart.angle;
    block.kart.angle = -0.32;          // nose up-right, parked for the cameras
    block.kart.hidePlate = true;
    drawPodiumKart(ctx, block.kart, timeNow);
    block.kart.angle = savedAngle;
    block.kart.hidePlate = false;
    ctx.restore();
    text(ctx, block.kart.name, block.x, block.top - 124, 30,
      block.kart.isPlayer ? '#a7fff5' : '#ffffff', 'center', 900);
  }

  // Full classification.
  panel(ctx, 880, 250, 356, 56 + standings.length * 40, 'rgba(43,24,10,0.82)');
  text(ctx, 'FINAL STANDINGS', 1058, 292, 24, '#ffd696', 'center', 900);
  standings.forEach((kart, i) => {
    const y = 336 + i * 40;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(15,181,174,0.4)';
      roundRect(ctx, 894, y - 27, 328, 36, 8);
      ctx.fill();
    }
    ctx.fillStyle = kart.body;
    ctx.beginPath();
    ctx.arc(922, y - 8, 10, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, `${ordinal(i + 1)}  ${kart.name}`, 944, y, 24, kart.isPlayer ? '#a7fff5' : '#fff7e6');
    text(ctx, kart.finishTime ? formatTime(kart.finishTime) : '—', 1214, y, 22, '#ffd696', 'right');
  });

  text(ctx, 'Press ENTER or click to race again', VIEW_W / 2, VIEW_H - 26, 26, '#ffffff', 'center', 900);
}

// Local import indirection to avoid a hud<->karts cycle in bundlers (none here, but tidy).
import { drawKart } from './karts.js';
function drawPodiumKart(ctx, kart, timeNow) { drawKart(ctx, kart, timeNow); }
