// render.js — pseudo-3D canvas renderer: dusk sky, heightfield islands,
// lit runway, lantern rings, villages, and the Lanternwing herself.

import { RUNWAY, terrainHeight, ringAt } from './world.js';

export function makeCamera(s, mode) {
  const cp = Math.cos(s.pitch), sp = Math.sin(s.pitch);
  const fwd = { x: Math.sin(s.heading) * cp, y: sp, z: Math.cos(s.heading) * cp };
  const right = { x: Math.cos(s.heading), y: 0, z: -Math.sin(s.heading) };
  const up = {
    x: fwd.y * right.z - fwd.z * right.y,
    y: fwd.z * right.x - fwd.x * right.z,
    z: fwd.x * right.y - fwd.y * right.x,
  };
  const back = mode === 'cockpit' ? 2 : 30;
  const lift = mode === 'cockpit' ? 2.4 : 8.5;
  return {
    fwd, right, up,
    x: s.x - fwd.x * back, y: s.y - fwd.y * back + lift, z: s.z - fwd.z * back,
  };
}

export function projector(cam, W, H) {
  const focal = H * 0.98;
  return (x, y, z) => {
    const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
    const cz = dx * cam.fwd.x + dy * cam.fwd.y + dz * cam.fwd.z;
    if (cz < 3) return null;
    const cx = dx * cam.right.x + dy * cam.right.y + dz * cam.right.z;
    const cy = dx * cam.up.x + dy * cam.up.y + dz * cam.up.z;
    return { x: W / 2 + (cx / cz) * focal, y: H / 2 - (cy / cz) * focal, z: cz, scale: focal / cz };
  };
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = fill; ctx.lineWidth = 1.4; ctx.stroke();
}

function mix(a, b, t) {
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
}

function terrainColour(h, slope, dist) {
  const fog = Math.min(1, dist / 5200);
  let c;
  if (h < 1) c = mix([24, 74, 104], [52, 120, 148], Math.min(1, (h + 26) / 27));
  else if (h < 7) c = [196, 164, 104];                       // sand shore
  else if (h < 90) c = mix([52, 116, 66], [86, 142, 74], h / 90);
  else if (h < 210) c = mix([62, 104, 62], [112, 108, 78], (h - 90) / 120);
  else c = mix([116, 104, 92], [228, 220, 208], Math.min(1, (h - 210) / 190));
  if (Array.isArray(c)) {
    const shade = Math.max(0.72, Math.min(1.12, 1 - slope * 0.012));
    c = c.map((v) => Math.min(255, v * shade));
    return mix(c, [244, 164, 110], fog * 0.55);              // dusk haze
  }
  return c;
}

function drawSky(ctx, W, H, s, time) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#1c2450'); g.addColorStop(0.38, '#4a4478');
  g.addColorStop(0.58, '#b45a6e'); g.addColorStop(0.72, '#f08c4e');
  g.addColorStop(0.8, '#f7b267'); g.addColorStop(1, '#2c4a6e');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Stars fading in overhead.
  ctx.fillStyle = 'rgba(255,246,220,0.8)';
  for (let i = 0; i < 90; i++) {
    const x = (i * 173.3) % W, y = (i * 97.7) % (H * 0.34);
    ctx.globalAlpha = 0.25 + ((i * 37) % 10) / 14;
    ctx.fillRect(x, y, 1.8, 1.8);
  }
  ctx.globalAlpha = 1;
  // Low sun, west of the archipelago: it slides as you turn.
  const sunBearing = -1.15 - s.heading;
  const sx = W / 2 + Math.sin(sunBearing) * W * 0.62;
  const sy = H * 0.66 - Math.sin(s.pitch) * H * 0.5;
  if (sx > -260 && sx < W + 260) {
    const glow = ctx.createRadialGradient(sx, sy, 8, sx, sy, 300);
    glow.addColorStop(0, 'rgba(255,214,140,0.95)');
    glow.addColorStop(0.18, 'rgba(255,160,84,0.55)');
    glow.addColorStop(1, 'rgba(255,140,80,0)');
    ctx.fillStyle = glow; ctx.fillRect(sx - 300, sy - 300, 600, 600);
    ctx.beginPath(); ctx.arc(sx, sy, 34, 0, Math.PI * 2);
    ctx.fillStyle = '#ffe3ae'; ctx.fill();
  }
  void time;
}

