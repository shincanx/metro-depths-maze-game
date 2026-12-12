// maze-gen.js — seeded station generation for Metro Depths.
// A recursive-backtracker maze on a cell grid, expanded to a tile grid
// (odd coordinates are walkable cells, even coordinates are walls), then
// "braided" by knocking out a few walls so loops give route choices.
// Special tiles (exit, tokens, card, gates, floods, valve, one-ways) are
// placed with breadth-first distances so every station is solvable and
// the card always sits on the player's side of its turnstile gate.

export function makeRng(seed) {
  let s = seed >>> 0;
  return function nextRandom() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const DIRS = [
  { x: 1, y: 0, name: 'east' },
  { x: -1, y: 0, name: 'west' },
  { x: 0, y: 1, name: 'south' },
  { x: 0, y: -1, name: 'north' },
];

export function tileKey(x, y) {
  return x + ',' + y;
}

function carveCells(cfg, rng) {
  const { cellsWide: cw, cellsHigh: ch } = cfg;
  const visited = new Set(['0,0']);
  const stack = [{ x: 0, y: 0 }];
  const openWalls = new Set(); // tile keys of knocked-through walls
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = DIRS
      .map((d) => ({ d, nx: cur.x + d.x, ny: cur.y + d.y }))
      .filter((o) => o.nx >= 0 && o.ny >= 0 && o.nx < cw && o.ny < ch && !visited.has(o.nx + ',' + o.ny));
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const pick = options[Math.floor(rng() * options.length)];
    openWalls.add(tileKey(cur.x * 2 + 1 + pick.d.x, cur.y * 2 + 1 + pick.d.y));
    visited.add(pick.nx + ',' + pick.ny);
    stack.push({ x: pick.nx, y: pick.ny });
  }
  return openWalls;
}

function buildTiles(cfg, openWalls) {
  const w = cfg.cellsWide * 2 + 1;
  const h = cfg.cellsHigh * 2 + 1;
  const walls = new Set();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const isCell = x % 2 === 1 && y % 2 === 1;
      if (!isCell && !openWalls.has(tileKey(x, y))) walls.add(tileKey(x, y));
    }
  }
  return { w, h, walls };
}

function braidLoops(cfg, tiles, rng) {
  // Knock out interior walls that join two corridors, creating loops.
  const candidates = [];
  for (let y = 1; y < tiles.h - 1; y++) {
    for (let x = 1; x < tiles.w - 1; x++) {
      if (!tiles.walls.has(tileKey(x, y))) continue;
      const horiz = !tiles.walls.has(tileKey(x - 1, y)) && !tiles.walls.has(tileKey(x + 1, y));
      const vert = !tiles.walls.has(tileKey(x, y - 1)) && !tiles.walls.has(tileKey(x, y + 1));
      if (horiz !== vert) candidates.push({ x, y });
    }
  }
  shuffle(candidates, rng);
  const opened = candidates.slice(0, cfg.braid);
  for (const c of opened) tiles.walls.delete(tileKey(c.x, c.y));
  return opened;
}

