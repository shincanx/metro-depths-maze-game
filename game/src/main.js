// main.js — Metro Depths game state and loop.
// Owns the run: player movement (smooth tile-to-tile), pickups, turnstile
// gates, floods, one-way rules, inspector patrols, timer/steps/score,
// station progression, and the ?shot= demo states used for screenshots
// (real simulated runs, positioned part-way along a genuine route).

import { LEVELS, levelConfig } from './levels.js';
import { generateStation, bfsPath, tileKey } from './maze-gen.js';
import { drawStation, mazeGeometry, VIEW } from './render.js';
import { drawHeader, drawLineMap, drawSidePanel, drawLegendAndControls, drawFinishBoard, drawPauseBoard } from './hud.js';
import { attachInput } from './input.js';
import { sfx, toggleMute } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);

const state = {
  levelIndex: 0,
  cfg: null,
  station: null,
  player: { x: 1, y: 1, drawX: 1, drawY: 1, facing: { x: 1, y: 0 }, moving: false },
  inspectors: [],
  visited: new Set(),
  explored: new Set(),
  trail: [],
  walkableCount: 1,
  mappedPct: 0,
  steps: 0,
  elapsed: 0,
  tokensGot: 0,
  score: 0,
  hasCard: false,
  drained: false,
  message: '',
  phase: 'playing', // playing | finished | paused
  stars: 0,
  moveQueue: [],
  clickPath: [],
  inspectorTimer: 0,
  bumpFlash: 0,
};

function announce(text) {
  state.message = text;
  if (statusEl) statusEl.textContent = text;
}

function revealAround(x, y) {
  const { w, h } = state.station.tiles;
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (Math.abs(dx) + Math.abs(dy) > 3) continue;
      if (x + dx < 0 || y + dy < 0 || x + dx >= w || y + dy >= h) continue;
      state.explored.add(tileKey(x + dx, y + dy));
    }
  }
  let mapped = 0;
  for (const key of state.explored) {
    if (!state.station.tiles.walls.has(key)) mapped++;
  }
  state.mappedPct = Math.round((mapped / state.walkableCount) * 100);
}

function recomputeScore() {
  const base = state.tokensGot * 100 + state.mappedPct * 2;
  const penalty = Math.floor(state.elapsed) + state.steps;
  state.score = Math.max(0, base + (state.phase === 'finished' ? 500 : 0) - Math.floor(penalty / 4));
}

function loadStation(index) {
  state.levelIndex = Math.max(0, Math.min(LEVELS.length - 1, index));
  state.cfg = levelConfig(state.levelIndex);
  state.station = generateStation(state.cfg);
  const { start, tiles } = state.station;
  state.player = { x: start.x, y: start.y, drawX: start.x, drawY: start.y, facing: { x: 1, y: 0 }, moving: false };
  state.visited = new Set([tileKey(start.x, start.y)]);
  state.explored = new Set();
  state.trail = [{ x: start.x, y: start.y }];
  state.walkableCount = tiles.w * tiles.h - tiles.walls.size;
  state.steps = 0;
  state.elapsed = 0;
  state.tokensGot = 0;
  state.hasCard = false;
  state.drained = false;
  state.phase = 'playing';
  state.moveQueue = [];
  state.clickPath = [];
  state.inspectors = [];
  for (let i = 0; i < state.cfg.inspectors; i++) {
    const spot = state.station.solution[Math.floor(state.station.solution.length * (0.55 + i * 0.25))];
    state.inspectors.push({ x: spot.x, y: spot.y, drawX: spot.x, drawY: spot.y, path: [], wait: i * 1.2 });
  }
  revealAround(start.x, start.y);
  recomputeScore();
  announce(state.cfg.intro);
}

function gateAt(x, y) {
  return state.station.gates.find((g) => g.x === x && g.y === y);
}

function oneWayAt(x, y) {
  return state.station.oneWays.find((o) => o.x === x && o.y === y);
}

// Can the player step from (x,y) in direction dir? Returns a reason string
// when blocked so the HUD can explain the rule that stopped them.
function stepBlockReason(x, y, dir) {
  const nx = x + dir.x;
  const ny = y + dir.y;
  if (state.station.tiles.walls.has(tileKey(nx, ny))) return 'wall';
  const leaving = oneWayAt(x, y);
  if (leaving && (leaving.dx !== dir.x || leaving.dy !== dir.y)) return 'oneway';
  const entering = oneWayAt(nx, ny);
  if (entering && (entering.dx !== dir.x || entering.dy !== dir.y)) return 'oneway';
  const gate = gateAt(nx, ny);
  if (gate && !gate.open && !state.hasCard) return 'gate';
  return null;
}

