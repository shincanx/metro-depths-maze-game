// render.js — draws the station maze itself: tiled walls, lit corridors,
// the breadcrumb route, tokens, card, turnstiles, floods, one-way arrows,
// inspectors, the commuter, and the big labelled EXIT platform.
// Everything is flat shapes + bold text so the maze reads at thumbnail size.

import { tileKey } from './maze-gen.js';

export const VIEW = { width: 1280, height: 720 };
export const MAZE_BOX = { x: 24, y: 118, w: 856, h: 512 };
export const PANEL_BOX = { x: 904, y: 118, w: 352, h: 512 };

export function mazeGeometry(state) {
  const { w, h } = state.station.tiles;
  const tile = Math.floor(Math.min(MAZE_BOX.w / w, MAZE_BOX.h / h));
  return {
    tile,
    ox: MAZE_BOX.x + Math.floor((MAZE_BOX.w - tile * w) / 2),
    oy: MAZE_BOX.y + Math.floor((MAZE_BOX.h - tile * h) / 2),
    w, h,
  };
}

export function tileCenter(geo, x, y) {
  return { px: geo.ox + (x + 0.5) * geo.tile, py: geo.oy + (y + 0.5) * geo.tile };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawWallsAndFloor(ctx, state, geo) {
  const { tiles } = state.station;
  // Platform slab behind the whole maze.
  ctx.fillStyle = '#f4ecd8';
  roundRect(ctx, geo.ox - 8, geo.oy - 8, geo.w * geo.tile + 16, geo.h * geo.tile + 16, 14);
  ctx.fill();
  ctx.strokeStyle = state.cfg.lineColor;
  ctx.lineWidth = 5;
  ctx.stroke();

  for (let y = 0; y < geo.h; y++) {
    for (let x = 0; x < geo.w; x++) {
      const px = geo.ox + x * geo.tile;
      const py = geo.oy + y * geo.tile;
      if (tiles.walls.has(tileKey(x, y))) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#1b2440' : '#212c4d';
        ctx.fillRect(px, py, geo.tile, geo.tile);
        // Subway tile rivets so walls read as built structure, not void.
        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        const r = Math.max(1.4, geo.tile * 0.055);
        ctx.beginPath();
        ctx.arc(px + geo.tile * 0.28, py + geo.tile * 0.28, r, 0, Math.PI * 2);
        ctx.arc(px + geo.tile * 0.72, py + geo.tile * 0.72, r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = state.visited.has(tileKey(x, y)) ? '#cfe8dd' : '#fdf8ea';
        ctx.fillRect(px, py, geo.tile, geo.tile);
        ctx.strokeStyle = 'rgba(27,36,64,0.08)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, geo.tile - 1, geo.tile - 1);
      }
    }
  }
}

function drawRouteTrail(ctx, state, geo) {
  // The walked route as a metro line: thick teal line with station dots.
  if (state.trail.length < 2) return;
  ctx.strokeStyle = '#0e9594';
  ctx.lineWidth = Math.max(4, geo.tile * 0.22);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  state.trail.forEach((p, i) => {
    const { px, py } = tileCenter(geo, p.x, p.y);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < state.trail.length; i += 6) {
    const { px, py } = tileCenter(geo, state.trail[i].x, state.trail[i].y);
    ctx.beginPath();
    ctx.arc(px, py, Math.max(2.5, geo.tile * 0.11), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFloods(ctx, state, geo, now) {
  if (state.drained) return;
  for (const key of state.station.floods) {
    const [x, y] = key.split(',').map(Number);
    const px = geo.ox + x * geo.tile;
    const py = geo.oy + y * geo.tile;
    ctx.fillStyle = '#2f9be8';
    ctx.fillRect(px + 1, py + 1, geo.tile - 2, geo.tile - 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const waveY = py + geo.tile * (0.42 + 0.08 * Math.sin(now / 300 + x));
    ctx.moveTo(px + 3, waveY);
    ctx.quadraticCurveTo(px + geo.tile / 2, waveY - geo.tile * 0.18, px + geo.tile - 3, waveY);
    ctx.stroke();
  }
}

function drawTokens(ctx, state, geo, now) {
  for (const token of state.station.tokens) {
    if (token.taken) continue;
    const { px, py } = tileCenter(geo, token.x, token.y);
    const bob = Math.sin(now / 260 + token.x * 1.7 + token.y) * geo.tile * 0.05;
    const r = geo.tile * 0.30;
    ctx.fillStyle = '#f7b500';
    ctx.strokeStyle = '#8a5a00';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(px, py + bob, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#8a5a00';
    ctx.font = `900 ${Math.round(r * 1.15)}px Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('M', px, py + bob + 1);
  }
}

function drawCardAndValve(ctx, state, geo, now) {
  const card = state.station.card;
  if (card && !card.taken) {
    const { px, py } = tileCenter(geo, card.x, card.y);
    const w = geo.tile * 0.92;
    const h = geo.tile * 0.62;
    const pulse = 1 + 0.06 * Math.sin(now / 200);
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(pulse, pulse);
    ctx.rotate(-0.12);
    ctx.fillStyle = '#1d7fd1';
    roundRect(ctx, -w / 2, -h / 2, w, h, 5);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(-w / 2 + 4, -h / 2 + 4, w * 0.34, h * 0.34);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.max(9, Math.round(geo.tile * 0.30))}px Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CARD', 2, h * 0.22);
    ctx.restore();
  }
  const valve = state.station.valve;
  if (valve) {
    const { px, py } = tileCenter(geo, valve.x, valve.y);
    const r = geo.tile * 0.34;
    ctx.strokeStyle = valve.turned ? '#9aa3b2' : '#e63946';
    ctx.lineWidth = Math.max(3, geo.tile * 0.13);
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3 + (valve.turned ? 0.8 : 0);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + Math.cos(a) * r, py + Math.sin(a) * r);
      ctx.stroke();
    }
    ctx.fillStyle = valve.turned ? '#9aa3b2' : '#e63946';
    ctx.font = `900 ${Math.max(8, Math.round(geo.tile * 0.26))}px Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('VALVE', px, py + geo.tile * 0.52);
  }
}

function drawGates(ctx, state, geo) {
  for (const gate of state.station.gates) {
    const px = geo.ox + gate.x * geo.tile;
    const py = geo.oy + gate.y * geo.tile;
    if (gate.open) {
      ctx.fillStyle = 'rgba(42,157,92,0.25)';
      ctx.fillRect(px + 1, py + 1, geo.tile - 2, geo.tile - 2);
      continue;
    }
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(px + 1, py + 1, geo.tile - 2, geo.tile - 2);
    ctx.strokeStyle = '#1b2440';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(px + 2, py + 2, geo.tile - 4, geo.tile - 4);
    // Turnstile bars.
    ctx.lineWidth = Math.max(2.5, geo.tile * 0.11);
    ctx.beginPath();
    ctx.moveTo(px + geo.tile * 0.18, py + geo.tile * 0.82);
    ctx.lineTo(px + geo.tile * 0.82, py + geo.tile * 0.18);
    ctx.moveTo(px + geo.tile * 0.18, py + geo.tile * 0.18);
    ctx.lineTo(px + geo.tile * 0.82, py + geo.tile * 0.82);
    ctx.stroke();
    ctx.fillStyle = '#1b2440';
    ctx.font = `900 ${Math.max(8, Math.round(geo.tile * 0.30))}px Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GATE', px + geo.tile / 2, py - geo.tile * 0.22);
  }
  for (const ow of state.station.oneWays) {
    const { px, py } = tileCenter(geo, ow.x, ow.y);
    const s = geo.tile * 0.34;
    ctx.fillStyle = '#ff7b1c';
    ctx.beginPath();
    ctx.moveTo(px + ow.dx * s, py + ow.dy * s);
    ctx.lineTo(px - ow.dy * s * 0.75 - ow.dx * s * 0.4, py + ow.dx * s * 0.75 - ow.dy * s * 0.4);
    ctx.lineTo(px + ow.dy * s * 0.75 - ow.dx * s * 0.4, py - ow.dx * s * 0.75 - ow.dy * s * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#7a3800';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function drawStartAndExit(ctx, state, geo, now) {
  const { start, exit } = state.station;
  // START platform marker.
  let c = tileCenter(geo, start.x, start.y);
  ctx.fillStyle = '#1b2440';
  roundRect(ctx, c.px - geo.tile * 0.95, c.py - geo.tile * 0.34, geo.tile * 1.9, geo.tile * 0.68, 6);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.max(10, Math.round(geo.tile * 0.42))}px Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('START', c.px, c.py + 1);

  // EXIT platform: green cell, pulsing ring, oversized sign spanning walls.
  const ex = geo.ox + exit.x * geo.tile;
  const ey = geo.oy + exit.y * geo.tile;
  ctx.fillStyle = '#17b26a';
  ctx.fillRect(ex, ey, geo.tile, geo.tile);
  c = tileCenter(geo, exit.x, exit.y);
  const pulse = geo.tile * (0.62 + 0.10 * Math.sin(now / 220));
  ctx.strokeStyle = '#17b26a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(c.px, c.py, pulse, 0, Math.PI * 2);
  ctx.stroke();
  const signW = Math.max(104, geo.tile * 3.4);
  const signH = Math.max(34, geo.tile * 1.05);
  const signX = Math.min(Math.max(c.px - signW / 2, MAZE_BOX.x), MAZE_BOX.x + MAZE_BOX.w - signW);
  const signY = ey > MAZE_BOX.y + MAZE_BOX.h / 2 ? ey - signH - 8 : ey + geo.tile + 8;
  ctx.fillStyle = '#0a7a44';
  roundRect(ctx, signX, signY, signW, signH, 8);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.round(signH * 0.62)}px Arial, sans-serif`;
  ctx.fillText('EXIT →', signX + signW / 2, signY + signH / 2 + 1);
  // Train glyph on the exit cell itself.
  ctx.font = `900 ${Math.round(geo.tile * 0.52)}px Arial, sans-serif`;
  ctx.fillText('★', c.px, c.py + 1);
}

function drawInspectors(ctx, state, geo) {
  for (const insp of state.inspectors) {
    const { px, py } = tileCenter(geo, insp.drawX, insp.drawY);
    const r = geo.tile * 0.46;
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(px, py + r * 0.9, r * 0.9, r * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5b21b6';
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Inspector cap + badge.
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.arc(px, py - r * 0.42, r * 0.72, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(r * 0.95)}px Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', px, py + r * 0.28);
  }
}

function drawPlayer(ctx, state, geo, now) {
  const { px, py } = tileCenter(geo, state.player.drawX, state.player.drawY);
  const r = geo.tile * 0.38;
  const bob = state.player.moving ? Math.abs(Math.sin(now / 70)) * geo.tile * 0.06 : 0;
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(px, py + r * 0.95, r * 0.95, r * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  // Commuter: red coat, cream face, direction nose, tiny suitcase.
  ctx.fillStyle = '#e63946';
  ctx.beginPath();
  ctx.arc(px, py - bob, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.fillStyle = '#ffe3c2';
  ctx.beginPath();
  ctx.arc(px, py - bob - r * 0.12, r * 0.58, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1b2440';
  const lookX = state.player.facing.x * r * 0.22;
  const lookY = state.player.facing.y * r * 0.22;
  ctx.beginPath();
  ctx.arc(px - r * 0.2 + lookX, py - bob - r * 0.18 + lookY, r * 0.10, 0, Math.PI * 2);
  ctx.arc(px + r * 0.2 + lookX, py - bob - r * 0.18 + lookY, r * 0.10, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1b2440';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(px + lookX, py - bob + r * 0.05 + lookY, r * 0.28, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  ctx.fillStyle = '#8a5a2b';
  roundRect(ctx, px + r * 0.72, py - bob + r * 0.28, r * 0.62, r * 0.5, 3);
  ctx.fill();
  ctx.strokeStyle = '#5c3a17';
  ctx.lineWidth = 2;
  ctx.stroke();
  // "YOU" tag so the player is findable at thumbnail size.
  ctx.fillStyle = '#e63946';
  const tagW = Math.max(40, geo.tile * 1.25);
  roundRect(ctx, px - tagW / 2, py - bob - r - 24, tagW, 19, 9);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 13px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('YOU ▼', px, py - bob - r - 14);
}

export function drawStation(ctx, state, now) {
  const geo = mazeGeometry(state);
  drawWallsAndFloor(ctx, state, geo);
  drawRouteTrail(ctx, state, geo);
  drawFloods(ctx, state, geo, now);
  drawTokens(ctx, state, geo, now);
  drawCardAndValve(ctx, state, geo, now);
  drawGates(ctx, state, geo);
  drawStartAndExit(ctx, state, geo, now);
  drawInspectors(ctx, state, geo);
  drawPlayer(ctx, state, geo, now);
  return geo;
}
