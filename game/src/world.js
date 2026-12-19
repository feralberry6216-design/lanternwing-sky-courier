// world.js — the Ember Isles: heightfield terrain, runway, villages, rings.
// Coordinates: x east, z north, y up, all in metres. Heading 0 faces north (+z).

export const RUNWAY = { x: 0, z: 0, length: 640, width: 34, heading: 0, elevation: 26 };

const ISLANDS = [
  { x: 0, z: 0, r: 1500, h: 120 },        // home island (flattened near the strip)
  { x: -2600, z: 1900, r: 1300, h: 300 }, // pine island, west
  { x: 2400, z: 2600, r: 1500, h: 380 },  // high island, north-east
  { x: 900, z: 4700, r: 1100, h: 240 },   // far north islet
  { x: -1900, z: -2400, r: 1200, h: 210 },// south-west village island
  { x: 2900, z: -1500, r: 1250, h: 260 }, // south-east island
  { x: -4200, z: -300, r: 900, h: 170 },
  { x: 4600, z: 900, r: 950, h: 190 },
  { x: -800, z: 6800, r: 1000, h: 220 },
];

function ridgeNoise(x, z) {
  return Math.sin(x * 0.0016 + z * 0.0009) * 14
    + Math.sin(x * 0.0042 - z * 0.0031) * 7
    + Math.sin((x + z) * 0.009) * 3;
}

export function terrainHeight(x, z) {
  let h = -26;
  for (const isle of ISLANDS) {
    const dx = x - isle.x, dz = z - isle.z;
    const d2 = (dx * dx + dz * dz) / (isle.r * isle.r);
    if (d2 < 2.6) h = Math.max(h, isle.h * Math.exp(-d2 * 1.55) - 24 + ridgeNoise(x, z) * Math.min(1, Math.exp(-d2)));
  }
  // Flatten a plateau for the home airfield so the strip sits on honest ground.
  const dx = Math.abs(x - RUNWAY.x), dz = Math.abs(z - RUNWAY.z);
  let flat = Math.max(0, Math.min(1, (1 - Math.max(dx / 430, dz / 640)) * 2.2));
  flat = flat * flat * (3 - 2 * flat);
  if (flat > 0) h = h * (1 - flat) + RUNWAY.elevation * flat;
  return h;
}

export function isOverRunway(x, z) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.width / 2 + 4
    && Math.abs(z - RUNWAY.z) <= RUNWAY.length / 2;
}

// Deterministic scatter so every sortie flies the same archipelago.
function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export const VILLAGES = [
  { name: 'Emberwick', x: 520, z: 420 },
  { name: 'Pinehollow', x: -2500, z: 1750 },
  { name: 'Highmarsh', x: 2250, z: 2450 },
  { name: 'Saltmere', x: -1800, z: -2250 },
  { name: 'Gullhaven', x: 2750, z: -1350 },
  { name: 'Northlight', x: 850, z: 4550 },
];

export function buildScenery() {
  const rand = seeded(20261219);
  const trees = [], houses = [], rocks = [], lamps = [];
  for (let i = 0; i < 2600 && trees.length < 900; i++) {
    const x = (rand() - 0.5) * 12000, z = (rand() - 0.5) * 15000 + 1200;
    const h = terrainHeight(x, z);
    if (h > 30 && h < 300 && !isOverRunway(x, z) && Math.abs(x) > 90) {
      trees.push({ x, z, h, s: 9 + rand() * 13, tone: rand() });
    }
  }
  for (const v of VILLAGES) {
    for (let i = 0; i < 26; i++) {
      const x = v.x + (rand() - 0.5) * 420, z = v.z + (rand() - 0.5) * 420;
      const h = terrainHeight(x, z);
      if (h > 8) houses.push({ x, z, h, w: 16 + rand() * 16, d: 14 + rand() * 14, tall: 10 + rand() * 12, rot: rand() * Math.PI, lit: rand() });
    }
    lamps.push({ x: v.x, z: v.z, h: terrainHeight(v.x, v.z) });
  }
  for (let i = 0; i < 700 && rocks.length < 160; i++) {
    const x = (rand() - 0.5) * 12000, z = (rand() - 0.5) * 15000 + 1200;
    const h = terrainHeight(x, z);
    if (h > -6 && h < 60) rocks.push({ x, z, h, s: 6 + rand() * 16, rot: rand() * Math.PI });
  }
  const clouds = [];
  for (let i = 0; i < 90; i++) {
    clouds.push({ x: (rand() - 0.5) * 16000, z: (rand() - 0.5) * 18000 + 1500, y: 620 + rand() * 520, s: 260 + rand() * 520, tone: rand() });
  }
  return { trees, houses, rocks, lamps, clouds };
}

export const MISSIONS = [
  {
    id: 'lantern-run', name: 'Lantern Run', wind: 2.5, fuel: 100,
    brief: 'Thread 8 lantern rings in order, then land on runway 36.',
    rings: [
      [0, 240, 1500], [-700, 330, 2600], [-1900, 430, 2100], [-2400, 380, 700],
      [-1300, 300, -500], [300, 360, -1400], [1700, 430, -700], [1500, 320, 900],
    ],
  },
  {
    id: 'island-post', name: 'Island Post', wind: 3.5, fuel: 100,
    brief: 'Swoop through the beacon hoop above each village, then land.',
    rings: [
      [520, 210, 420], [-2500, 470, 1750], [2250, 560, 2450], [850, 420, 4550],
      [-1800, 360, -2250], [2750, 420, -1350],
    ],
  },
  {
    id: 'gale-slalom', name: 'Gale Slalom', wind: 9, fuel: 92,
    brief: '10 rings in a crosswind gale. Watch the drift, keep speed on.',
    rings: [
      [500, 200, 1300], [-500, 300, 2200], [600, 420, 3100], [-800, 520, 4000],
      [300, 460, 5000], [1600, 380, 4200], [2300, 300, 3000], [1800, 240, 1700],
      [700, 200, 600], [-300, 260, -700],
    ],
  },
];

export function ringAt(mission, index) {
  const r = mission.rings[index];
  if (!r) return null;
  const next = mission.rings[index + 1] || [RUNWAY.x, RUNWAY.elevation + 60, RUNWAY.z - 500];
  const prev = mission.rings[index - 1] || [RUNWAY.x, RUNWAY.elevation + 40, RUNWAY.z];
  return {
    x: r[0], y: r[1], z: r[2], radius: 46,
    heading: Math.atan2(next[0] - prev[0], next[2] - prev[2]),
  };
}
