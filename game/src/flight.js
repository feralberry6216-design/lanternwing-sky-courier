// flight.js — Lanternwing's flight model, sortie state and scoring.
// Arcade-honest: lift needs speed, turns bleed energy, stalls bite, fuel and
// hull turn every sortie into decisions.

import { RUNWAY, terrainHeight, isOverRunway, ringAt } from './world.js';

export const STALL_SPEED = 26;      // m/s, flaps lower it
export const MAX_SPEED = 118;

export function newSortie(mission) {
  return {
    mission,
    phase: 'brief',                 // brief | flying | landed | crashed | ditched
    x: RUNWAY.x, y: RUNWAY.elevation + 3, z: RUNWAY.z - RUNWAY.length / 2 + 70,
    heading: 0, pitch: 0, roll: 0, speed: 0, vertical: 0,
    throttle: 0, flaps: false, gear: true, boost: false,
    fuel: mission.fuel, hull: 100,
    ring: 0, ringsHit: 0, score: 0, time: 0, airTime: 0,
    airborne: false, stall: false, warning: '', message: '', messageAt: -9,
    touchdown: null, gust: 0, windDir: 0.9, bestCombo: 0, combo: 0,
    trail: [],
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export function angleWrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function say(s, text) { s.message = text; s.messageAt = s.time; }

// controls: {pitch -1..1 (pull +), roll -1..1, rudder, throttleDelta, brake}
export function stepFlight(s, c, dt) {
  if (s.phase !== 'flying') return;
  s.time += dt;
  s.gust = Math.sin(s.time * 0.55) * 0.6 + Math.sin(s.time * 1.7 + 2) * 0.4;

  s.throttle = clamp(s.throttle + c.throttleDelta * dt * 0.55, 0, 1);
  if (s.fuel <= 0) { s.throttle = 0; s.warning = 'FUEL EMPTY — GLIDE HOME'; }

  const authority = clamp(s.speed / 55, 0.25, 1.15);
  const targetRoll = c.roll * 1.05;
  s.roll += (targetRoll - s.roll) * Math.min(1, dt * 3.2);
  const pitchRate = c.pitch * 0.62 * authority;
  s.pitch = clamp(s.pitch + pitchRate * dt - s.pitch * dt * 0.22, -0.62, 0.58);

  // Coordinated turn from bank, plus a little rudder.
  const turnRate = (Math.tan(clamp(s.roll, -1.1, 1.1)) * 9.81) / Math.max(28, s.speed)
    + c.rudder * 0.16 * authority;
  if (s.airborne) s.heading = angleWrap(s.heading + turnRate * dt);
  else s.heading = angleWrap(s.heading + c.rudder * 0.35 * dt * clamp(s.speed / 20, 0, 1));

  // Energy: thrust, drag, gravity along the flight path, flap/gear drag.
  const boost = s.boost && s.fuel > 0 ? 1.35 : 1;
  const thrust = s.throttle * 15.5 * boost;
  const drag = 0.0016 * s.speed * s.speed + (s.flaps ? 1.6 : 0) + (s.gear ? 0.8 : 0)
    + Math.abs(s.roll) * 1.1;
  const gravity = -Math.sin(s.pitch) * 9.81;
  s.speed = clamp(s.speed + (thrust - drag + gravity) * dt, 0, MAX_SPEED);
  if (c.brake && !s.airborne) s.speed = Math.max(0, s.speed - 16 * dt);

  const stallAt = s.flaps ? STALL_SPEED - 6 : STALL_SPEED;
  s.stall = s.airborne && s.speed < stallAt;
  if (s.stall) { s.warning = 'STALL — NOSE DOWN, ADD POWER'; s.pitch -= dt * 0.5; }
  else if (s.fuel > 0) s.warning = s.fuel < 18 ? 'LOW FUEL' : (s.hull < 35 ? 'HULL CRITICAL' : '');

  const lift = clamp((s.speed - stallAt * 0.72) / 34, 0, 1);
  s.vertical = Math.sin(s.pitch) * s.speed * lift - (s.stall ? 13 : 0)
    + (s.airborne ? 0 : 0);
  if (!s.airborne) s.vertical = Math.max(0, s.vertical);

  const wind = s.mission.wind * (1 + s.gust * 0.45);
  const vx = Math.sin(s.heading) * Math.cos(s.pitch) * s.speed + Math.sin(s.windDir) * wind * (s.airborne ? 1 : 0);
  const vz = Math.cos(s.heading) * Math.cos(s.pitch) * s.speed + Math.cos(s.windDir) * wind * (s.airborne ? 1 : 0);
  s.x += vx * dt; s.z += vz * dt; s.y += s.vertical * dt;
  s.y = Math.min(s.y, 1600);

  // Fuel burn rewards throttle discipline; boost is thirsty.
  if (s.throttle > 0.02) s.fuel = Math.max(0, s.fuel - dt * (0.32 + s.throttle * 0.95) * (s.boost ? 1.9 : 1));

  const ground = Math.max(terrainHeight(s.x, s.z), 0);
  const gearClearance = s.gear ? 3 : 1.2;
  if (!s.airborne && s.speed > stallAt && s.pitch > 0.05 && s.vertical > 1.5) {
    s.airborne = true; say(s, 'Airborne — climb out, courier');
  }
  if (s.airborne) {
    s.airTime += dt;
    if (s.y <= ground + gearClearance) touchDown(s, ground, gearClearance);
  } else {
    s.y = ground + gearClearance;
    if (s.speed > 4 && !isOverRunway(s.x, s.z) && ground > 2) {
      s.hull -= dt * 4; // rough-field rolling shakes her apart
      if (s.hull <= 0) crash(s, 'She broke up rolling over rough ground.');
    }
  }

  checkRing(s);
  s.trail.push({ x: s.x, y: s.y, z: s.z });
  if (s.trail.length > 90) s.trail.shift();
}

function checkRing(s) {
  const ring = ringAt(s.mission, s.ring);
  if (!ring || !s.airborne) return;
  const dx = s.x - ring.x, dy = s.y - ring.y, dz = s.z - ring.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < ring.radius) {
    s.ringsHit += 1; s.ring += 1; s.combo += 1;
    s.bestCombo = Math.max(s.bestCombo, s.combo);
    const centred = dist < ring.radius * 0.45;
    const points = centred ? 300 : 180;
    s.score += points + Math.round(clamp(s.fuel, 0, 100));
    s.fuel = Math.min(100, s.fuel + 4); // village lantern oil, a courier's perk
    say(s, centred ? `Dead centre! +${points}` : `Ring ${s.ringsHit} threaded +${points}`);
    s.justRing = s.time;
    if (s.ring >= s.mission.rings.length) say(s, 'All rings done — land on runway 36');
  }
}

function touchDown(s, ground, clearance) {
  const sink = -s.vertical;
  const onStrip = isOverRunway(s.x, s.z);
  const aligned = Math.abs(angleWrap(s.heading)) < 0.35 || Math.abs(angleWrap(s.heading - Math.PI)) < 0.35;
  s.y = ground + clearance;
  s.touchdown = { sink, speed: s.speed, onStrip, aligned, gear: s.gear };
  if (ground <= 0.5 && !onStrip) {
    s.phase = 'ditched'; s.hull = Math.min(s.hull, 40);
    say(s, 'Ditched in the shallows — post is soggy, pilot is fine');
    return;
  }
  let damage = 0;
  if (sink > 7) damage += (sink - 7) * 9;
  if (!s.gear) damage += 34;
  if (!onStrip) damage += 16;
  if (Math.abs(s.roll) > 0.35) damage += 18;
  s.hull -= damage;
  s.airborne = false; s.pitch = Math.min(s.pitch, 0.04); s.roll *= 0.3; s.combo = 0;
  if (s.hull <= 0 || sink > 16) { crash(s, 'The landing was more arrival than landing.'); return; }
  if (onStrip && s.ring >= s.mission.rings.length) {
    s.phase = 'landed';
    const grade = sink < 2.2 && aligned && s.gear ? 'Silk landing' : sink < 4.5 ? 'Firm but fair' : 'Bounced her in';
    s.landingGrade = grade;
    s.score += grade === 'Silk landing' ? 600 : grade === 'Firm but fair' ? 350 : 150;
    s.score += Math.round(s.fuel * 4 + s.hull * 3);
    say(s, `${grade} — post delivered`);
  } else if (onStrip) {
    say(s, 'Touch-and-go! Rings still waiting — throttle up');
  } else {
    say(s, damage > 12 ? 'Rough field landing — hull groaning' : 'Field landing — roll her around and go');
  }
}

function crash(s, why) {
  s.phase = 'crashed'; s.hull = 0; s.crashWhy = why; say(s, why);
}

export function nextTarget(s) {
  const ring = ringAt(s.mission, s.ring);
  if (ring) return { ...ring, label: `RING ${s.ring + 1}/${s.mission.rings.length}` };
  return { x: RUNWAY.x, y: RUNWAY.elevation + 30, z: RUNWAY.z - 200, radius: 60, heading: 0, label: 'LAND · RWY 36' };
}

export function headingDeg(s) {
  return ((s.heading * 180 / Math.PI) % 360 + 360) % 360;
}
