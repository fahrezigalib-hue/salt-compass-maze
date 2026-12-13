// Salt & Compass — The Drowned Atlas: make.fun entry program (Node 22, stdlib only).
// Hands the game in: copies game/ (static, offline) and screenshots/ beside this file
// into /output — or MAKEFUN_OUTPUT_DIR outside the grader — then writes dossier.json
// there with the vendored make.fun library, under the bounty's caps.
// Local check:  mkdir -p /tmp/out && MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function stageEntry(): void {
  mkdirSync(outDir, { recursive: true });
  cpSync(join(root, 'game'), join(outDir, 'game'), { recursive: true });
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });
  const shots = join(root, 'screenshots');
  if (existsSync(shots)) cpSync(shots, join(outDir, 'screenshots'), { recursive: true });
}

stageEntry();

// The bounty's scorer caps: dossier text 160 KiB, at most 4 screenshots of 256 KiB,
// game/ at most 993 entries / 48 MiB with paths of at most 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
  console.log(`Salt & Compass staged in ${outDir}: game/, screenshots/, dossier.json`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`dossier refused${err.limit ? ` (${err.limit})` : ''}: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
