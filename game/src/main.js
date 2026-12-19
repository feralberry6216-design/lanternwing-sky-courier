// main.js — Lanternwing sortie flow: brief, fly, debrief. Wires the flight
// model, renderer, HUD, input and procedural audio into one loop.

import { MISSIONS, buildScenery } from './world.js';
import { newSortie, stepFlight } from './flight.js';
import { drawScene } from './render.js';
import { drawHud } from './hud.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
const briefEl = document.getElementById('brief');
const debriefEl = document.getElementById('debrief');
const toastEl = document.getElementById('toast');
const scenery = buildScenery();
const audio = createAudio();

let missionIndex = 0;
let sortie = newSortie(MISSIONS[0]);
let cameraMode = 'chase';
let paused = false;
let debriefShown = false;
let lastRings = 0;
let toastTimer = 0;

function toast(text) {
  toastEl.textContent = text;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2400);
}

function reset(mission) {
  sortie = newSortie(mission);
  debriefShown = false; lastRings = 0; paused = false;
  debriefEl.classList.add('hidden');
}

function launch() {
  audio.unlock();
  reset(MISSIONS[missionIndex]);
  sortie.phase = 'flying';
  sortie.throttle = 0.35;
  briefEl.classList.add('hidden');
  toast(`${sortie.mission.name} — ${sortie.mission.brief}`);
}

function showDebrief() {
  debriefShown = true;
  const s = sortie;
  const titles = {
    landed: 'Post delivered ✉', crashed: 'She came down hard',
    ditched: 'A soggy delivery',
  };
  document.getElementById('debrief-title').textContent = titles[s.phase] || 'Sortie over';
  document.getElementById('debrief-body').textContent =
    s.phase === 'landed'
      ? `${s.landingGrade || 'Landed'} on runway 36 with ${s.ringsHit}/${s.mission.rings.length} rings threaded. The Ember Isles will read their letters by lantern light tonight.`
      : (s.crashWhy || 'The sortie ended early. The islands forgive; the hull remembers.');
  const mins = Math.floor(s.time / 60), secs = String(Math.floor(s.time % 60)).padStart(2, '0');
  document.getElementById('debrief-stats').innerHTML = [
    [s.score, 'Score'], [`${s.ringsHit}/${s.mission.rings.length}`, 'Rings'],
    [`${mins}:${secs}`, 'Sortie time'], [`${Math.round(s.fuel)}%`, 'Fuel left'],
    [`${Math.max(0, Math.round(s.hull))}%`, 'Hull'], [s.bestCombo, 'Best combo'],
  ].map(([v, k]) => `<div><b>${v}</b><span>${k}</span></div>`).join('');
  debriefEl.classList.remove('hidden');
  if (s.phase === 'landed') audio.fanfare(); else audio.thud();
}

document.querySelectorAll('.mission').forEach((btn) => {
  btn.addEventListener('click', () => {
    missionIndex = Number(btn.dataset.mission);
    document.querySelectorAll('.mission').forEach((b) => b.classList.toggle('picked', b === btn));
    reset(MISSIONS[missionIndex]);
  });
});
document.getElementById('launch').addEventListener('click', launch);
document.getElementById('again').addEventListener('click', () => {
  reset(MISSIONS[missionIndex]);
  debriefEl.classList.add('hidden');
  briefEl.classList.remove('hidden');
});

