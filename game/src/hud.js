// hud.js — lit instruments: compass tape, speed/altitude tapes, artificial
// horizon, fuel & hull bars, minimap, target marker, warnings.

import { headingDeg, nextTarget, angleWrap } from './flight.js';
import { RUNWAY, VILLAGES } from './world.js';

const AMBER = '#ffb454', CREAM = '#fff3da', DIM = 'rgba(255,243,218,0.72)';

function panel(ctx, x, y, w, h) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12);
  ctx.fillStyle = 'rgba(14,20,42,0.72)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,180,84,0.45)'; ctx.lineWidth = 1.2; ctx.stroke();
}

function label(ctx, text, x, y, size = 12, colour = DIM, align = 'left', weight = 700) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align; ctx.fillText(text, x, y);
}

function compassTape(ctx, W, s) {
  const w = 460, x = W / 2 - w / 2, y = 16, h = 44;
  panel(ctx, x, y, w, h);
  const hdg = headingDeg(s);
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.clip();
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const px = W / 2 + (d - (hdg % 5)) * 3.1;
    ctx.strokeStyle = DIM; ctx.lineWidth = deg % 45 === 0 ? 2.4 : 1.2;
    ctx.beginPath(); ctx.moveTo(px, y + h - 8); ctx.lineTo(px, y + h - (deg % 45 === 0 ? 20 : 14)); ctx.stroke();
    if (names[deg]) label(ctx, names[deg], px, y + 21, 15, deg === 0 ? AMBER : CREAM, 'center', 800);
    else if (deg % 30 === 0) label(ctx, String(deg / 10).padStart(2, '0'), px, y + 20, 11, DIM, 'center');
  }
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(W / 2 - 8, y + 3); ctx.lineTo(W / 2 + 8, y + 3); ctx.lineTo(W / 2, y + 14);
  ctx.closePath(); ctx.fillStyle = AMBER; ctx.fill();
  label(ctx, `HDG ${String(Math.round(hdg)).padStart(3, '0')}°`, W / 2, y + h + 20, 13, CREAM, 'center', 800);
}

function tape(ctx, x, y, title, value, unit, step, fmt) {
  const w = 104, h = 218;
  panel(ctx, x, y, w, h);
  label(ctx, title, x + w / 2, y + 22, 11, AMBER, 'center', 800);
  ctx.save(); ctx.beginPath(); ctx.roundRect(x, y + 28, w, h - 56, 8); ctx.clip();
  const base = Math.round(value / step) * step;
  for (let i = -4; i <= 4; i++) {
    const v = base + i * step;
    if (v < 0) continue;
    const py = y + h / 2 - (v - value) * (58 / step);
    ctx.strokeStyle = DIM; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x + 12, py); ctx.lineTo(x + 30, py); ctx.stroke();
    label(ctx, fmt(v), x + w - 12, py + 4, 13, DIM, 'right');
  }
  ctx.restore();
  ctx.beginPath(); ctx.roundRect(x + 8, y + h / 2 - 17, w - 16, 34, 8);
  ctx.fillStyle = 'rgba(255,180,84,0.2)'; ctx.fill();
  ctx.strokeStyle = AMBER; ctx.stroke();
  label(ctx, fmt(value), x + w / 2, y + h / 2 + 7, 21, CREAM, 'center', 800);
  label(ctx, unit, x + w / 2, y + h - 10, 10, DIM, 'center', 700);
}

function horizon(ctx, cx, cy, r, s) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(-s.roll);
  const pitchPx = s.pitch * r * 1.5;
  ctx.fillStyle = '#7fb2d9'; ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a5a34'; ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.strokeStyle = CREAM; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, pitchPx); ctx.lineTo(r * 1.6, pitchPx); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,243,218,0.65)'; ctx.lineWidth = 1.4;
  for (const d of [-20, -10, 10, 20]) {
    const py = pitchPx - d * r * 0.026, len = d % 20 === 0 ? r * 0.42 : r * 0.26;
    ctx.beginPath(); ctx.moveTo(-len, py); ctx.lineTo(len, py); ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,180,84,0.8)'; ctx.lineWidth = 2.4; ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = AMBER; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.18, cy); ctx.lineTo(cx, cy + r * 0.14);
  ctx.lineTo(cx + r * 0.18, cy); ctx.lineTo(cx + r * 0.62, cy);
  ctx.stroke(); ctx.lineCap = 'butt';
  label(ctx, 'ATTITUDE', cx, cy + r + 17, 10, DIM, 'center', 800);
}

