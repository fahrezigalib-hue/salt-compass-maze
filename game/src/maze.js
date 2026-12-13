// Maze generation and route-finding for the Drowned Atlas.
// A maze is a grid of cells; each cell's walls are a bitmask (N=1, E=2, S=4, W=8).
// Generation is a recursive backtracker, then "braiding" knocks through some
// dead ends so later charts loop — a wrong turn costs time, not the whole run.

import { mulberry32, shuffle } from './random.js';

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, wall: 1, opposite: 4 },
  { name: 'east', dx: 1, dy: 0, wall: 2, opposite: 8 },
  { name: 'south', dx: 0, dy: 1, wall: 4, opposite: 1 },
  { name: 'west', dx: -1, dy: 0, wall: 8, opposite: 2 },
];

export const keyOf = (x, y) => `${x},${y}`;
export const inBounds = (maze, x, y) => x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;

/** Open neighbours of a cell: [{x, y, dir}] with no wall between. */
export function openNeighbours(maze, x, y) {
  const walls = maze.walls[y * maze.cols + x];
  const out = [];
  for (const dir of DIRS) {
    if (walls & dir.wall) continue;
    const nx = x + dir.dx, ny = y + dir.dy;
    if (inBounds(maze, nx, ny)) out.push({ x: nx, y: ny, dir });
  }
  return out;
}

export function isOpen(maze, x, y, dir) {
  return inBounds(maze, x + dir.dx, y + dir.dy) && !(maze.walls[y * maze.cols + x] & dir.wall);
}

/** Breadth-first distances from a cell; -1 where unreachable (never, in our mazes). */
export function bfsDistances(maze, sx, sy) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [[sx, sy]];
  dist[sy * maze.cols + sx] = 0;
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    for (const n of openNeighbours(maze, x, y)) {
      const i = n.y * maze.cols + n.x;
      if (dist[i] === -1) {
        dist[i] = dist[y * maze.cols + x] + 1;
        queue.push([n.x, n.y]);
      }
    }
  }
  return dist;
}

/** Shortest corridor path from (sx,sy) to (tx,ty), excluding the start cell. */
export function bfsPath(maze, sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [];
  const prev = new Map([[keyOf(sx, sy), null]]);
  const queue = [[sx, sy]];
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    for (const n of openNeighbours(maze, x, y)) {
      const k = keyOf(n.x, n.y);
      if (prev.has(k)) continue;
      prev.set(k, { x, y });
      if (n.x === tx && n.y === ty) {
        const path = [];
        let cur = { x: tx, y: ty };
        while (cur && !(cur.x === sx && cur.y === sy)) {
          path.unshift(cur);
          cur = prev.get(keyOf(cur.x, cur.y));
        }
        return path;
      }
      queue.push([n.x, n.y]);
    }
  }
  return [];
}

/** Cells with exactly one open side — where shards like to hide. */
function deadEnds(maze) {
  const out = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (openNeighbours(maze, x, y).length === 1) out.push({ x, y });
    }
  }
  return out;
}

/** Greedy spread: repeatedly take the candidate farthest from those chosen. */
function spreadPick(rng, candidates, count, anchors) {
  const pool = shuffle(rng, [...candidates]);
  const chosen = [];
  const score = (c) => Math.min(...[...anchors, ...chosen].map((a) => Math.abs(a.x - c.x) + Math.abs(a.y - c.y)));
  while (chosen.length < count && pool.length > 0) {
    pool.sort((a, b) => score(b) - score(a));
    chosen.push(pool.shift());
  }
  return chosen;
}

/**
 * Build one chart: maze + start, exit (the farthest cell from start),
 * shard cells (spread over distant dead ends) and wraith spawn cells.
 */
export function generateChart(level) {
  const rng = mulberry32(level.seed);
  const { cols, rows } = level;
  const walls = new Uint8Array(cols * rows).fill(15);
  const maze = { cols, rows, walls };

  // Recursive backtracker from the start corner.
  const start = { x: 0, y: rows - 1 };
  const visited = new Uint8Array(cols * rows);
  const stack = [start];
  visited[start.y * cols + start.x] = 1;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = DIRS.filter((dir) => {
      const nx = cur.x + dir.dx, ny = cur.y + dir.dy;
      return inBounds(maze, nx, ny) && !visited[ny * cols + nx];
    });
    if (options.length === 0) { stack.pop(); continue; }
    const dir = options[Math.floor(rng() * options.length)];
    const nx = cur.x + dir.dx, ny = cur.y + dir.dy;
    walls[cur.y * cols + cur.x] &= ~dir.wall;
    walls[ny * cols + nx] &= ~dir.opposite;
    visited[ny * cols + nx] = 1;
    stack.push({ x: nx, y: ny });
  }

  // Braid: open a second way out of some dead ends, making loops.
  for (const cell of shuffle(rng, deadEnds(maze))) {
    if (rng() > level.braid) continue;
    const closed = DIRS.filter((dir) => inBounds(maze, cell.x + dir.dx, cell.y + dir.dy)
      && (walls[cell.y * cols + cell.x] & dir.wall));
    if (closed.length === 0) continue;
    const dir = closed[Math.floor(rng() * closed.length)];
    walls[cell.y * cols + cell.x] &= ~dir.wall;
    walls[(cell.y + dir.dy) * cols + cell.x + dir.dx] &= ~dir.opposite;
  }

  const dist = bfsDistances(maze, start.x, start.y);
  let exit = start, farthest = -1;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (dist[y * cols + x] > farthest) { farthest = dist[y * cols + x]; exit = { x, y }; }
    }
  }

  const far = (c) => dist[c.y * cols + c.x] >= Math.floor(farthest * 0.35);
  const shardPool = deadEnds(maze).filter((c) => far(c) && !(c.x === exit.x && c.y === exit.y));
  const fallback = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (far({ x, y })) fallback.push({ x, y });
  const shards = spreadPick(rng, shardPool.length >= level.shards ? shardPool : fallback,
    level.shards, [start, exit])
    .filter((c) => !(c.x === exit.x && c.y === exit.y));

  const wraithPool = fallback.filter((c) => dist[c.y * cols + c.x] >= Math.floor(farthest * 0.55)
    && !(c.x === exit.x && c.y === exit.y)
    && !shards.some((s) => s.x === c.x && s.y === c.y));
  const wraiths = spreadPick(rng, wraithPool, level.wraiths, [start]);

  return { maze, start, exit, shards, wraithSpawns: wraiths, solutionLength: farthest };
}