function passableForPath(a, b) {
  const dir = { x: b.x - a.x, y: b.y - a.y };
  return stepBlockReason(a.x, a.y, dir) === null;
}

function enterTile(x, y, { countStep = true } = {}) {
  const key = tileKey(x, y);
  if (countStep) state.steps++;
  state.visited.add(key);
  state.trail.push({ x, y });
  revealAround(x, y);

  for (const token of state.station.tokens) {
    if (!token.taken && token.x === x && token.y === y) {
      token.taken = true;
      state.tokensGot++;
      sfx.token();
      announce('Token collected! ' + state.tokensGot + ' / ' + state.station.tokens.length + ' — keep heading for the EXIT.');
    }
  }
  const card = state.station.card;
  if (card && !card.taken && card.x === x && card.y === y) {
    card.taken = true;
    state.hasCard = true;
    sfx.card();
    announce('TRANSIT CARD got! Walk into the yellow turnstile GATE to open it.');
  }
  const valve = state.station.valve;
  if (valve && !valve.turned && valve.x === x && valve.y === y) {
    valve.turned = true;
    state.drained = true;
    sfx.valve();
    announce('VALVE turned — the flooded tunnels drain dry. No more splash penalties!');
  }
  if (!state.drained && state.station.floods.has(key)) {
    state.elapsed += 3;
    sfx.splash();
    announce('Splash! Flooded track costs +3 seconds. The red VALVE drains it.');
  }
  const gate = gateAt(x, y);
  if (gate && !gate.open) {
    gate.open = true;
    sfx.gate();
    announce('Turnstile open — card accepted. The EXIT platform is through here!');
  }
  // Dead ends feel like dead ends: a NO SERVICE announcement + time cost
  // is already paid in steps, so just call it out clearly.
  const degree = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]
    .filter((d) => !state.station.tiles.walls.has(tileKey(x + d.x, y + d.y))).length;
  const isSpecial = (card && card.x === x && card.y === y) || (valve && valve.x === x && valve.y === y);
  if (degree === 1 && !isSpecial && !(x === state.station.start.x && y === state.station.start.y)
      && !(x === state.station.exit.x && y === state.station.exit.y)) {
    sfx.deadEnd();
    announce('NO SERVICE — dead-end platform. Wrong turns cost time and steps; backtrack!');
  }
  if (x === state.station.exit.x && y === state.station.exit.y) finishStation();
  recomputeScore();
}

function finishStation() {
  state.phase = 'finished';
  const timeBonus = Math.max(0, state.cfg.parSeconds - state.elapsed);
  const tokenShare = state.tokensGot / Math.max(1, state.station.tokens.length);
  state.stars = 1 + (state.elapsed <= state.cfg.parSeconds ? 1 : 0) + (tokenShare >= 0.5 && timeBonus > 0 ? 1 : 0);
  recomputeScore();
  sfx.win();
  sfx.depart();
  announce('You caught the last train out of ' + state.cfg.short + '!');
}

function tryStep(dir) {
  if (state.phase !== 'playing') return false;
  const p = state.player;
  p.facing = dir;
  const reason = stepBlockReason(p.x, p.y, dir);
  if (reason) {
    state.bumpFlash = 0.18;
    if (reason === 'gate') {
      sfx.locked();
      announce('Turnstile locked! You need the blue TRANSIT CARD first — check a side platform.');
    } else if (reason === 'oneway') {
      sfx.bump();
      announce('ONE-WAY gate — orange arrows only let you through in their direction.');
    } else {
      sfx.bump();
    }
    return false;
  }
  p.x += dir.x;
  p.y += dir.y;
  p.moving = true;
  sfx.step();
  enterTile(p.x, p.y);
  return true;
}

