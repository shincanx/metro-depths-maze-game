// hud.js — everything around the maze: the big departure-board HUD
// (time, steps, tokens, score), the LINE MAP minimap that fills in as
// you explore, the objective strip, the legend, and the finish board.
// Numbers are deliberately huge so a shrunken screenshot still reads
// "timed, counted, mapped".

import { tileKey } from './maze-gen.js';
import { VIEW, PANEL_BOX } from './render.js';

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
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

function statBox(ctx, x, y, w, label, value, accent) {
  ctx.fillStyle = '#141d38';
  roundRect(ctx, x, y, w, 74, 12);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#9fb4dd';
  ctx.font = '800 15px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + 18);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 38px Arial, sans-serif';
  ctx.fillText(value, x + w / 2, y + 50);
}

export function drawHeader(ctx, state) {
  // Title block, top-left.
  ctx.fillStyle = '#ffd23f';
  ctx.font = '900 44px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('METRO DEPTHS', 24, 38);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 19px Arial, sans-serif';
  ctx.fillText('Last Train Out — a station maze', 26, 76);
  // Line-colour stripe under the title, like a metro line on a map.
  ctx.fillStyle = state.cfg.lineColor;
  roundRect(ctx, 24, 92, 430, 9, 4);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.arc(44 + i * 78, 96.5, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Departure-board stats, top-right.
  const tokensTotal = state.station.tokens.length;
  statBox(ctx, 492, 16, 168, 'TIME', formatTime(state.elapsed), '#ffd23f');
  statBox(ctx, 672, 16, 168, 'STEPS', String(state.steps), '#0e9594');
  statBox(ctx, 852, 16, 196, 'TOKENS', state.tokensGot + ' / ' + tokensTotal, '#f7b500');
  statBox(ctx, 1060, 16, 196, '★ SCORE', String(state.score), '#17b26a');
}

export function drawLineMap(ctx, state) {
  const box = PANEL_BOX;
  ctx.fillStyle = '#f4ecd8';
  roundRect(ctx, box.x, box.y, box.w, 330, 14);
  ctx.fill();
  ctx.strokeStyle = state.cfg.lineColor;
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.fillStyle = '#1b2440';
  ctx.font = '900 25px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('LINE MAP', box.x + 18, box.y + 30);
  const exploredPct = state.mappedPct;
  ctx.fillStyle = '#0a7a44';
  ctx.font = '900 21px Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(exploredPct + '% mapped', box.x + box.w - 16, box.y + 30);

  const { tiles, exit, start } = state.station;
  const mapX = box.x + 18;
  const mapY = box.y + 56;
  const mapW = box.w - 36;
  const mapH = 238;
  const cell = Math.min(mapW / tiles.w, mapH / tiles.h);
  const ox = mapX + (mapW - cell * tiles.w) / 2;
  const oy = mapY + (mapH - cell * tiles.h) / 2;

  // Unexplored station: blank parchment. Explored: walls + corridors.
  ctx.fillStyle = '#e7dcc0';
  roundRect(ctx, mapX, mapY, mapW, mapH, 8);
  ctx.fill();
  for (let y = 0; y < tiles.h; y++) {
    for (let x = 0; x < tiles.w; x++) {
      const key = tileKey(x, y);
      if (!state.explored.has(key)) continue;
      ctx.fillStyle = tiles.walls.has(key)
        ? '#1b2440'
        : state.visited.has(key) ? '#7fd1c0' : '#ffffff';
      ctx.fillRect(ox + x * cell, oy + y * cell, Math.ceil(cell), Math.ceil(cell));
    }
  }
  // Walked route on the map.
  if (state.trail.length > 1) {
    ctx.strokeStyle = '#0e9594';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    state.trail.forEach((p, i) => {
      const px = ox + (p.x + 0.5) * cell;
      const py = oy + (p.y + 0.5) * cell;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
  }
  const dot = (p, color, r) => {
    ctx.fillStyle = color;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ox + (p.x + 0.5) * cell, oy + (p.y + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  };
  dot(start, '#1b2440', 5);
  // Exit is always signed on the line map — finding the route is the game.
  dot(exit, '#17b26a', 8);
  ctx.fillStyle = '#0a7a44';
  ctx.font = '900 15px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EXIT', ox + (exit.x + 0.5) * cell, oy + (exit.y + 0.5) * cell - 15);
  dot(state.player, '#e63946', 7);

  ctx.fillStyle = '#43507a';
  ctx.font = '700 15px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('The map fills in as you walk — teal is your route', box.x + box.w / 2, box.y + 314);
}

export function drawSidePanel(ctx, state) {
  const box = PANEL_BOX;
  const y = box.y + 344;
  ctx.fillStyle = '#141d38';
  roundRect(ctx, box.x, y, box.w, 168, 14);
  ctx.fill();
  ctx.strokeStyle = '#33406e';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = '#ffd23f';
  ctx.font = '900 19px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(state.cfg.name, box.x + 18, y + 28);

  // Inventory: transit card status is the key tool readout.
  const hasCard = state.hasCard;
  ctx.fillStyle = hasCard ? '#1d7fd1' : '#2a3352';
  roundRect(ctx, box.x + 18, y + 50, 150, 44, 8);
  ctx.fill();
  ctx.strokeStyle = hasCard ? '#ffffff' : '#55638f';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = hasCard ? '#ffffff' : '#8fa0c4';
  ctx.font = '900 18px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(hasCard ? 'CARD ✓' : 'NO CARD', box.x + 93, y + 73);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 17px Arial, sans-serif';
  ctx.textAlign = 'left';
  const gateText = state.station.gates.every((g) => g.open)
    ? 'Turnstiles: OPEN ✓'
    : 'Turnstiles: LOCKED';
  ctx.fillText(gateText, box.x + 182, y + 62);
  ctx.fillStyle = '#9fb4dd';
  ctx.font = '700 15px Arial, sans-serif';
  ctx.fillText('Par time ' + formatTime(state.cfg.parSeconds), box.x + 182, y + 86);

  ctx.fillStyle = '#dbe6ff';
  ctx.font = '700 16px Arial, sans-serif';
  wrapText(ctx, state.message, box.x + 18, y + 118, box.w - 36, 21, 2);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(' ');
  let line = '';
  let lines = 0;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines++;
      if (lines >= maxLines) return;
      line = word;
    } else {
      line = trial;
    }
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
}

export function drawLegendAndControls(ctx, state) {
  const y = 648;
  ctx.fillStyle = '#141d38';
  roundRect(ctx, 24, y, VIEW.width - 48, 56, 12);
  ctx.fill();
  ctx.strokeStyle = '#33406e';
  ctx.lineWidth = 2;
  ctx.stroke();

  const items = [
    ['#17b26a', 'EXIT'],
    ['#f7b500', 'token +100'],
    ['#1d7fd1', 'CARD'],
    ['#ffd23f', 'gate'],
    ['#2f9be8', 'flood +3s'],
    ['#ff7b1c', 'one-way →'],
    ['#5b21b6', 'inspector!'],
  ];
  ctx.textBaseline = 'middle';
  let x = 44;
  for (const [color, label] of items) {
    ctx.fillStyle = color;
    roundRect(ctx, x, y + 14, 28, 28, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 16px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 36, y + 29);
    x += 36 + ctx.measureText(label).width + 26;
  }
  ctx.fillStyle = '#9fb4dd';
  ctx.font = '700 15px Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('WASD / click = walk · R · P · M', VIEW.width - 44, y + 29);
  void state;
}

export function drawFinishBoard(ctx, state) {
  // Dim the station, then a big departure-board result card.
  ctx.fillStyle = 'rgba(8,12,28,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 640;
  const h = 430;
  const x = (VIEW.width - w) / 2;
  const y = (VIEW.height - h) / 2 - 10;
  ctx.fillStyle = '#101a36';
  roundRect(ctx, x, y, w, h, 20);
  ctx.fill();
  ctx.strokeStyle = '#17b26a';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = '#17b26a';
  roundRect(ctx, x, y, w, 86, 20);
  ctx.fill();
  ctx.fillRect(x, y + 60, w, 26);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 46px Arial, sans-serif';
  ctx.fillText('YOU CAUGHT THE TRAIN!', VIEW.width / 2, y + 45);

  const stars = state.stars;
  ctx.font = '900 64px Arial, sans-serif';
  ctx.fillStyle = '#ffd23f';
  ctx.fillText('★'.repeat(stars) + '☆'.repeat(3 - stars), VIEW.width / 2, y + 132);

  ctx.font = '800 24px Arial, sans-serif';
  ctx.fillStyle = '#9fb4dd';
  ctx.fillText(state.cfg.name + ' cleared', VIEW.width / 2, y + 182);

  const rows = [
    ['Time', formatTime(state.elapsed) + '  (par ' + formatTime(state.cfg.parSeconds) + ')'],
    ['Steps', String(state.steps)],
    ['Tokens', state.tokensGot + ' / ' + state.station.tokens.length],
    ['Mapped', state.mappedPct + '%'],
    ['Score', String(state.score)],
  ];
  rows.forEach(([label, value], i) => {
    const ry = y + 214 + i * 34;
    ctx.fillStyle = '#dbe6ff';
    ctx.font = '800 23px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 110, ry);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 25px Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(value, x + w - 110, ry);
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = '900 24px Arial, sans-serif';
  const next = state.levelIndex + 1 < 5
    ? 'Press ENTER for the next station →'
    : 'All 5 stations cleared — press ENTER to ride again!';
  ctx.fillText(next, VIEW.width / 2, y + h - 30);
}

export function drawPauseBoard(ctx) {
  ctx.fillStyle = 'rgba(8,12,28,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 56px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PAUSED — train held at the platform', VIEW.width / 2, VIEW.height / 2);
  ctx.font = '800 24px Arial, sans-serif';
  ctx.fillStyle = '#ffd23f';
  ctx.fillText('Press P to keep walking', VIEW.width / 2, VIEW.height / 2 + 56);
}
