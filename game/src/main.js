// Boot and wiring for Salt & Compass: canvas loop, keyboard + mouse + touch,
// HUD, overlays (start / pause / chart complete), and deterministic ?shot=
// states used to take the entry screenshots from the real game.

import { Game, formatPar, formatTime } from './game.js';
import { LEVELS, ROMAN } from './levels.js';
import { bfsPath, keyOf, openNeighbours } from './maze.js';
import { boardGeometry, drawAtlas, drawBoard } from './render.js';
import { isMuted, setMuted, sfx, wakeAudio } from './audio.js';

const $ = (id) => document.getElementById(id);
const board = $('board');
const atlas = $('atlas');
const bctx = board.getContext('2d');
const actx = atlas.getContext('2d');
atlas.width = 608;
atlas.height = 446;

const params = new URLSearchParams(location.search);
const shot = params.get('shot');

let levelIndex = Math.min(LEVELS.length - 1, Math.max(0, Number(params.get('level') ?? 0) || 0));
let game = null;
let overlayAction = null;
let lastHud = '';

function loadBest() {
  try { return JSON.parse(localStorage.getItem('salt-compass-best') ?? '{}'); } catch { return {}; }
}
function saveBest(level, results) {
  try {
    const best = loadBest();
    if (!best[level] || results.score > best[level].score) {
      best[level] = { score: results.score, time: results.time, steps: results.steps, stars: results.stars };
      localStorage.setItem('salt-compass-best', JSON.stringify(best));
    }
    return best;
  } catch { return {}; }
}

function say(text) { $('message').textContent = text; }

function onEvent(type, data = {}) {
  switch (type) {
    case 'step': if (game.steps % 2 === 0) sfx.step(); break;
    case 'sail': say(`Sailing — ${data.cells} corridors plotted. Any key takes the helm back.`); break;
    case 'shard':
      sfx.shard(data.taken);
      say(`Shard ${data.taken} of ${data.total} aboard. +1 ink. ${data.total - data.taken} still out there.`);
      break;
    case 'unlock':
      sfx.unlock();
      say('Every shard aboard — the golden rose is OPEN. Sail for the exit!');
      break;
    case 'locked':
      sfx.bump();
      say(`The rose is chained. ${data.left} shard${data.left === 1 ? '' : 's'} still missing.`);
      break;
    case 'mark': sfx.mark(); say('Ink mark dropped. A wraith touch returns you here.'); break;
    case 'unmark': sfx.mark(); say('Mark lifted, ink recovered.'); break;
    case 'ping':
      sfx.ping();
      say(data.exit ? 'Compass ping: the arrow points to the open rose.' : 'Compass ping: the arrow points to the nearest shard.');
      break;
    case 'noInk': sfx.bump(); say('Out of ink. Gather a shard to refill, or lift an old mark.'); break;
    case 'caught':
      sfx.sting();
      say(data.marked
        ? 'An ink wraith caught you! +5s — back at your ink mark.'
        : 'An ink wraith caught you! +5s — back at the start dock. Drop marks (Space) as insurance.');
      break;
    case 'win': sfx.win(); showWin(data); break;
    default: break;
  }
}

function newGame(index) {
  levelIndex = index;
  game = new Game(index, onEvent);
  $('chart-name').textContent = game.level.name;
  $('hud-par').textContent = formatPar(game.level.par);
  lastHud = '';
  say(game.level.blurb);
  return game;
}

function showCard({ kicker, title, body, rules, stats, primary, secondary }) {
  $('card-kicker').textContent = kicker;
  $('card-title').textContent = title;
  $('card-body').textContent = body;
  $('card-rules').style.display = rules ? '' : 'none';
  $('card-stats').innerHTML = (stats ?? []).map(([k, v]) => `<span class="chip">${k} <b>${v}</b></span>`).join('');
  $('btn-primary').textContent = primary;
  $('btn-secondary').hidden = !secondary;
  if (secondary) $('btn-secondary').textContent = secondary;
  $('overlay').hidden = false;
}

