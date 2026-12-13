// Rendering for Salt & Compass: a parchment chart on deep water.
// Unexplored corridors are dim slate; corridors you sail ink themselves
// warm parchment, and the atlas minimap fills in the same ink.

import { DIRS, keyOf } from './maze.js';

const COL = {
  water: '#0e2a38', waterDeep: '#081c29',
  floorFar: '#17384a', floorSeen: '#27566b', floorInked: '#e3d3ac', floorInkedEdge: '#cdbb8d',
  wall: '#0a2231', wallTop: '#2a6a86', brass: '#f2b544', gold: '#ffd97a',
  coral: '#ff6b57', teal: '#2ec4b6', wraith: '#b388ff', parchment: '#e8dcc0',
};

/** Where the maze sits inside a canvas of w×h — shared by drawing and clicks. */
export function boardGeometry(w, h, maze) {
  const pad = Math.min(w, h) * 0.035 + 10;
  const cell = Math.min((w - pad * 2) / maze.cols, (h - pad * 2) / maze.rows);
  return {
    cell,
    ox: (w - cell * maze.cols) / 2,
    oy: (h - cell * maze.rows) / 2,
  };
}

function hash2(x, y) {
  let n = (x * 374761393 + y * 668265263) | 0;
  n = (n ^ (n >> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967296;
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

function cellFloor(game, x, y) {
  const k = keyOf(x, y);
  if (game.explored.has(k)) return COL.floorInked;
  if (game.seen.has(k)) return COL.floorSeen;
  return COL.floorFar;
}

function drawFloors(ctx, game, g) {
  const { maze } = game;
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const px = g.ox + x * g.cell, py = g.oy + y * g.cell;
      ctx.fillStyle = cellFloor(game, x, y);
      ctx.fillRect(px, py, g.cell + 0.5, g.cell + 0.5);
      // Salt speckle + faint chart grid on inked parchment.
      if (game.explored.has(keyOf(x, y))) {
        ctx.fillStyle = 'rgba(122,96,52,.16)';
        for (let i = 0; i < 3; i++) {
          const hx = hash2(x * 3 + i, y), hy = hash2(x, y * 3 + i);
          ctx.fillRect(px + hx * g.cell, py + hy * g.cell, 1.6, 1.6);
        }
      }
    }
  }
  // Warm the explored route so the inked path reads as one drawn line.
  ctx.strokeStyle = 'rgba(214,164,65,.55)';
  ctx.lineWidth = Math.max(2, g.cell * 0.16);
  ctx.lineCap = 'round';
  ctx.beginPath();
  let started = false;
  for (const k of game.explored) {
    const [x, y] = k.split(',').map(Number);
    const cx = g.ox + (x + 0.5) * g.cell, cy = g.oy + (y + 0.5) * g.cell;
    if (!started) { ctx.moveTo(cx, cy); started = true; }
    // Short dash per cell keeps branches honest (no false diagonals).
    ctx.moveTo(cx - g.cell * 0.18, cy);
    ctx.lineTo(cx + g.cell * 0.18, cy);
  }
  ctx.stroke();
}

function drawWalls(ctx, game, g) {
  const { maze } = game;
  ctx.lineCap = 'round';
  for (const pass of [0, 1]) {
    ctx.strokeStyle = pass === 0 ? COL.wall : COL.wallTop;
    ctx.lineWidth = pass === 0 ? Math.max(3, g.cell * 0.17) : Math.max(1.2, g.cell * 0.055);
    const off = pass === 0 ? 0 : -g.cell * 0.035;
    ctx.beginPath();
    for (let y = 0; y < maze.rows; y++) {
      for (let x = 0; x < maze.cols; x++) {
        const walls = maze.walls[y * maze.cols + x];
        const px = g.ox + x * g.cell, py = g.oy + y * g.cell;
        if (walls & 1) { ctx.moveTo(px, py + off); ctx.lineTo(px + g.cell, py + off); }
        if (walls & 8) { ctx.moveTo(px + off, py); ctx.lineTo(px + off, py + g.cell); }
        if (y === maze.rows - 1 && (walls & 4)) { ctx.moveTo(px, py + g.cell + off); ctx.lineTo(px + g.cell, py + g.cell + off); }
        if (x === maze.cols - 1 && (walls & 2)) { ctx.moveTo(px + g.cell + off, py); ctx.lineTo(px + g.cell + off, py + g.cell); }
      }
    }
    ctx.stroke();
  }
  // Brass chart frame.
  ctx.strokeStyle = 'rgba(242,181,68,.5)';
  ctx.lineWidth = 1.6;
  roundRect(ctx, g.ox - 7, g.oy - 7, g.cell * maze.cols + 14, g.cell * maze.rows + 14, 10);
  ctx.stroke();
}

function drawCompassRose(ctx, cx, cy, r, now, open) {
  ctx.save();
  ctx.translate(cx, cy);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 2.1);
  glow.addColorStop(0, open ? 'rgba(255,217,122,.55)' : 'rgba(242,181,68,.28)');
  glow.addColorStop(1, 'rgba(242,181,68,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, r * 2.1, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(now * 0.25);
  for (let i = 0; i < 8; i++) {
    const long = i % 2 === 0;
    ctx.save();
    ctx.rotate((i * Math.PI) / 4);
    ctx.fillStyle = long ? COL.brass : COL.parchment;
    ctx.beginPath();
    ctx.moveTo(0, -r * (long ? 1 : 0.62));
    ctx.lineTo(r * 0.16, 0);
    ctx.lineTo(0, r * 0.22);
    ctx.lineTo(-r * 0.16, 0);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.beginPath(); ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
  ctx.fillStyle = '#2a1c05'; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = COL.gold; ctx.stroke();
  ctx.restore();
}

function tag(ctx, text, cx, cy, colour) {
  ctx.save();
  ctx.font = '700 10px ui-monospace, Menlo, monospace';
  const w = ctx.measureText(text).width + 12;
  ctx.fillStyle = 'rgba(7,20,29,.82)';
  roundRect(ctx, cx - w / 2, cy - 8, w, 16, 8); ctx.fill();
  ctx.fillStyle = colour;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 0.5);
  ctx.restore();
}

function drawShard(ctx, cx, cy, r, now, i) {
  const bob = Math.sin(now * 2.4 + i * 1.3) * r * 0.14;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.rotate(Math.sin(now * 1.6 + i) * 0.35);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 2);
  glow.addColorStop(0, 'rgba(242,181,68,.5)');
  glow.addColorStop(1, 'rgba(242,181,68,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, r * 2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = COL.brass;
  ctx.beginPath();
  ctx.moveTo(0, -r); ctx.lineTo(r * 0.62, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.62, 0);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe9b0';
  ctx.beginPath();
  ctx.moveTo(0, -r); ctx.lineTo(r * 0.62, 0); ctx.lineTo(0, 0);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawWraith(ctx, cx, cy, r, now, phase) {
  ctx.save();
  ctx.translate(cx, cy + Math.sin(now * 3 + phase) * r * 0.12);
  ctx.fillStyle = 'rgba(90,55,160,.35)';
  ctx.beginPath(); ctx.ellipse(0, r * 0.75, r * 0.8, r * 0.28, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4a2b7a';
  ctx.beginPath();
  ctx.arc(0, -r * 0.1, r * 0.72, Math.PI, 0);
  for (let i = 0; i <= 4; i++) {
    const x = r * 0.72 - (i * r * 1.44) / 4;
    ctx.quadraticCurveTo(x - r * 0.18, r * (0.55 + 0.25 * Math.sin(now * 6 + phase + i * 1.6)), x - r * 0.36, r * 0.45);
  }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = COL.wraith; ctx.lineWidth = Math.max(1.4, r * 0.09); ctx.stroke();
  ctx.fillStyle = '#e9dcff';
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.arc(s * r * 0.27, -r * 0.18, r * 0.13, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#1c0f33';
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.arc(s * r * 0.27, -r * 0.16, r * 0.06, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawSailor(ctx, cx, cy, r, heading, now, ghosting) {
  ctx.save();
  ctx.translate(cx, cy);
  if (ghosting && Math.floor(now * 8) % 2 === 0) ctx.globalAlpha = 0.45;
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 2.2);
  glow.addColorStop(0, 'rgba(255,107,87,.4)');
  glow.addColorStop(1, 'rgba(255,107,87,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, r * 2.2, 0, Math.PI * 2); ctx.fill();
  const angle = heading ? Math.atan2(heading.dy, heading.dx) : -Math.PI / 2;
  ctx.rotate(angle + Math.PI / 2);
  // Hull.
  ctx.fillStyle = COL.coral;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.95);
  ctx.quadraticCurveTo(r * 0.72, r * 0.1, r * 0.5, r * 0.72);
  ctx.lineTo(-r * 0.5, r * 0.72);
  ctx.quadraticCurveTo(-r * 0.72, r * 0.1, 0, -r * 0.95);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#8f2f21'; ctx.lineWidth = Math.max(1.2, r * 0.08); ctx.stroke();
  // Sail.
  ctx.fillStyle = '#fdf6e0';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.78);
  ctx.quadraticCurveTo(r * 0.52, -r * 0.05, 0, r * 0.42);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#b9ac8d'; ctx.lineWidth = 1; ctx.stroke();
  // Lantern dot at the bow.
  ctx.fillStyle = COL.gold;
  ctx.beginPath(); ctx.arc(0, -r * 0.72, r * 0.14, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawBoard(ctx, w, h, game, now) {
  const g = boardGeometry(w, h, game.maze);
  const centre = (x, y) => [g.ox + (x + 0.5) * g.cell, g.oy + (y + 0.5) * g.cell];

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, COL.water);
  bg.addColorStop(1, COL.waterDeep);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  // Faint depth contours in the water around the chart.
  ctx.strokeStyle = 'rgba(46,196,182,.07)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.52, w * (0.32 + i * 0.09), h * (0.3 + i * 0.1), 0.25, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawFloors(ctx, game, g);

  // Click-to-sail route, dotted in teal.
  if (game.path.length > 0) {
    ctx.fillStyle = COL.teal;
    for (const c of game.path) {
      const [cx, cy] = centre(c.x, c.y);
      ctx.beginPath(); ctx.arc(cx, cy, Math.max(2, g.cell * 0.09), 0, Math.PI * 2); ctx.fill();
    }
  }
  // Fading ink trail behind the sailor.
  for (const t of game.trail) {
    const [cx, cy] = centre(t.x, t.y);
    ctx.fillStyle = `rgba(46,196,182,${Math.max(0, 0.4 - t.age * 0.1)})`;
    ctx.beginPath(); ctx.arc(cx, cy, Math.max(1.6, g.cell * 0.07), 0, Math.PI * 2); ctx.fill();
  }

  drawWalls(ctx, game, g);

  // Start dock + ink marks.
  const [sx, sy] = centre(game.start.x, game.start.y);
  ctx.strokeStyle = COL.teal; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(sx, sy, g.cell * 0.3, 0, Math.PI * 2); ctx.stroke();
  tag(ctx, 'START', sx + g.cell * 0.55, sy - g.cell * 0.1, COL.teal);
  for (const k of game.marks) {
    const [mx, my] = k.split(',').map(Number);
    const [cx, cy] = centre(mx, my);
    ctx.strokeStyle = '#7a3b2e'; ctx.lineWidth = Math.max(2, g.cell * 0.09); ctx.lineCap = 'round';
    const r = g.cell * 0.24;
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
    ctx.stroke();
  }

  game.shards.forEach((s, i) => {
    if (s.taken) return;
    const [cx, cy] = centre(s.x, s.y);
    drawShard(ctx, cx, cy, g.cell * 0.3, now, i);
  });

  // The exit rose — always marked, chained until the shards are gathered.
  const [ex, ey] = centre(game.exit.x, game.exit.y);
  drawCompassRose(ctx, ex, ey, g.cell * 0.44, now, game.exitOpen);
  const exitTagY = game.exit.y >= game.maze.rows - 1 ? ey - g.cell * 0.62 : ey + g.cell * 0.62;
  tag(ctx, game.exitOpen ? 'EXIT · OPEN' : `EXIT · ${game.shardsTaken}/${game.shards.length} ◆`,
    ex, exitTagY, game.exitOpen ? COL.gold : '#c9a24d');

  if (game.pingActive) {
    const [tx, ty] = centre(game.pingTarget.x, game.pingTarget.y);
    const pulse = 0.5 + 0.5 * Math.sin(now * 7);
    ctx.strokeStyle = `rgba(255,217,122,${0.45 + pulse * 0.5})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(tx, ty, g.cell * (0.42 + pulse * 0.14), 0, Math.PI * 2); ctx.stroke();
    const [px, py] = centre(game.player.px, game.player.py);
    const a = Math.atan2(ty - py, tx - px);
    ctx.save();
    ctx.translate(px + Math.cos(a) * g.cell * 0.85, py + Math.sin(a) * g.cell * 0.85);
    ctx.rotate(a);
    ctx.fillStyle = COL.gold;
    ctx.beginPath();
    ctx.moveTo(g.cell * 0.3, 0); ctx.lineTo(-g.cell * 0.16, -g.cell * 0.17); ctx.lineTo(-g.cell * 0.16, g.cell * 0.17);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  for (const wraith of game.wraiths) {
    const [cx, cy] = centre(wraith.px, wraith.py);
    drawWraith(ctx, cx, cy, g.cell * 0.42, now, wraith.phase);
  }

  const [px, py] = centre(game.player.px, game.player.py);
  drawSailor(ctx, px, py, g.cell * 0.42, game.player.heading, now, game.time < game.graceUntil);

  for (const p of game.particles) {
    const [cx, cy] = centre(p.x, p.y);
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(cx, cy, Math.max(1.4, p.size * g.cell), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  if (game.caughtFlash > 0) {
    ctx.fillStyle = `rgba(120,60,200,${Math.min(0.32, game.caughtFlash * 0.45)})`;
    ctx.fillRect(0, 0, w, h);
  }
  void DIRS;
}

/** The atlas: blank water until you sail it; inked cells keep their walls. */
export function drawAtlas(ctx, w, h, game, now) {
  const { maze } = game;
  ctx.fillStyle = '#07141d';
  ctx.fillRect(0, 0, w, h);
  const cell = Math.min(w / maze.cols, h / maze.rows);
  const ox = (w - cell * maze.cols) / 2, oy = (h - cell * maze.rows) / 2;

  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const k = keyOf(x, y);
      if (!game.seen.has(k)) continue;
      ctx.fillStyle = game.explored.has(k) ? '#d9c69a' : '#1d4257';
      ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.5, cell + 0.5);
    }
  }
  ctx.strokeStyle = 'rgba(10,34,49,.85)';
  ctx.lineWidth = Math.max(1, cell * 0.16);
  ctx.beginPath();
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!game.seen.has(keyOf(x, y))) continue;
      const walls = maze.walls[y * maze.cols + x];
      const px = ox + x * cell, py = oy + y * cell;
      if (walls & 1) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
      if (walls & 8) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
      if (walls & 4) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
      if (walls & 2) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
    }
  }
  ctx.stroke();

  const dot = (x, y, r, colour) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(ox + (x + 0.5) * cell, oy + (y + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const k of game.marks) {
    const [mx, my] = k.split(',').map(Number);
    dot(mx, my, Math.max(1.6, cell * 0.16), '#7a3b2e');
  }
  game.shards.forEach((s) => {
    if (!s.taken && (game.seen.has(keyOf(s.x, s.y)) || (game.pingActive && game.pingTarget === s))) {
      dot(s.x, s.y, Math.max(2.2, cell * 0.24), COL.brass);
    }
  });
  for (const wraith of game.wraiths) {
    if (game.seen.has(keyOf(wraith.cx, wraith.cy))) dot(wraith.px, wraith.py, Math.max(2.2, cell * 0.24), COL.wraith);
  }
  // Exit rose: always charted — the way out is marked, the route is earned.
  const ex = ox + (game.exit.x + 0.5) * cell, ey = oy + (game.exit.y + 0.5) * cell;
  ctx.strokeStyle = COL.gold;
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(ex, ey, Math.max(3.4, cell * 0.4) * (1 + 0.12 * Math.sin(now * 3)), 0, Math.PI * 2); ctx.stroke();
  dot(game.exit.x, game.exit.y, Math.max(2, cell * 0.2), COL.gold);
  dot(game.player.px, game.player.py, Math.max(2.6, cell * 0.3), COL.coral);
  ctx.strokeStyle = '#fdf6e0'; ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(ox + (game.player.px + 0.5) * cell, oy + (game.player.py + 0.5) * cell, Math.max(2.6, cell * 0.3), 0, Math.PI * 2);
  ctx.stroke();
}
