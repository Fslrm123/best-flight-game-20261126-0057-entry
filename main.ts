// ARUNIKA AIR POST — a complete original flight game for the browser, handed in as static files.
//
// What this program does (Node 22, standard library only): the playable game lives in the game/
// folder beside this file — one index.html plus plain ES modules under game/src/, rendered in
// real-time 3D with Three.js (vendored minified under game/vendor/, loaded by import map),
// with no network request of any kind.
// This entrypoint copies game/ and screenshots/ next to itself into the output directory
// (/output in the grader, or MAKEFUN_OUTPUT_DIR when run by hand) and then writes dossier.json,
// the source outline the judge reads, using the vendored make.fun library in vendor/.
//
// The game itself: a chase-view courier plane over procedural island terrain. Three missions —
// a ring run through glowing gates, a cargo drop followed by a landing on the home strip, and a
// low canyon dash against the fuel gauge — with throttle discipline, stalls, wind gusts, hull
// damage and a landing bonus. Keyboard and mouse both fly it.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the dossier bytes; the others refuse an entry
// the scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files in
// game/ or 48 MiB of game files in all, or a path under game/ over 1000 bytes).
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);

console.log('ARUNIKA AIR POST handed in: game/, screenshots/ and dossier.json written to', out);