function hideCard() { $('overlay').hidden = true; }

function showStart() {
  const best = loadBest()[levelIndex];
  showCard({
    kicker: `THE DROWNED ATLAS · CHART ${ROMAN[levelIndex]} OF V`,
    title: levelIndex === 0 ? 'Salt & Compass' : game.level.name.split('—')[1].trim(),
    body: game.level.blurb,
    rules: true,
    stats: [
      ['Maze', `${game.maze.cols}×${game.maze.rows}`],
      ['Shards', `◆ ${game.shards.length}`],
      ['Wraiths', String(game.wraiths.length)],
      ['Par', formatPar(game.level.par)],
      ...(best ? [['Best', `${formatTime(best.time)} · ${best.score}`]] : []),
    ],
    primary: levelIndex === 0 ? 'Set sail' : `Sail chart ${ROMAN[levelIndex]}`,
    secondary: null,
  });
  overlayAction = () => { hideCard(); game.begin(); wakeAudio(); };
}

function showWin(results) {
  const best = saveBest(levelIndex, results);
  const last = levelIndex === LEVELS.length - 1;
  const total = Object.values(best).reduce((n, b) => n + b.score, 0);
  showCard({
    kicker: last ? 'THE ATLAS IS WHOLE' : `CHART ${ROMAN[levelIndex]} COMPLETE`,
    title: last ? 'Atlas Charted!' : 'Through the Rose!',
    body: last
      ? 'Five charts inked, every shard aboard. The Drowned Atlas is yours, cartographer.'
      : `${game.level.name} is inked into the atlas. The next chart runs deeper.`,
    rules: false,
    stats: [
      ['Stars', '★★★'.slice(0, results.stars) + '☆☆☆'.slice(0, 3 - results.stars)],
      ['Time', formatTime(results.time)],
      ['Steps', String(results.steps)],
      ['Charted', `${Math.round(results.charted * 100)}%`],
      ['Score', String(results.score)],
      ...(last ? [['Atlas total', String(total)]] : []),
    ],
    primary: last ? 'Sail the atlas again' : `Next chart ${ROMAN[levelIndex + 1]}`,
    secondary: 'Replay chart',
  });
  overlayAction = () => {
    newGame(last ? 0 : levelIndex + 1);
    showStart();
  };
  $('btn-secondary').onclick = () => { newGame(levelIndex); showStart(); };
}

function showPause() {
  showCard({
    kicker: game.level.name.toUpperCase(),
    title: 'Becalmed',
    body: 'The tide waits. Your run is timed and counted exactly where you left it.',
    rules: false,
    stats: [['Time', formatTime(game.time)], ['Steps', String(game.steps)], ['Shards', `◆ ${game.shardsTaken}/${game.shards.length}`]],
    primary: 'Resume',
    secondary: 'Restart chart',
  });
  overlayAction = () => { hideCard(); game.togglePause(); };
  $('btn-secondary').onclick = () => { newGame(levelIndex); showStart(); };
}

function updateHud() {
  const inkDots = '●'.repeat(Math.max(0, game.ink)) + '○'.repeat(Math.max(0, game.level.ink - game.ink));
  const values = [
    formatTime(game.time), String(game.steps),
    `◆ ${game.shardsTaken}/${game.shards.length}`,
    inkDots, `${Math.round(game.charted * 100)}%`,
  ];
  const joined = values.join('|');
  if (joined === lastHud) return;
  lastHud = joined;
  $('hud-time').textContent = values[0];
  $('hud-steps').textContent = values[1];
  $('hud-shards').textContent = values[2];
  $('hud-ink').textContent = values[3];
  $('hud-charted').textContent = values[4];
  $('btn-pause').textContent = game.status === 'paused' ? 'Resume' : 'Pause';
}

