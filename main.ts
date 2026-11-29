// Bentur Yard — the hand-in program (Node 22, standard library only).
//
// It hands the game in: copies game/ and screenshots/ from beside this file
// to /output (MAKEFUN_OUTPUT_DIR stands in for /output outside the grader)
// and writes /output/dossier.json with buildDossier from the vendored
// make.fun library. Then it makes every output world-readable, because
// make.fun collects /output as another user, and checks the result against
// the gate's own caps so a broken hand-in fails here, loudly, instead of
// silently at the gate.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

// The gate's caps, from the competition's rules: at most 4 screenshots of
// 256 KiB each, at most 993 files and 48 MiB under game/, and the whole of
// /output under 1,000 entries and 64 MiB.
const CAPS = {
  screenshotsMax: 4,
  screenshotMaxBytes: 262144,
  gameMaxFiles: 993,
  gameMaxBytes: 50331648,
  outputMaxEntries: 1000,
  outputMaxBytes: 67108864,
  dossierTextMaxBytes: 163840,
};

const here = fileURLToPath(new URL('.', import.meta.url));
const out = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

function fail(message) {
  console.error(`bentur-yard main.ts: ${message}`);
  process.exit(1);
}

// Walk a directory and return every file under it, paths relative to root,
// in a fixed order so the run is deterministic.
function listFiles(root, rel = '') {
  const found = [];
  const entries = readdirSync(join(root, rel), { withFileTypes: true });
  entries.sort((a, b) => (a.name < b.name ? -1 : 1));
  for (const entry of entries) {
    const child = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) found.push(...listFiles(root, child));
    else if (entry.isFile()) found.push(child);
    else fail(`not a plain file or directory: ${child}`);
  }
  return found;
}

function totalBytes(root, files) {
  return files.reduce((sum, f) => sum + statSync(join(root, f)).size, 0);
}

const gameDir = join(here, 'game');
const shotsDir = join(here, 'screenshots');
if (!existsSync(join(gameDir, 'index.html'))) fail('game/index.html is missing');
if (!existsSync(shotsDir)) fail('screenshots/ is missing');

const gameFiles = listFiles(gameDir);
const shotFiles = listFiles(shotsDir).filter((f) => !f.startsWith('.'));
if (gameFiles.length > CAPS.gameMaxFiles) {
  fail(`game/ holds ${gameFiles.length} files, over the ${CAPS.gameMaxFiles} cap`);
}
if (totalBytes(gameDir, gameFiles) > CAPS.gameMaxBytes) {
  fail('game/ is over the 48 MiB cap');
}
if (shotFiles.length < 3 || shotFiles.length > CAPS.screenshotsMax) {
  fail(`screenshots/ holds ${shotFiles.length} images, need 3 or 4`);
}
for (const f of shotFiles) {
  const size = statSync(join(shotsDir, f)).size;
  if (size > CAPS.screenshotMaxBytes) fail(`screenshot ${f} is ${size} bytes, over 256 KiB`);
  if (!/\.(png|jpe?g)$/i.test(f)) fail(`screenshot ${f} is not a PNG or JPEG`);
}

mkdirSync(out, { recursive: true });
cpSync(gameDir, join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(shotsDir, join(out, 'screenshots'), { recursive: true });

const dossier = buildDossier(out, {
  text_max_bytes: CAPS.dossierTextMaxBytes,
  screenshots: { max: CAPS.screenshotsMax, max_bytes: CAPS.screenshotMaxBytes },
  game_max_files: CAPS.gameMaxFiles,
  game_max_bytes: CAPS.gameMaxBytes,
  game_path_max_bytes: 1000,
});
writeFileSync(join(out, 'dossier.json'), dossier);

// Make the hand-in world-readable: make.fun collects /output as another
// user. File-level chmod only, on files this program itself wrote, plus the
// directories it created underneath /output: chmod on /output itself fails
// EPERM under the grader's uid and rejects the run, and mkdirSync's
// default modes follow the process umask, which is not guaranteed to be
// world-readable. (Proved by a real gate rejection, 2026-11-29: never
// chmodSync /output.)
function chmodFiles(root, rel = '') {
  const entries = readdirSync(join(root, rel), { withFileTypes: true });
  entries.sort((a, b) => (a.name < b.name ? -1 : 1));
  for (const entry of entries) {
    const child = rel ? `${rel}/${entry.name}` : entry.name;
    const path = join(root, child);
    if (entry.isDirectory()) {
      chmodSync(path, 0o755);
      chmodFiles(root, child);
    } else if (entry.isFile()) chmodSync(path, 0o644);
  }
}
chmodFiles(out);

const outFiles = listFiles(out);
if (outFiles.length > CAPS.outputMaxEntries) fail(`/output holds ${outFiles.length} entries, over 1,000`);
if (totalBytes(out, outFiles) > CAPS.outputMaxBytes) fail('/output is over 64 MiB');

console.log(`bentur-yard: handed in ${gameFiles.length} game files, ${shotFiles.length} screenshots, dossier ${dossier.length} bytes`);