function drawTerrain(ctx, project, s) {
  const step = 170, radius = 4300;
  const gx = Math.round(s.x / step) * step, gz = Math.round(s.z / step) * step;
  const n = Math.ceil((radius * 2) / step);
  // Corner heights computed once and shared by the four cells that meet there.
  const heights = [];
  for (let i = 0; i <= n; i++) {
    heights.push([]);
    for (let j = 0; j <= n; j++) {
      heights[i].push(Math.max(terrainHeight(gx - radius + i * step, gz - radius + j * step), 0));
    }
  }
  const cells = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const x = gx - radius + i * step, z = gz - radius + j * step;
      const hs = [heights[i][j], heights[i + 1][j], heights[i + 1][j + 1], heights[i][j + 1]];
      const corners = [[x, z], [x + step, z], [x + step, z + step], [x, z + step]];
      const midH = hs.reduce((a, b) => a + b, 0) / 4;
      const pts = corners.map(([cx, cz], k) => project(cx, hs[k], cz));
      if (pts.some((p) => !p)) continue;
      const dist = Math.hypot(x + step / 2 - s.x, z + step / 2 - s.z);
      if (dist > radius + step) continue;
      cells.push({ pts, h: midH, slope: Math.max(...hs) - Math.min(...hs), dist });
    }
  }
  cells.sort((a, b) => b.dist - a.dist);
  for (const c of cells) poly(ctx, c.pts, terrainColour(c.h, c.slope, c.dist));
}