function fitBoard() {
  const rect = board.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  board.width = Math.max(320, Math.round(rect.width * dpr));
  board.height = Math.max(240, Math.round(rect.height * dpr));
}

function render(now) {
  drawBoard(bctx, board.width, board.height, game, now);
  drawAtlas(actx, atlas.width, atlas.height, game, now);
  updateHud();
}

// ---- deterministic screenshot states (?shot=start|play|deep|win) ----
function stageShot(kind) {
  const setups = {
    start: { level: 0, fraction: 0, shards: 0, time: 0, overlay: 'start' },
    play: { level: 1, fraction: 0.52, shards: 1, time: 47.6, ping: true },
    deep: { level: 3, fraction: 0.68, shards: 2, time: 121.4, marks: 2 },
    win: { level: 0, fraction: 1, shards: 3, time: 63.8, overlay: 'win' },
  };
  const cfg = setups[kind] ?? setups.play;
  newGame(cfg.level);
  game.status = 'playing';
  const route = bfsPath(game.maze, game.start.x, game.start.y, game.exit.x, game.exit.y);
  const walked = Math.floor(route.length * cfg.fraction);
  const cells = [game.start, ...route.slice(0, walked)];
  for (const c of cells) {
    game.inkCell(c.x, c.y);
    // Chart the side corridors a real sailor would have peeked down.
    for (const n of openNeighbours(game.maze, c.x, c.y)) {
      if ((n.x * 7 + n.y * 13) % 3 === 0) game.inkCell(n.x, n.y);
    }
  }
  const at = cells[cells.length - 1];
  Object.assign(game.player, { cx: at.x, cy: at.y, tx: at.x, ty: at.y, t: 1, px: at.x, py: at.y, heading: { name: 'east', dx: 1, dy: 0 } });
  game.trail = cells.slice(-14).map((c, i) => ({ x: c.x, y: c.y, age: (14 - i) * 0.18 }));
  game.steps = walked + Math.floor(walked * 0.35);
  game.time = cfg.time;
  game.shards.forEach((s, i) => { s.taken = i < cfg.shards; });
  game.ink = Math.max(1, game.level.ink - 1);
  if (cfg.marks) {
    for (const c of [cells[Math.floor(cells.length * 0.35)], cells[Math.floor(cells.length * 0.7)]]) {
      if (c) game.marks.add(keyOf(c.x, c.y));
    }
  }
  // Bring one wraith into view, a few corridors from the sailor.
  if (game.wraiths.length > 0 && cells.length > 8) {
    const spot = cells[Math.max(0, cells.length - 7)];
    const w = game.wraiths[0];
    Object.assign(w, { cx: spot.x, cy: spot.y, tx: spot.x, ty: spot.y, t: 1, px: spot.x, py: spot.y });
    game.inkCell(spot.x, spot.y);
  }
  if (cfg.ping) {
    game.pingTarget = game.shards.find((s) => !s.taken) ?? game.exit;
    game.pingUntil = game.time + 3;
    say('Compass ping: the arrow points to the nearest shard.');
  } else if (kind === 'deep') {
    say('Two shards aboard. The wraiths are close — your ink marks are insurance.');
  } else if (kind === 'play') {
    say('Shard 1 of 3 aboard. +1 ink. 2 still out there.');
  }
  if (cfg.overlay === 'start') {
    game.status = 'ready';
    showStart();
  } else if (cfg.overlay === 'win') {
    game.status = 'won';
    Object.assign(game.player, { cx: game.exit.x, cy: game.exit.y, tx: game.exit.x, ty: game.exit.y, px: game.exit.x, py: game.exit.y });
    game.burst(game.exit.x, game.exit.y, '#ffd97a', 30);
    for (const p of game.particles) p.age = p.life * 0.35;
    showWin(game.results());
  } else {
    hideCard();
  }
}

// ---- input ----
const KEY_DIRS = {
  ArrowUp: 'north', KeyW: 'north', ArrowRight: 'east', KeyD: 'east',
  ArrowDown: 'south', KeyS: 'south', ArrowLeft: 'west', KeyA: 'west',
};