export function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// Breadth-first distances over walkable tiles. `blocked` is a Set of tile
// keys treated as walls (used to keep the card reachable before its gate).
export function bfsDistances(tiles, from, blocked = new Set()) {
  const dist = new Map([[tileKey(from.x, from.y), 0]]);
  const queue = [from];
  while (queue.length > 0) {
    const cur = queue.shift();
    const d = dist.get(tileKey(cur.x, cur.y));
    for (const dir of DIRS) {
      const nx = cur.x + dir.x;
      const ny = cur.y + dir.y;
      const key = tileKey(nx, ny);
      if (dist.has(key) || tiles.walls.has(key) || blocked.has(key)) continue;
      dist.set(key, d + 1);
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

export function bfsPath(tiles, from, to, passable) {
  const prev = new Map([[tileKey(from.x, from.y), null]]);
  const queue = [from];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.x === to.x && cur.y === to.y) break;
    for (const dir of DIRS) {
      const nxt = { x: cur.x + dir.x, y: cur.y + dir.y };
      const key = tileKey(nxt.x, nxt.y);
      if (prev.has(key) || !passable(cur, nxt, dir)) continue;
      prev.set(key, cur);
      queue.push(nxt);
    }
  }
  if (!prev.has(tileKey(to.x, to.y))) return null;
  const path = [];
  let cur = to;
  while (cur) {
    path.unshift(cur);
    cur = prev.get(tileKey(cur.x, cur.y));
  }
  return path;
}

function farthestTile(dist) {
  let best = null;
  let bestD = -1;
  for (const [key, d] of dist) {
    if (d > bestD) {
      bestD = d;
      const [x, y] = key.split(',').map(Number);
      best = { x, y };
    }
  }
  return best;
}

function corridorDegree(tiles, x, y) {
  return DIRS.filter((d) => !tiles.walls.has(tileKey(x + d.x, y + d.y))).length;
}

export function generateStation(cfg) {
  const rng = makeRng(cfg.seed);
  const tiles = buildTiles(cfg, carveCells(cfg, rng));
  const braidOpened = braidLoops(cfg, tiles, rng);

  const start = { x: 1, y: 1 };
  const distFromStart = bfsDistances(tiles, start);
  const exit = farthestTile(distFromStart);
  let solution = bfsPath(tiles, start, exit, (a, b) => !tiles.walls.has(tileKey(b.x, b.y)));
  let onSolution = new Set(solution.map((p) => tileKey(p.x, p.y)));

  // Turnstile gates sit on the solution route; each card is placed in a
  // side branch the player can reach without passing any gate.
  const gates = [];
  const gateKeys = new Set();
  // A turnstile only matters if it truly blocks the way out: pick solution
  // tiles whose removal disconnects start from exit (articulation tiles),
  // so braided loop corridors cannot simply bypass the card hunt.
  const articulation = solution.filter((p, idx) => {
    if (idx < solution.length * 0.3 || idx > solution.length - 3) return false;
    const blocked = new Set([tileKey(p.x, p.y)]);
    return !bfsDistances(tiles, start, blocked).has(tileKey(exit.x, exit.y));
  });
  for (let i = 0; i < cfg.gates; i++) {
    const pool = articulation.length > 0 ? articulation : solution;
    const at = Math.floor(pool.length * (cfg.gates === 1 ? 0.55 : 0.3 + i * 0.45));
    for (let off = 0; off < pool.length; off++) {
      const p = pool[Math.min(pool.length - 1, at + off)];
      const key = tileKey(p.x, p.y);
      if (p && !gateKeys.has(key)) {
        gates.push({ x: p.x, y: p.y, open: false });
        gateKeys.add(key);
        break;
      }
    }
  }
  // Seal loop corridors that bypass a turnstile: while a gate-free route
  // to the exit exists, re-wall one braided opening on that route. The
  // card hunt is then genuinely mandatory. Sealing for one gate can make
  // another gate bypassable, so relocate any such gate onto a tile that
  // is an articulation point of the sealed maze and seal again.
  const braidKeys = new Set(braidOpened.map((c) => tileKey(c.x, c.y)));
  const bypassOf = (gate) => bfsPath(tiles, start, exit, (a, b) =>
    !tiles.walls.has(tileKey(b.x, b.y)) && !(b.x === gate.x && b.y === gate.y));
  const sealBypasses = (gate) => {
    for (let guard = 0; guard < 24; guard++) {
      const bypass = bypassOf(gate);
      if (!bypass) return;
      const sealable = bypass.find((p) => braidKeys.has(tileKey(p.x, p.y)));
      if (!sealable) return;
      tiles.walls.add(tileKey(sealable.x, sealable.y));
      braidKeys.delete(tileKey(sealable.x, sealable.y));
    }
  };
  for (const gate of gates) sealBypasses(gate);
  for (const gate of gates) {
    if (!bypassOf(gate)) continue;
    const route = bfsPath(tiles, start, exit, (a, b) => !tiles.walls.has(tileKey(b.x, b.y))) || [];
    const spot = route.find((p, idx) => idx > route.length * 0.35 && idx < route.length - 2
      && !gateKeys.has(tileKey(p.x, p.y))
      && !bfsDistances(tiles, start, new Set([tileKey(p.x, p.y)])).has(tileKey(exit.x, exit.y)));
    if (spot) {
      gateKeys.delete(tileKey(gate.x, gate.y));
      gate.x = spot.x;
      gate.y = spot.y;
      gateKeys.add(tileKey(gate.x, gate.y));
      sealBypasses(gate);
    }
  }
  // Sealing may have closed a shortcut the old solution used; recompute.
  solution = bfsPath(tiles, start, exit, (a, b) => !tiles.walls.has(tileKey(b.x, b.y))) || solution;
  onSolution = new Set(solution.map((p) => tileKey(p.x, p.y)));
  const reachableNoGate = bfsDistances(tiles, start, gateKeys);
  const cardSpots = [];
  for (const [key, d] of reachableNoGate) {
    const [x, y] = key.split(',').map(Number);
    if (d > 6 && !onSolution.has(key) && corridorDegree(tiles, x, y) === 1) cardSpots.push({ x, y, d });
  }
  cardSpots.sort((a, b) => b.d - a.d);
  const card = cardSpots.length > 0
    ? { x: cardSpots[0].x, y: cardSpots[0].y, taken: false }
    : { x: start.x + 2, y: start.y, taken: false };

  const used = new Set([tileKey(start.x, start.y), tileKey(exit.x, exit.y), tileKey(card.x, card.y), ...gateKeys]);
  const deadEnds = [];
  const corridors = [];
  for (const [key, d] of distFromStart) {
    if (used.has(key) || d < 4 || tiles.walls.has(key)) continue;
    const [x, y] = key.split(',').map(Number);
    corridors.push({ x, y, d });
    if (corridorDegree(tiles, x, y) === 1) deadEnds.push({ x, y, d });
  }
  shuffle(deadEnds, rng);
  shuffle(corridors, rng);

  // Tokens reward exploring dead ends first, then far corridors.
  const tokens = [];
  for (const spot of [...deadEnds, ...corridors]) {
    if (tokens.length >= cfg.tokens) break;
    const key = tileKey(spot.x, spot.y);
    if (used.has(key)) continue;
    used.add(key);
    tokens.push({ x: spot.x, y: spot.y, taken: false });
  }

  // Flooded track: corridor tiles, some on the solution so the valve matters.
  const floods = new Set();
  const floodSpots = corridors.filter((c) => !used.has(tileKey(c.x, c.y)));
  for (const spot of floodSpots) {
    if (floods.size >= cfg.floods) break;
    floods.add(tileKey(spot.x, spot.y));
    used.add(tileKey(spot.x, spot.y));
  }
  let valve = null;
  if (cfg.floods > 0) {
    const valveSpot = deadEnds.find((s) => !used.has(tileKey(s.x, s.y)))
      || corridors.find((s) => !used.has(tileKey(s.x, s.y)));
    if (valveSpot) {
      valve = { x: valveSpot.x, y: valveSpot.y, turned: false };
      used.add(tileKey(valve.x, valve.y));
    }
  }

  // One-way gates: only kept where the station stays solvable with the
  // direction enforced (checked with a directed BFS both ways).
  const oneWays = [];
  if (cfg.oneWays > 0) {
    const spots = corridors.filter((c) => !used.has(tileKey(c.x, c.y)) && corridorDegree(tiles, c.x, c.y) >= 3);
    for (const spot of spots) {
      if (oneWays.length >= cfg.oneWays) break;
      const dir = DIRS[Math.floor(rng() * DIRS.length)];
      if (tiles.walls.has(tileKey(spot.x + dir.x, spot.y + dir.y))) continue;
      const trial = [...oneWays, { x: spot.x, y: spot.y, dx: dir.x, dy: dir.y }];
      if (directedSolvable(tiles, start, exit, card, gateKeys, trial)) {
        oneWays.push(trial[trial.length - 1]);
        used.add(tileKey(spot.x, spot.y));
      }
    }
  }

  return { tiles, start, exit, solution, gates, card, tokens, floods, valve, oneWays };
}

function directedSolvable(tiles, start, exit, card, gateKeys, oneWays) {
  const oneWayAt = new Map(oneWays.map((o) => [tileKey(o.x, o.y), o]));
  const passable = (a, b, dir) => {
    if (tiles.walls.has(tileKey(b.x, b.y))) return false;
    const gate = oneWayAt.get(tileKey(b.x, b.y));
    if (gate && (gate.dx !== dir.x || gate.dy !== dir.y)) return false;
    const leaving = oneWayAt.get(tileKey(a.x, a.y));
    if (leaving && (leaving.dx !== dir.x || leaving.dy !== dir.y)) return false;
    return true;
  };
  // Card reachable without turnstiles, exit reachable with them open.
  const toCard = bfsPath(tiles, start, card, (a, b, d) => passable(a, b, d) && !gateKeys.has(tileKey(b.x, b.y)));
  const toExit = bfsPath(tiles, start, exit, passable);
  // And from the card itself: a one-way must never strand the card holder.
  const cardToExit = bfsPath(tiles, card, exit, passable);
  return Boolean(toCard && toExit && cardToExit);
}