const input = createInput(canvas, {
  onPointer: () => audio.unlock(),
  onKey(code) {
    audio.unlock();
    if (code === 'Enter' && sortie.phase === 'brief') launch();
    if (['Digit1', 'Digit2', 'Digit3'].includes(code) && sortie.phase === 'brief') {
      missionIndex = Number(code.slice(-1)) - 1;
      document.querySelectorAll('.mission').forEach((b, i) => b.classList.toggle('picked', i === missionIndex));
      reset(MISSIONS[missionIndex]);
    }
    if (sortie.phase !== 'flying') return;
    if (code === 'KeyF') { sortie.flaps = !sortie.flaps; toast(sortie.flaps ? 'Flaps down — slower, steadier' : 'Flaps up — clean wing'); }
    if (code === 'KeyG') { sortie.gear = !sortie.gear; toast(sortie.gear ? 'Gear down' : 'Gear up — mind the landing'); }
    if (code === 'KeyC') { cameraMode = cameraMode === 'chase' ? 'cockpit' : 'chase'; toast(`${cameraMode === 'chase' ? 'Chase' : 'Cockpit'} camera`); }
    if (code === 'KeyP') { paused = !paused; toast(paused ? 'Paused' : 'Flying'); }
    if (code === 'KeyM') toast(audio.toggleMute() ? 'Sound off' : 'Sound on');
    if (code === 'KeyR') { launch(); toast('Sortie reset — back on runway 36'); }
  },
});

// Deterministic showcase poses (?shot=cover|ring|cockpit|brief): real game
// states rendered by the same code, used for the entry screenshots.
function applyShot(name) {
  const poses = {
    cover: { mission: 0, x: -170, y: 258, z: 960, heading: 0.1, pitch: 0.04, roll: -0.26, speed: 64, throttle: 0.78, ring: 0, score: 0, gear: false },
    ring: { mission: 0, x: -1610, y: 412, z: 1820, heading: -0.98, pitch: 0.03, roll: 0.4, speed: 71, throttle: 0.84, ring: 2, ringsHit: 2, score: 840, fuel: 81, gear: false },
    cockpit: { mission: 0, x: 14, y: 80, z: -660, heading: -0.02, pitch: -0.07, roll: 0.05, speed: 39, throttle: 0.32, ring: 8, ringsHit: 8, score: 2680, fuel: 34, flaps: true },
    brief: { mission: 1, x: 900, y: 430, z: -700, heading: -0.5, pitch: 0.02, roll: -0.18, speed: 58, throttle: 0.66, ring: 0, gear: false },
  };
  const pose = poses[name];
  if (!pose) return false;
  missionIndex = pose.mission;
  reset(MISSIONS[missionIndex]);
  const { mission: _missionIndex, ...poseState } = pose;
  Object.assign(sortie, poseState, { phase: 'flying', airborne: true, time: 96 });
  sortie.message = name === 'cover' ? 'Lantern Run — thread ring 1'
    : name === 'ring' ? 'Ring 2 threaded +300'
    : name === 'cockpit' ? 'Final approach — runway 36 ahead' : '';
  sortie.messageAt = sortie.time;
  if (name === 'cockpit') cameraMode = 'cockpit';
  if (name === 'brief') { sortie.phase = 'brief'; briefEl.classList.remove('hidden'); }
  else briefEl.classList.add('hidden');
  document.querySelectorAll('.mission').forEach((b, i) => b.classList.toggle('picked', i === missionIndex));
  return true;
}
const shotName = new URLSearchParams(location.search).get('shot');
const showcase = shotName ? applyShot(shotName) : false;

let last = performance.now();
let clock = 12;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  clock += dt;
  if (!showcase && sortie.phase === 'flying' && !paused) {
    const controls = input.read();
    sortie.boost = controls.boost;
    const wasAirborne = sortie.airborne;
    stepFlight(sortie, controls, dt);
    if (sortie.ringsHit > lastRings) { lastRings = sortie.ringsHit; audio.ring(); }
    if (wasAirborne && !sortie.airborne) audio.thud();
    if (['landed', 'crashed', 'ditched'].includes(sortie.phase) && !debriefShown) {
      setTimeout(showDebrief, 900);
      debriefShown = true;
    }
    audio.update(sortie);
  }
  const project = drawScene(ctx, W, H, sortie, scenery, cameraMode, clock);
  if (sortie.phase !== 'brief') drawHud(ctx, W, H, sortie, project, cameraMode);
  if (paused) {
    ctx.fillStyle = 'rgba(10,14,32,0.45)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff3da'; ctx.font = '800 44px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('PAUSED', W / 2, H / 2);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