window.addEventListener('keydown', (e) => {
  wakeAudio();
  if (KEY_DIRS[e.code]) {
    e.preventDefault();
    if (!$('overlay').hidden) return;
    game.steer(KEY_DIRS[e.code]);
  } else if (e.code === 'Space') {
    e.preventDefault();
    if ($('overlay').hidden && game.status === 'playing') game.dropMark();
  } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
    if ($('overlay').hidden && game.status === 'playing') game.ping();
  } else if (e.code === 'KeyP' || e.code === 'Escape') {
    if (game.status === 'playing') { game.togglePause(); showPause(); }
    else if (game.status === 'paused') { hideCard(); game.togglePause(); }
  } else if (e.code === 'KeyR') {
    newGame(levelIndex); showStart();
  } else if (e.code === 'Enter' && !$('overlay').hidden && overlayAction) {
    overlayAction();
  }
});
window.addEventListener('keyup', (e) => {
  if (KEY_DIRS[e.code]) game.releaseSteer(KEY_DIRS[e.code]);
});

function boardCellFromEvent(e) {
  const rect = board.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * board.width;
  const y = ((e.clientY - rect.top) / rect.height) * board.height;
  const g = boardGeometry(board.width, board.height, game.maze);
  const cx = Math.floor((x - g.ox) / g.cell);
  const cy = Math.floor((y - g.oy) / g.cell);
  if (cx < 0 || cy < 0 || cx >= game.maze.cols || cy >= game.maze.rows) return null;
  return { x: cx, y: cy };
}

board.addEventListener('pointerdown', (e) => {
  wakeAudio();
  if (!$('overlay').hidden || game.status === 'won') return;
  const cell = boardCellFromEvent(e);
  if (cell) game.sailTo(cell.x, cell.y);
});

let touchStart = null;
board.addEventListener('touchstart', (e) => {
  touchStart = e.changedTouches[0];
}, { passive: true });
board.addEventListener('touchend', (e) => {
  if (!touchStart || !$('overlay').hidden) return;
  const t = e.changedTouches[0];
  const dx = t.clientX - touchStart.clientX;
  const dy = t.clientY - touchStart.clientY;
  if (Math.max(Math.abs(dx), Math.abs(dy)) > 28) {
    game.steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'east' : 'west') : (dy > 0 ? 'south' : 'north'));
    setTimeout(() => game.releaseSteer(game.desiredDir?.name), 650);
  }
  touchStart = null;
}, { passive: true });

$('btn-primary').addEventListener('click', () => { wakeAudio(); overlayAction?.(); });
$('btn-pause').addEventListener('click', () => {
  if (game.status === 'playing') { game.togglePause(); showPause(); }
  else if (game.status === 'paused') { hideCard(); game.togglePause(); }
});
$('btn-restart').addEventListener('click', () => { newGame(levelIndex); showStart(); });
$('btn-mark').addEventListener('click', () => { wakeAudio(); if (game.status === 'playing') game.dropMark(); });
$('btn-ping').addEventListener('click', () => { wakeAudio(); if (game.status === 'playing') game.ping(); });
$('btn-sound').addEventListener('click', () => {
  setMuted(!isMuted());
  $('btn-sound').textContent = isMuted() ? 'Sound off' : 'Sound on';
});

// ---- boot ----
newGame(levelIndex);
fitBoard();
window.addEventListener('resize', fitBoard);

if (shot) {
  stageShot(shot);
  render(2.35); // frozen clock: the same frame every capture
  document.title = `Salt & Compass — shot ${shot}`;
} else {
  showStart();
  let last = performance.now();
  const frame = (nowMs) => {
    const dt = Math.min(0.05, (nowMs - last) / 1000);
    last = nowMs;
    game.update(dt);
    render(nowMs / 1000);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