function drawRunway(ctx, project, time) {
  const hw = RUNWAY.width / 2, hl = RUNWAY.length / 2, y = RUNWAY.elevation + 0.6;
  const corners = [[-hw, -hl], [hw, -hl], [hw, hl], [-hw, hl]]
    .map(([x, z]) => project(RUNWAY.x + x, y, RUNWAY.z + z));
  if (corners.some((p) => !p)) return;
  poly(ctx, corners, '#33383f');
  // Apron + threshold piano keys.
  for (let i = -3; i <= 3; i++) {
    if (!i) continue;
    const a = project(RUNWAY.x + i * 4.2, y + 0.2, RUNWAY.z - hl + 8);
    const b = project(RUNWAY.x + i * 4.2, y + 0.2, RUNWAY.z - hl + 42);
    if (a && b) {
      ctx.strokeStyle = 'rgba(255,250,235,0.92)'; ctx.lineWidth = Math.max(1, a.scale * 2.4);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  // Centreline dashes.
  for (let z = -hl + 70; z < hl - 40; z += 56) {
    const a = project(RUNWAY.x, y + 0.2, RUNWAY.z + z);
    const b = project(RUNWAY.x, y + 0.2, RUNWAY.z + z + 30);
    if (a && b) {
      ctx.strokeStyle = 'rgba(255,244,214,0.95)'; ctx.lineWidth = Math.max(1, a.scale * 1.6);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  // Edge lights, gently pulsing — the strip reads from miles out at dusk.
  for (let z = -hl; z <= hl; z += 64) {
    for (const side of [-1, 1]) {
      const p = project(RUNWAY.x + side * (hw + 3), y + 1.2, RUNWAY.z + z);
      if (!p || p.z > 5200) continue;
      const r = Math.max(1.4, Math.min(6, p.scale * 1.5)) * (1 + Math.sin(time * 3 + z) * 0.12);
      const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 4);
      glow.addColorStop(0, 'rgba(255,196,96,0.95)'); glow.addColorStop(1, 'rgba(255,160,60,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(p.x, p.y, r * 4, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Approach light row reaching south of the threshold, plus PAPI boxes.
  for (let z = -hl - 40; z >= -hl - 280; z -= 48) {
    const p = project(RUNWAY.x, y + 1.4, RUNWAY.z + z);
    if (!p || p.z > 5200) continue;
    const r = Math.max(1.6, Math.min(7, p.scale * 1.8));
    const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 4);
    glow.addColorStop(0, 'rgba(255,240,200,0.98)'); glow.addColorStop(1, 'rgba(255,200,110,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(p.x, p.y, r * 4, 0, Math.PI * 2); ctx.fill();
  }
  for (let i = 0; i < 4; i++) {
    const p = project(RUNWAY.x - hw - 14 - i * 7, y + 1.6, RUNWAY.z - hl + 150);
    if (!p) continue;
    ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.8, p.scale * 2), 0, Math.PI * 2);
    ctx.fillStyle = i < 2 ? '#ff6a5c' : '#fff3da'; ctx.fill();
  }
  const num = project(RUNWAY.x, y + 0.4, RUNWAY.z - hl + 86);
  if (num && num.z < 2400) {
    ctx.fillStyle = 'rgba(255,250,235,0.95)';
    ctx.font = `800 ${Math.max(9, num.scale * 17)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.fillText('36', num.x, num.y);
  }
}

function drawRing(ctx, project, ring, active, done, time) {
  const centre = project(ring.x, ring.y, ring.z);
  if (!centre || centre.z > 9000) return;
  const rx = Math.cos(ring.heading), rz = -Math.sin(ring.heading);
  const pts = [];
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const p = project(
      ring.x + rx * Math.cos(a) * ring.radius,
      ring.y + Math.sin(a) * ring.radius,
      ring.z + rz * Math.cos(a) * ring.radius,
    );
    if (p) pts.push(p);
  }
  if (pts.length < 12) return;
  const colour = done ? 'rgba(140,220,170,0.5)' : active ? '#ffb454' : 'rgba(255,205,140,0.55)';
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = active ? 'rgba(255,180,84,0.13)' : 'rgba(255,205,140,0.05)'; ctx.fill();
  ctx.strokeStyle = colour;
  ctx.lineWidth = Math.max(2, Math.min(15, centre.scale * 3.2));
  ctx.shadowColor = active ? 'rgba(255,150,50,0.9)' : 'transparent';
  ctx.shadowBlur = active ? 22 : 0;
  ctx.stroke(); ctx.shadowBlur = 0;
  // Lantern bulbs strung around the hoop.
  for (let i = 0; i < pts.length; i += 4) {
    const p = pts[i];
    const tw = 1 + Math.sin(time * 4 + i) * 0.25;
    ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.6, centre.scale * 1.7) * tw, 0, Math.PI * 2);
    ctx.fillStyle = done ? '#b8ecc8' : '#ffe1a8'; ctx.fill();
  }
  if (active) {
    // A beacon of light so the next ring can be found across the isles.
    const top = project(ring.x, ring.y + 520, ring.z);
    if (top) {
      const beam = ctx.createLinearGradient(centre.x, centre.y, top.x, top.y);
      beam.addColorStop(0, 'rgba(255,180,84,0.5)'); beam.addColorStop(1, 'rgba(255,180,84,0)');
      ctx.strokeStyle = beam; ctx.lineWidth = Math.max(2, centre.scale * 5);
      ctx.beginPath(); ctx.moveTo(centre.x, centre.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    }
  }
}

function drawScenery(ctx, project, s, scenery, time) {
  const items = [];
  const collect = (list, kind, maxDist) => {
    for (const o of list) {
      const d = Math.hypot(o.x - s.x, o.z - s.z);
      if (d < maxDist) items.push({ o, kind, d });
    }
  };
  collect(scenery.trees, 'tree', 3400);
  collect(scenery.houses, 'house', 3800);
  collect(scenery.rocks, 'rock', 2600);
  items.sort((a, b) => b.d - a.d);
  for (const { o, kind } of items) {
    const base = project(o.x, o.h, o.z);
    if (!base) continue;
    const u = base.scale;
    if (kind === 'tree') {
      const hgt = o.s * u;
      if (hgt < 2) continue;
      ctx.fillStyle = o.tone > 0.5 ? '#1f4d33' : '#2a5d3a';
      ctx.beginPath();
      ctx.moveTo(base.x, base.y - hgt);
      ctx.lineTo(base.x - hgt * 0.3, base.y);
      ctx.lineTo(base.x + hgt * 0.3, base.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,170,90,0.35)';
      ctx.beginPath();
      ctx.moveTo(base.x, base.y - hgt);
      ctx.lineTo(base.x + hgt * 0.3, base.y);
      ctx.lineTo(base.x, base.y);
      ctx.closePath(); ctx.fill();
    } else if (kind === 'house') {
      const w = o.w * u, hgt = o.tall * u;
      if (w < 2) continue;
      ctx.fillStyle = '#e8dcc4'; ctx.fillRect(base.x - w / 2, base.y - hgt, w, hgt);
      ctx.fillStyle = '#8c4a3a';
      ctx.beginPath();
      ctx.moveTo(base.x - w * 0.62, base.y - hgt);
      ctx.lineTo(base.x, base.y - hgt - w * 0.34);
      ctx.lineTo(base.x + w * 0.62, base.y - hgt);
      ctx.closePath(); ctx.fill();
      if (w > 7) { // lamplit windows: the villages are awake
        ctx.fillStyle = o.lit > 0.35 ? '#ffd98c' : '#5a6274';
        ctx.fillRect(base.x - w * 0.3, base.y - hgt * 0.62, w * 0.18, hgt * 0.24);
        ctx.fillRect(base.x + w * 0.12, base.y - hgt * 0.62, w * 0.18, hgt * 0.24);
      }
    } else {
      const r = o.s * u;
      if (r < 1.5) continue;
      ctx.fillStyle = '#6d6a72';
      ctx.beginPath(); ctx.ellipse(base.x, base.y - r * 0.3, r, r * 0.55, o.rot, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Drifting cloud banks, warm underneath.
  for (const c of scenery.clouds) {
    const p = project(c.x + Math.sin(time * 0.01 + c.tone * 9) * 60, c.y, c.z);
    if (!p || p.z > 11000) continue;
    const w = c.s * p.scale;
    if (w < 24) continue;
    ctx.fillStyle = 'rgba(250,205,180,0.15)';
    for (const [ox, oy, r] of [[-0.32, 0.04, 0.3], [0, -0.05, 0.42], [0.34, 0.05, 0.28]]) {
      ctx.beginPath(); ctx.ellipse(p.x + ox * w, p.y + oy * w, r * w, r * w * 0.25, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,240,224,0.19)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y - w * 0.07, w * 0.36, w * 0.11, 0, 0, Math.PI * 2); ctx.fill();
  }
}

function drawTrail(ctx, project, s) {
  if (s.trail.length < 4) return;
  ctx.beginPath();
  let started = false;
  for (const t of s.trail) {
    const p = project(t.x, t.y, t.z);
    if (!p) continue;
    if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
  }
  ctx.strokeStyle = 'rgba(255,226,180,0.4)'; ctx.lineWidth = 2.5; ctx.stroke();
}

// The Lanternwing herself, chase view: cream-and-ember mailplane, lantern tips.
function drawAircraft(ctx, W, H, s, time) {
  const cx = W / 2, cy = H * 0.59 + Math.sin(s.pitch) * -46;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-s.roll * 0.92);
  const u = Math.min(W, H * 1.7) / 1060;
  ctx.scale(u, u);
  // Exhaust wisps.
  for (let i = 0; i < 5; i++) {
    const t = (time * 2.2 + i / 5) % 1;
    ctx.beginPath();
    ctx.arc((i % 2 ? 16 : -16) + Math.sin(time * 7 + i) * 6, 66 + t * 90, 5 + t * 15, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(240,230,220,${0.22 * (1 - t) * (0.3 + s.throttle)})`; ctx.fill();
  }
  // Main wing with ember tips and lanterns.
  const wing = (side) => {
    ctx.beginPath();
    ctx.moveTo(side * 26, -6);
    ctx.lineTo(side * 252, 26 + Math.abs(s.roll) * 8);
    ctx.lineTo(side * 262, 44);
    ctx.lineTo(side * 30, 34);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, -10, 0, 48);
    g.addColorStop(0, '#f6ead2'); g.addColorStop(1, '#d9b98a');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(90,55,25,0.55)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(side * 205, 18); ctx.lineTo(side * 252, 26); ctx.lineTo(side * 262, 44); ctx.lineTo(side * 212, 38);
    ctx.closePath(); ctx.fillStyle = '#c94f36'; ctx.fill();
    // Aileron line + registration roundel.
    ctx.strokeStyle = 'rgba(90,55,25,0.4)';
    ctx.beginPath(); ctx.moveTo(side * 60, 24); ctx.lineTo(side * 200, 34); ctx.stroke();
    ctx.beginPath(); ctx.arc(side * 140, 24, 17, 0, Math.PI * 2);
    ctx.fillStyle = '#274b6d'; ctx.fill();
    ctx.beginPath(); ctx.arc(side * 140, 24, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#ffb454'; ctx.fill();
    // Wingtip lantern.
    const lx = side * 258, ly = 36;
    const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, 34);
    const col = side < 0 ? '255,90,80' : '110,255,170';
    glow.addColorStop(0, `rgba(${col},0.95)`); glow.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(lx, ly, 34, 0, Math.PI * 2); ctx.fill();
  };
  wing(-1); wing(1);
  // Tailplane + fin.
  ctx.beginPath();
  ctx.moveTo(-92, 104); ctx.lineTo(92, 104); ctx.lineTo(78, 122); ctx.lineTo(-78, 122);
  ctx.closePath(); ctx.fillStyle = '#e8d3ac'; ctx.fill();
  ctx.strokeStyle = 'rgba(90,55,25,0.5)'; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 58); ctx.lineTo(0, 118); ctx.lineTo(26, 118); ctx.quadraticCurveTo(10, 76, 0, 58);
  ctx.closePath(); ctx.fillStyle = '#c94f36'; ctx.fill();
  // Fuselage, tapered toward the tail, cream over ember cheatline.
  ctx.beginPath();
  ctx.moveTo(-30, -66);
  ctx.quadraticCurveTo(-38, 6, -17, 112);
  ctx.lineTo(17, 112);
  ctx.quadraticCurveTo(38, 6, 30, -66);
  ctx.quadraticCurveTo(0, -84, -30, -66);
  ctx.closePath();
  const body = ctx.createLinearGradient(-38, 0, 38, 0);
  body.addColorStop(0, '#cbb086'); body.addColorStop(0.42, '#f8eed6');
  body.addColorStop(0.58, '#fdf6e4'); body.addColorStop(1, '#bfa075');
  ctx.fillStyle = body; ctx.fill();
  ctx.strokeStyle = 'rgba(90,55,25,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-33, 18); ctx.quadraticCurveTo(0, 30, 33, 18);
  ctx.lineTo(27, 44); ctx.quadraticCurveTo(0, 55, -27, 44);
  ctx.closePath(); ctx.fillStyle = '#c94f36'; ctx.fill();
  // Canopy glass with the pilot's silhouette and lit panel glow.
  ctx.beginPath();
  ctx.ellipse(0, -26, 21, 34, 0, 0, Math.PI * 2);
  const glass = ctx.createLinearGradient(-20, -58, 20, 6);
  glass.addColorStop(0, '#bfe3f2'); glass.addColorStop(0.5, '#4a7ea6'); glass.addColorStop(1, '#274b6d');
  ctx.fillStyle = glass; ctx.fill();
  ctx.strokeStyle = '#5a3a1e'; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -22, 9, 0, Math.PI * 2); ctx.fillStyle = '#2c2118'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -4, 12, 9, 0, 0, Math.PI * 2); ctx.fillStyle = '#3a2c1c'; ctx.fill();
  ctx.fillStyle = 'rgba(255,190,90,0.85)';
  ctx.fillRect(-13, 6, 26, 4);
  // Mail sacks strapped aft, stencilled.
  ctx.fillStyle = '#a97e4f';
  ctx.beginPath(); ctx.ellipse(-14, 74, 11, 15, 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(14, 74, 11, 15, -0.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff3da'; ctx.font = '800 13px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('POST', 0, 70);
  ctx.fillStyle = '#5a3a1e'; ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText('LW-36', 0, 102);
  // Gear legs and spats when down.
  if (s.gear) {
    for (const side of [-1, 1]) {
      ctx.strokeStyle = '#4a4038'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(side * 24, 30); ctx.lineTo(side * 44, 78); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(side * 46, 88, 10, 17, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#33383f'; ctx.fill();
      ctx.beginPath(); ctx.arc(side * 46, 88, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#c9c2b4'; ctx.fill();
    }
  }
  // Propeller disc at the nose, blurred by rpm.
  const rpm = 0.25 + s.throttle * 0.75;
  ctx.beginPath(); ctx.ellipse(0, -74, 86, 15, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(230,235,240,${0.1 + rpm * 0.16})`; ctx.fill();
  ctx.strokeStyle = `rgba(240,245,250,${0.25 + rpm * 0.3})`; ctx.lineWidth = 2; ctx.stroke();
  const blade = time * (6 + s.throttle * 46);
  ctx.strokeStyle = 'rgba(60,44,28,0.75)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(Math.cos(blade) * -80, -74 + Math.sin(blade) * 12);
  ctx.lineTo(Math.cos(blade) * 80, -74 - Math.sin(blade) * 12);
  ctx.stroke(); ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.arc(0, -74, 9, 0, Math.PI * 2); ctx.fillStyle = '#c94f36'; ctx.fill();
  ctx.restore();
}

function drawCockpitFrame(ctx, W, H, s, time) {
  // Nose and prop arc.
  ctx.beginPath();
  ctx.moveTo(W * 0.36, H); ctx.quadraticCurveTo(W * 0.5, H * 0.6, W * 0.64, H);
  ctx.closePath();
  const nose = ctx.createLinearGradient(W * 0.36, 0, W * 0.64, 0);
  nose.addColorStop(0, '#bfa075'); nose.addColorStop(0.5, '#f8eed6'); nose.addColorStop(1, '#bfa075');
  ctx.fillStyle = nose; ctx.fill();
  ctx.beginPath(); ctx.ellipse(W / 2, H * 0.66, W * 0.17, H * 0.05, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(230,235,240,${0.08 + s.throttle * 0.14})`; ctx.fill();
  void time;
  // Windscreen pillars and coaming.
  ctx.fillStyle = '#241a12';
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, H * 0.52); ctx.lineTo(W * 0.09, H * 0.78); ctx.lineTo(W * 0.13, H);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W, H); ctx.lineTo(W, H * 0.52); ctx.lineTo(W * 0.91, H * 0.78); ctx.lineTo(W * 0.87, H);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, W, H * 0.045);
}

export function drawScene(ctx, W, H, s, scenery, mode, time) {
  drawSky(ctx, W, H, s, time);
  // Sea/land base under the terrain mesh so near-field gaps never show sky.
  const horizonY = H / 2 + Math.sin(s.pitch) * H * 0.85;
  const base = ctx.createLinearGradient(0, horizonY, 0, H);
  base.addColorStop(0, '#7a5a68'); base.addColorStop(0.25, '#2e5a72'); base.addColorStop(1, '#1d4258');
  ctx.fillStyle = base; ctx.fillRect(0, Math.max(0, horizonY), W, H);
  const cam = makeCamera(s, mode);
  const project = projector(cam, W, H);
  drawTerrain(ctx, project, s);
  drawRunway(ctx, project, time);
  drawScenery(ctx, project, s, scenery, time);
  for (let i = s.mission.rings.length - 1; i >= 0; i--) {
    if (i >= s.ring) drawRing(ctx, project, ringAt(s.mission, i), i === s.ring, false, time);
  }
  drawTrail(ctx, project, s);
  if (mode === 'cockpit') drawCockpitFrame(ctx, W, H, s, time);
  else drawAircraft(ctx, W, H, s, time);
  return project;
}