function updateInspectors(dt) {
  state.inspectorTimer += dt;
  for (const insp of state.inspectors) {
    // Smooth glide toward the inspector's current tile.
    insp.drawX += (insp.x - insp.drawX) * Math.min(1, dt * 7);
    insp.drawY += (insp.y - insp.drawY) * Math.min(1, dt * 7);
    if (insp.wait > 0) {
      insp.wait -= dt;
      continue;
    }
    if (state.inspectorTimer < 0.42) continue;
    if (!insp.path || insp.path.length === 0) {
      // Patrol to a random far corridor, then back — a readable beat.
      const solution = state.station.solution;
      const target = solution[Math.floor(Math.random() * solution.length)];
      insp.path = bfsPath(state.station.tiles, insp, target,
        (a, b) => !state.station.tiles.walls.has(tileKey(b.x, b.y))) || [];
      insp.path.shift();
    }
    const next = insp.path.shift();
    if (next) {
      insp.x = next.x;
      insp.y = next.y;
    }
    if (insp.x === state.player.x && insp.y === state.player.y && state.phase === 'playing') {
      sfx.whistle();
      state.elapsed += 10;
      const { start } = state.station;
      state.player.x = start.x;
      state.player.y = start.y;
      state.player.drawX = start.x;
      state.player.drawY = start.y;
      state.clickPath = [];
      announce('CAUGHT by the inspector! Back to START, +10 seconds. Time your crossing!');
      recomputeScore();
    }
  }
  if (state.inspectorTimer >= 0.42) state.inspectorTimer = 0;
}

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (state.phase === 'playing') {
    state.elapsed += dt;
    // Held-key walking: step again as soon as the glide nearly lands.
    const p = state.player;
    const settled = Math.abs(p.drawX - p.x) < 0.18 && Math.abs(p.drawY - p.y) < 0.18;
    if (settled) {
      if (state.clickPath.length > 0) {
        const next = state.clickPath[0];
        const dir = { x: Math.sign(next.x - p.x), y: Math.sign(next.y - p.y) };
        if (tryStep(dir)) state.clickPath.shift();
        else state.clickPath = [];
      } else {
        const held = input.heldDirection();
        if (held) tryStep(held);
        else if (state.moveQueue.length > 0) tryStep(state.moveQueue.shift());
      }
    }
    const flooded = !state.drained && state.station.floods.has(tileKey(p.x, p.y));
    const speed = flooded ? 3.2 : 7.5;
    p.drawX += Math.max(-speed * dt, Math.min(speed * dt, p.x - p.drawX));
    p.drawY += Math.max(-speed * dt, Math.min(speed * dt, p.y - p.drawY));
    p.moving = Math.abs(p.drawX - p.x) > 0.02 || Math.abs(p.drawY - p.y) > 0.02;
    updateInspectors(dt);
    if (state.bumpFlash > 0) state.bumpFlash -= dt;
    recomputeScore();
  }

  draw(now);
  requestAnimationFrame(frame);
}

function draw(now) {
  // Fixed 1280x720 stage stretched to the window: the whole station,
  // HUD and line map are always on screen with no letterbox bars.
  if (canvas.width !== VIEW.width || canvas.height !== VIEW.height) {
    canvas.width = VIEW.width;
    canvas.height = VIEW.height;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  // Background: deep tunnel blue with faint arch rings.
  ctx.fillStyle = '#101a36';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.strokeStyle = 'rgba(120,150,220,0.07)';
  ctx.lineWidth = 26;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.arc(VIEW.width / 2, VIEW.height + 260, 420 + i * 150, Math.PI, Math.PI * 2);
    ctx.stroke();
  }

  drawHeader(ctx, state);
  drawStation(ctx, state, now);
  drawLineMap(ctx, state);
  drawSidePanel(ctx, state);
  drawLegendAndControls(ctx, state);
  if (state.phase === 'finished') drawFinishBoard(ctx, state);
  if (state.phase === 'paused') drawPauseBoard(ctx);
}

const input = attachInput(canvas, {
  onDirection(dir) {
    if (state.phase === 'playing') {
      state.clickPath = [];
      state.moveQueue = [dir];
    }
  },
  onClick(x, y) {
    if (state.phase !== 'playing') return;
    const geo = mazeGeometry(state);
    const tx = Math.floor((x - geo.ox) / geo.tile);
    const ty = Math.floor((y - geo.oy) / geo.tile);
    if (tx < 0 || ty < 0 || tx >= geo.w || ty >= geo.h) return;
    if (state.station.tiles.walls.has(tileKey(tx, ty))) return;
    const path = bfsPath(state.station.tiles, state.player, { x: tx, y: ty }, passableForPath);
    if (path && path.length > 1) {
      state.clickPath = path.slice(1);
      announce('Walking the clicked route — ' + (path.length - 1) + ' steps. Any arrow key takes over.');
    } else if (!path) {
      announce('No open route there yet — a locked turnstile or one-way gate is in the way.');
      sfx.locked();
    }
  },
  onRestart() {
    loadStation(state.levelIndex);
  },
  onPause() {
    if (state.phase === 'playing') state.phase = 'paused';
    else if (state.phase === 'paused') state.phase = 'playing';
  },
  onMute() {
    announce(toggleMute() ? 'Sound off.' : 'Sound on.');
  },
  onConfirm() {
    if (state.phase === 'finished') {
      loadStation(state.levelIndex + 1 < LEVELS.length ? state.levelIndex + 1 : 0);
    }
  },
  onSelectLevel(index) {
    loadStation(index);
  },
});

