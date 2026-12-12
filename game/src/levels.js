// levels.js — the five stations of Metro Depths, easiest first.
// Each station is bigger and adds exactly one new idea, so the difficulty
// curve is readable: gate+card, then floods+valve, then one-way gates,
// then a patrolling inspector, then everything at once.

export const LEVELS = [
  {
    name: 'STATION 1 · HARBOR LINE',
    short: 'Harbor Line',
    cellsWide: 13, cellsHigh: 9, seed: 1201,
    braid: 5, tokens: 8,
    gates: 1, floods: 0, oneWays: 0, inspectors: 0,
    lineColor: '#e63946', parSeconds: 90,
    intro: 'Grab the blue TRANSIT CARD, open the turnstile, reach the EXIT platform!',
  },
  {
    name: 'STATION 2 · FLOODED TUNNELS',
    short: 'Flooded Tunnels',
    cellsWide: 15, cellsHigh: 10, seed: 2402,
    braid: 7, tokens: 10,
    gates: 1, floods: 7, oneWays: 0, inspectors: 0,
    lineColor: '#1d7fd1', parSeconds: 120,
    intro: 'Flooded track costs +3s a splash. Find the VALVE to drain it dry!',
  },
  {
    name: 'STATION 3 · ONE-WAY JUNCTION',
    short: 'One-Way Junction',
    cellsWide: 16, cellsHigh: 11, seed: 3603,
    braid: 10, tokens: 12,
    gates: 1, floods: 6, oneWays: 4, inspectors: 0,
    lineColor: '#2a9d5c', parSeconds: 150,
    intro: 'Orange arrows are ONE-WAY gates. Plan your route before you commit!',
  },
  {
    name: 'STATION 4 · INSPECTOR ON DUTY',
    short: 'Inspector on Duty',
    cellsWide: 18, cellsHigh: 12, seed: 4804,
    braid: 12, tokens: 14,
    gates: 2, floods: 8, oneWays: 4, inspectors: 1,
    lineColor: '#f59e0b', parSeconds: 190,
    intro: 'The INSPECTOR patrols the platforms. Caught = back to the start, +10s!',
  },
  {
    name: 'STATION 5 · LAST TRAIN OUT',
    short: 'Last Train Out',
    cellsWide: 20, cellsHigh: 13, seed: 6005,
    braid: 15, tokens: 16,
    gates: 2, floods: 10, oneWays: 6, inspectors: 2,
    lineColor: '#8b5cf6', parSeconds: 240,
    intro: 'Every hazard, two inspectors, one last train. Run!',
  },
];

export function levelConfig(index) {
  return LEVELS[Math.max(0, Math.min(LEVELS.length - 1, index))];
}
