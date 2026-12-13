// Game state and rules for Salt & Compass: smooth cell-to-cell sailing,
// shard gathering, ink tools (marks + compass ping), wraith hunters,
// and a run that is always timed and counted.

import { LEVELS } from './levels.js';
import { DIRS, bfsDistances, bfsPath, generateChart, isOpen, keyOf, openNeighbours } from './maze.js';
import { mulberry32, pick } from './random.js';

export const PLAYER_SPEED = 5.4; // cells per second

function makeSailor(cell) {
  return { cx: cell.x, cy: cell.y, tx: cell.x, ty: cell.y, t: 1, px: cell.x, py: cell.y, heading: null };
}

export class Game {
  constructor(levelIndex, onEvent = () => {}) {
    this.levelIndex = levelIndex;
    this.level = LEVELS[levelIndex];
    this.onEvent = onEvent;
    const chart = generateChart(this.level);
    this.maze = chart.maze;
    this.start = chart.start;
    this.exit = chart.exit;
    this.solutionLength = chart.solutionLength;
    this.shards = chart.shards.map((s) => ({ ...s, taken: false }));
    this.player = makeSailor(chart.start);
    this.wraiths = chart.wraithSpawns.map((s, i) => ({
      ...makeSailor(s), spawn: s, phase: i * 1.7,
      speed: 2.05 + levelIndex * 0.16 + i * 0.07,
    }));
    this.rng = mulberry32(this.level.seed ^ 0x9e3779b9);
    this.status = 'ready'; // ready | playing | paused | won
    this.time = 0;
    this.steps = 0;
    this.ink = this.level.ink;
    this.marks = new Set();
    this.explored = new Set();
    this.seen = new Set();
    this.desiredDir = null;
    this.path = [];
    this.pingUntil = -1;
    this.pingTarget = null;
    this.graceUntil = 0;
    this.caughtFlash = 0;
    this.particles = [];
    this.trail = [];
    this.inkCell(this.start.x, this.start.y);
  }

  get shardsTaken() { return this.shards.filter((s) => s.taken).length; }
  get exitOpen() { return this.shardsTaken === this.shards.length; }
  get charted() { return this.explored.size / (this.maze.cols * this.maze.rows); }
  get pingActive() { return this.time < this.pingUntil && this.pingTarget !== null; }

  inkCell(x, y) {
    this.explored.add(keyOf(x, y));
    this.seen.add(keyOf(x, y));
    for (const n of openNeighbours(this.maze, x, y)) this.seen.add(keyOf(n.x, n.y));
  }

  begin() {
    if (this.status === 'ready') this.status = 'playing';
  }

  togglePause() {
    if (this.status === 'playing') this.status = 'paused';
    else if (this.status === 'paused') this.status = 'playing';
    return this.status;
  }

  /** Keyboard / swipe steering. Cancels any click-to-sail route. */
  steer(dirName) {
    this.desiredDir = DIRS.find((d) => d.name === dirName) ?? null;
    if (this.desiredDir) this.path = [];
    this.begin();
  }

  releaseSteer(dirName) {
    if (this.desiredDir?.name === dirName) this.desiredDir = null;
  }

  /** Mouse: sail the shortest corridor route to a clicked cell. */
  sailTo(x, y) {
    const from = { x: this.player.tx, y: this.player.ty };
    const route = bfsPath(this.maze, from.x, from.y, x, y);
    if (route.length === 0) return false;
    this.path = route;
    this.desiredDir = null;
    this.begin();
    this.onEvent('sail', { cells: route.length });
    return true;
  }

  /** Drop (or lift) an ink mark on the current cell. Costs 1 ink to drop. */
  dropMark() {
    const k = keyOf(this.player.cx, this.player.cy);
    if (this.marks.has(k)) {
      this.marks.delete(k);
      this.ink += 1;
      this.onEvent('unmark');
      return true;
    }
    if (this.ink <= 0) { this.onEvent('noInk'); return false; }
    this.ink -= 1;
    this.marks.add(k);
    this.onEvent('mark');
    return true;
  }