function bar(ctx, x, y, w, title, frac, colour) {
  label(ctx, title, x, y - 5, 11, DIM, 'left', 800);
  label(ctx, `${Math.round(frac * 100)}%`, x + w, y - 5, 11, CREAM, 'right', 800);
  ctx.beginPath(); ctx.roundRect(x, y, w, 11, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(8, w * Math.max(0, Math.min(1, frac))), 11, 6);
  ctx.fillStyle = colour; ctx.fill();
}

function minimap(ctx, W, H, s) {
  const size = 196, x = W - size - 22, y = H - size - 22;
  panel(ctx, x - 8, y - 30, size + 16, size + 40);
  label(ctx, 'EMBER ISLES CHART', x + size / 2, y - 11, 11, AMBER, 'center', 800);
  const scale = size / 13000;
  const mx = (wx) => x + size / 2 + wx * scale;
  const mz = (wz) => y + size / 2 - (wz - 1200) * scale;
  ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, size, size, 9); ctx.clip();
  ctx.fillStyle = '#1d4a66'; ctx.fillRect(x, y, size, size);
  ctx.fillStyle = '#3f7a4e';
  for (const [ix, iz, r] of [[0, 0, 1500], [-2600, 1900, 1300], [2400, 2600, 1500], [900, 4700, 1100],
    [-1900, -2400, 1200], [2900, -1500, 1250], [-4200, -300, 900], [4600, 900, 950]]) {
    ctx.beginPath(); ctx.ellipse(mx(ix), mz(iz), r * scale, r * scale * 0.82, 0.3, 0, Math.PI * 2); ctx.fill();
  }
  // Runway + villages.
  ctx.fillStyle = CREAM; ctx.fillRect(mx(0) - 2, mz(320), 4, 640 * scale);
  ctx.fillStyle = '#ffd98c';
  for (const v of VILLAGES) { ctx.beginPath(); ctx.arc(mx(v.x), mz(v.z), 2.6, 0, Math.PI * 2); ctx.fill(); }
  // Rings: done green, next amber and pulsing, rest faint.
  s.mission.rings.forEach((r, i) => {
    ctx.beginPath(); ctx.arc(mx(r[0]), mz(r[2]), i === s.ring ? 6 : 4, 0, Math.PI * 2);
    ctx.strokeStyle = i < s.ring ? '#8ce0aa' : i === s.ring ? AMBER : 'rgba(255,205,140,0.55)';
    ctx.lineWidth = i === s.ring ? 2.6 : 1.6; ctx.stroke();
  });
  // The Lanternwing, as a little arrow.
  ctx.save(); ctx.translate(mx(s.x), mz(s.z)); ctx.rotate(s.heading);
  ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5, 6);
  ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill();
  ctx.strokeStyle = AMBER; ctx.lineWidth = 1.6; ctx.stroke(); ctx.restore();
  ctx.restore();
  label(ctx, 'N ↑', x + size - 4, y + 16, 11, CREAM, 'right', 800);
}

