// input.js — keyboard + mouse controls for Metro Depths.
// Arrows/WASD walk tile to tile (held keys keep walking), clicking a
// corridor tile pathfinds there, R restarts the station, P pauses,
// M mutes, 1-5 jump between stations, Enter advances after a finish.

const KEY_DIRS = {
  ArrowUp: { x: 0, y: -1 }, KeyW: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 }, KeyS: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 }, KeyA: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 }, KeyD: { x: 1, y: 0 },
};

export function attachInput(canvas, handlers) {
  const held = [];
  window.addEventListener('keydown', (event) => {
    if (KEY_DIRS[event.code]) {
      event.preventDefault();
      if (!held.includes(event.code)) held.push(event.code);
      handlers.onDirection(KEY_DIRS[event.code]);
      return;
    }
    if (event.repeat) return;
    if (event.code === 'KeyR') handlers.onRestart();
    else if (event.code === 'KeyP' || event.code === 'Escape') handlers.onPause();
    else if (event.code === 'KeyM') handlers.onMute();
    else if (event.code === 'Enter' || event.code === 'Space') handlers.onConfirm();
    else if (/^Digit[1-5]$/.test(event.code)) handlers.onSelectLevel(Number(event.code.slice(5)) - 1);
  });
  window.addEventListener('keyup', (event) => {
    const i = held.indexOf(event.code);
    if (i >= 0) held.splice(i, 1);
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    // The 1280x720 stage stretches to the window; map back to stage space.
    const x = ((event.clientX - rect.left) / rect.width) * 1280;
    const y = ((event.clientY - rect.top) / rect.height) * 720;
    handlers.onClick(x, y);
  });
  return {
    heldDirection() {
      const code = held[held.length - 1];
      return code ? KEY_DIRS[code] : null;
    },
  };
}