  /** Compass ping: an arrow to the nearest shard (or the rose) for a few seconds. */
  ping() {
    if (this.ink <= 0) { this.onEvent('noInk'); return false; }
    this.ink -= 1;
    const targets = this.exitOpen ? [this.exit] : this.shards.filter((s) => !s.taken);
    const dist = bfsDistances(this.maze, this.player.cx, this.player.cy);
    this.pingTarget = targets.reduce((best, t) =>
      (dist[t.y * this.maze.cols + t.x] < dist[best.y * this.maze.cols + best.x] ? t : best), targets[0]);
    this.pingUntil = this.time + 3.6;
    this.onEvent('ping', { target: this.pingTarget, exit: this.exitOpen });
    return true;
  }

  burst(x, y, colour, n = 16) {
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2;
      const v = 0.8 + this.rng() * 2.2;
      this.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.6,
        life: 0.55 + this.rng() * 0.5, age: 0, colour,
        size: 0.045 + this.rng() * 0.07,
      });
    }
  }

  arrive(cell) {
    this.steps += 1;
    this.inkCell(cell.x, cell.y);
    this.trail.push({ x: cell.x, y: cell.y, age: 0 });
    if (this.trail.length > 26) this.trail.shift();
    this.onEvent('step');

    const shard = this.shards.find((s) => !s.taken && s.x === cell.x && s.y === cell.y);
    if (shard) {
      shard.taken = true;
      this.ink = Math.min(this.ink + 1, this.level.ink + 3);
      this.burst(cell.x, cell.y, '#f2b544', 22);
      this.onEvent(this.exitOpen ? 'unlock' : 'shard', { taken: this.shardsTaken, total: this.shards.length });
    }
    if (cell.x === this.exit.x && cell.y === this.exit.y) {
      if (this.exitOpen) {
        this.status = 'won';
        this.burst(cell.x, cell.y, '#ffd97a', 42);
        this.onEvent('win', this.results());
      } else {
        this.onEvent('locked', { left: this.shards.length - this.shardsTaken });
      }
    }
  }

  results() {
    const ratio = this.time / this.level.par;
    const stars = ratio <= 0.85 ? 3 : ratio <= 1.35 ? 2 : 1;
    const score = Math.max(100, Math.round(
      1000 * (this.levelIndex + 1) + this.shards.length * 250
      + this.charted * 600 - this.time * 4 - this.steps * 2));
    return {
      time: this.time, steps: this.steps, stars, score,
      charted: this.charted, par: this.level.par,
      shards: this.shards.length, levelIndex: this.levelIndex,
    };
  }

  caught(wraith) {
    this.time += 5;
    this.caughtFlash = 0.7;
    this.graceUntil = this.time + 3;
    this.burst(this.player.px, this.player.py, '#b388ff', 26);
    // Respawn at the nearest ink mark if you charted one, else the start.
    let home = this.start;
    if (this.marks.size > 0) {
      const dist = bfsDistances(this.maze, this.player.cx, this.player.cy);
      let best = Infinity;
      for (const k of this.marks) {
        const [mx, my] = k.split(',').map(Number);
        if (dist[my * this.maze.cols + mx] < best) { best = dist[my * this.maze.cols + mx]; home = { x: mx, y: my }; }
      }
    }
    Object.assign(this.player, makeSailor(home));
    this.path = [];
    this.desiredDir = null;
    for (const w of this.wraiths) Object.assign(w, { ...makeSailor(w.spawn), spawn: w.spawn, phase: w.phase, speed: w.speed });
    this.inkCell(home.x, home.y);
    this.onEvent('caught', { home, marked: this.marks.size > 0 });
    void wraith;
  }

  /** Next cell for the player: click-route first, then held direction, then momentum. */
  playerNext() {
    const p = this.player;
    if (this.path.length > 0) {
      const next = this.path[0];
      if (Math.abs(next.x - p.cx) + Math.abs(next.y - p.cy) === 1) {
        this.path.shift();
        return next;
      }
      this.path = [];
    }
    if (this.desiredDir && isOpen(this.maze, p.cx, p.cy, this.desiredDir)) {
      return { x: p.cx + this.desiredDir.dx, y: p.cy + this.desiredDir.dy };
    }
    if (this.desiredDir && p.heading && isOpen(this.maze, p.cx, p.cy, p.heading)
      && this.desiredDir.name !== p.heading.name) {
      // Holding a turn that is not open yet: keep sailing to the junction.
      return { x: p.cx + p.heading.dx, y: p.cy + p.heading.dy };
    }
    return null;
  }

  /** Wraith brain: hunt by shortest corridor when close, drift otherwise. */
  wraithNext(w) {
    const dist = bfsDistances(this.maze, this.player.cx, this.player.cy);
    const here = dist[w.cy * this.maze.cols + w.cx];
    const options = openNeighbours(this.maze, w.cx, w.cy);
    if (here >= 0 && here <= 4 && this.time >= this.graceUntil) {
      const chase = options.filter((n) => dist[n.y * this.maze.cols + n.x] === here - 1);
      if (chase.length > 0) return pick(this.rng, chase);
    }
    const forward = options.filter((n) => !w.heading || n.dir.name !== oppositeName(w.heading.name));
    return pick(this.rng, forward.length > 0 ? forward : options);
  }

  moveSailor(s, dt, speed, chooseNext, onArrive) {
    let budget = dt * speed;
    while (budget > 0) {
      if (s.t >= 1) {
        const next = chooseNext();
        if (!next) { s.heading = null; break; }
        s.heading = DIRS.find((d) => d.dx === next.x - s.cx && d.dy === next.y - s.cy) ?? s.heading;
        s.tx = next.x; s.ty = next.y; s.t = 0;
      }
      const step = Math.min(budget, 1 - s.t);
      s.t += step;
      budget -= step;
      if (s.t >= 1) {
        s.cx = s.tx; s.cy = s.ty;
        if (onArrive) onArrive({ x: s.cx, y: s.cy });
        if (this.status !== 'playing') break;
      }
    }
    s.px = s.cx + (s.tx - s.cx) * s.t;
    s.py = s.cy + (s.ty - s.cy) * s.t;
  }

  update(dt) {
    for (const p of this.particles) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 2.4 * dt; }
    this.particles = this.particles.filter((p) => p.age < p.life);
    for (const t of this.trail) t.age += dt;
    if (this.caughtFlash > 0) this.caughtFlash -= dt;
    if (this.status !== 'playing') return;

    this.time += dt;
    this.moveSailor(this.player, dt, PLAYER_SPEED, () => this.playerNext(), (c) => this.arrive(c));
    if (this.status !== 'playing') return;

    for (const w of this.wraiths) {
      // Wraiths tire: each drifts slow for the last stretch of a 7s cycle,
      // so a hunted sailor always gets a window to break away.
      const cycle = (this.time + w.phase * 2.3) % 7;
      const pace = cycle > 5.4 ? 0.35 : 1;
      this.moveSailor(w, dt, w.speed * pace, () => this.wraithNext(w), null);
      const dx = w.px - this.player.px, dy = w.py - this.player.py;
      // Face-to-face you slip past a wraith; it catches you from behind
      // or the side, or if you are standing still in its corridor.
      const headOn = w.heading && this.player.heading
        && w.heading.dx === -this.player.heading.dx
        && w.heading.dy === -this.player.heading.dy;
      if (!headOn && dx * dx + dy * dy < 0.2 && this.time >= this.graceUntil) {
        this.caught(w);
        break;
      }
    }
  }
}

function oppositeName(name) {
  return { north: 'south', south: 'north', east: 'west', west: 'east' }[name];
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function formatPar(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