function targetMarker(ctx, W, H, s, project) {
  const t = nextTarget(s);
  const dist = Math.hypot(t.x - s.x, t.y - s.y, t.z - s.z);
  const p = project(t.x, t.y, t.z);
  const bearing = Math.atan2(t.x - s.x, t.z - s.z);
  const off = angleWrap(bearing - s.heading);
  let mx, my;
  if (p && Math.abs(off) < 1.25) { mx = p.x; my = p.y; }
  else {
    mx = W / 2 + Math.max(-1, Math.min(1, off)) * W * 0.4;
    my = H * 0.34;
  }
  ctx.save(); ctx.translate(mx, my); ctx.rotate(Math.PI / 4);
  ctx.strokeStyle = AMBER; ctx.lineWidth = 3;
  ctx.strokeRect(-13, -13, 26, 26); ctx.restore();
  ctx.beginPath(); ctx.arc(mx, my, 3.4, 0, Math.PI * 2); ctx.fillStyle = AMBER; ctx.fill();
  label(ctx, t.label, mx, my - 26, 13, CREAM, 'center', 800);
  label(ctx, dist >= 1000 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist)} m`,
    mx, my + 38, 13, AMBER, 'center', 800);
  if (!p || Math.abs(off) >= 1.25) {
    label(ctx, off > 0 ? 'TURN RIGHT →' : '← TURN LEFT', mx, my + 58, 12, CREAM, 'center', 800);
  }
}

export function drawHud(ctx, W, H, s, project, mode) {
  compassTape(ctx, W, s);
  const knots = s.speed * 1.944;
  const feet = Math.max(0, (s.y - RUNWAY.elevation) * 3.281);
  tape(ctx, 22, H * 0.3, 'AIRSPEED', knots, 'KNOTS', 20, (v) => String(Math.round(v)));
  tape(ctx, W - 126, H * 0.3, 'ALTITUDE', feet, 'FEET', 200, (v) => String(Math.round(v)));
  horizon(ctx, 118, H - 128, 62, s);

  // Sortie card, bottom centre-left: mission, score, fuel, hull, throttle.
  const cx = 216, cy = H - 168, cw = 300;
  panel(ctx, cx, cy, cw, 146);
  label(ctx, s.mission.name.toUpperCase(), cx + 16, cy + 26, 14, CREAM, 'left', 800);
  label(ctx, `SCORE ${s.score}`, cx + cw - 16, cy + 26, 14, AMBER, 'right', 800);
  label(ctx, `RINGS ${s.ringsHit}/${s.mission.rings.length} · TIME ${Math.floor(s.time / 60)}:${String(Math.floor(s.time % 60)).padStart(2, '0')}`,
    cx + 16, cy + 47, 12, DIM);
  bar(ctx, cx + 16, cy + 72, cw - 32, 'FUEL', s.fuel / 100, s.fuel < 18 ? '#ff7a5c' : '#ffb454');
  bar(ctx, cx + 16, cy + 108, cw - 32, 'HULL', s.hull / 100, s.hull < 35 ? '#ff7a5c' : '#8ce0aa');
  label(ctx, `THR ${Math.round(s.throttle * 100)}%${s.boost ? ' BOOST' : ''} · ${s.gear ? 'GEAR DOWN' : 'GEAR UP'} · ${s.flaps ? 'FLAPS' : 'CLEAN'} · ${mode.toUpperCase()} CAM`,
    cx + 16, cy + 138, 11, DIM, 'left', 700);

  minimap(ctx, W, H, s);
  targetMarker(ctx, W, H, s, project);

  // Vertical speed + wind readout, top-left.
  panel(ctx, 22, 16, 196, 74);
  label(ctx, `VSI ${s.vertical >= 0 ? '+' : ''}${Math.round(s.vertical * 196.85)} ft/min`, 38, 42, 14, CREAM, 'left', 800);
  label(ctx, `WIND ${Math.round(s.mission.wind * 1.944)} kt · GUST ${s.gust >= 0 ? '+' : ''}${Math.round(s.gust * 8)}`, 38, 64, 12, DIM);
  label(ctx, s.airborne ? 'AIRBORNE' : 'ON GROUND', 38, 82, 11, s.airborne ? '#8ce0aa' : AMBER, 'left', 800);

  if (s.warning && Math.floor(s.time * 2.4) % 2 === 0) {
    panel(ctx, W / 2 - 190, 96, 380, 42);
    label(ctx, `⚠ ${s.warning}`, W / 2, 123, 16, '#ff9a7a', 'center', 800);
  }
  if (s.message && s.time - s.messageAt < 3.4) {
    label(ctx, s.message, W / 2, H * 0.2, 21, CREAM, 'center', 800);
  }
  // Centre flight-path marker.
  ctx.strokeStyle = 'rgba(255,243,218,0.85)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(W / 2, H / 2, 9, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(W / 2 - 26, H / 2); ctx.lineTo(W / 2 - 12, H / 2);
  ctx.moveTo(W / 2 + 12, H / 2); ctx.lineTo(W / 2 + 26, H / 2);
  ctx.stroke();
}