// --- Demo states for screenshots: genuine simulated runs -----------------
// Walk start -> card -> exit along real paths, applying every tile effect,
// then stop part-way. The render is the untouched game at that moment.
function simulateRun(levelIndex, fraction, extraDetours = 0) {
  loadStation(levelIndex);
  const { start, card, exit } = state.station;
  const toCard = bfsPath(state.station.tiles, start, card,
    (a, b) => !state.station.tiles.walls.has(tileKey(b.x, b.y)) && !gateAt(b.x, b.y));
  const route = [...(toCard || [start])];
  // Optional token detours so the trail shows exploration, not a beeline.
  let cursor = route[route.length - 1];
  const detourTokens = [...state.station.tokens]
    .sort((a, b) => (Math.abs(a.x - cursor.x) + Math.abs(a.y - cursor.y))
      - (Math.abs(b.x - cursor.x) + Math.abs(b.y - cursor.y)))
    .slice(0, extraDetours);
  for (const token of detourTokens) {
    const leg = bfsPath(state.station.tiles, cursor, token, passableForPathAfterCard);
    // Only detour where the exit is still reachable afterwards (one-ways
    // can strand a detour even when the main route is safe).
    const escape = leg && bfsPath(state.station.tiles, token, exit, passableForPathAfterCard);
    if (leg && escape) {
      route.push(...leg.slice(1));
      cursor = token;
    }
  }
  const toExit = bfsPath(state.station.tiles, cursor, exit, passableForPathAfterCard);
  if (toExit) route.push(...toExit.slice(1));

  const stopAt = Math.max(2, Math.floor(route.length * fraction));
  for (let i = 1; i < stopAt && i < route.length; i++) {
    const prev = route[i - 1];
    const cur = route[i];
    state.player.facing = { x: Math.sign(cur.x - prev.x), y: Math.sign(cur.y - prev.y) };
    state.player.x = cur.x;
    state.player.y = cur.y;
    enterTile(cur.x, cur.y);
    if (state.phase === 'finished') break;
  }
  state.player.drawX = state.player.x;
  state.player.drawY = state.player.y;
  // A believable clock: brisk walking plus thinking time per step.
  state.elapsed += state.steps * 0.32;
  recomputeScore();
}

function passableForPathAfterCard(a, b) {
  // During simulation the card is collected en route, so gates pass.
  const dir = { x: b.x - a.x, y: b.y - a.y };
  if (state.station.tiles.walls.has(tileKey(b.x, b.y))) return false;
  const leaving = oneWayAt(a.x, a.y);
  if (leaving && (leaving.dx !== dir.x || leaving.dy !== dir.y)) return false;
  const entering = oneWayAt(b.x, b.y);
  if (entering && (entering.dx !== dir.x || entering.dy !== dir.y)) return false;
  return true;
}

const shot = params.get('shot');
if (shot === 'cover') {
  simulateRun(0, 0.72, 2);
  announce('Card in hand — through the turnstile and on to the green EXIT platform!');
} else if (shot === 'gate') {
  simulateRun(2, 0.66, 2);
  announce('One-way junction: orange arrows commit you. Valve drains the floods.');
} else if (shot === 'map') {
  simulateRun(3, 0.78, 3);
  announce('Inspector on patrol — the line map is nearly complete. EXIT is close!');
} else if (shot === 'finish') {
  simulateRun(1, 1.0, 3);
  if (state.phase !== 'finished') {
    const { exit } = state.station;
    state.player.x = exit.x;
    state.player.y = exit.y;
    state.player.drawX = exit.x;
    state.player.drawY = exit.y;
    enterTile(exit.x, exit.y);
  }
} else {
  loadStation(Math.max(0, Math.min(LEVELS.length - 1, Number(params.get('level') || 1) - 1)));
}

requestAnimationFrame(frame);
