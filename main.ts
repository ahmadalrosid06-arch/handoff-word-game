/**
 * HANDOFF! — the hand-in program for this make.fun word-game entry.
 *
 * What it does, in order:
 *   1. finds the two payload trees that live beside this file, game/ and
 *      screenshots/, and refuses to run if either one is missing;
 *   2. copies both trees into the output directory — /output, or the
 *      directory named by the MAKEFUN_OUTPUT_DIR environment variable
 *      when that is set;
 *   3. asks the vendored dossier library (vendor/makefun-game.ts) to
 *      describe the copied trees, and writes the bytes it returns,
 *      untouched, to dossier.json in the same output directory.
 *
 * The gate later rebuilds the dossier from the output trees with the
 * same library and compares the two byte for byte, so this program adds
 * nothing of its own to the dossier: it only carries the files over and
 * writes down what the library hands back.
 */

import { cpSync, existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

/** The dossier house's caps, as the bounty page states them. */
const DOSSIER_CAPS = {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

/** Say what went wrong and stop with a failure status. */
function giveUp(problem: string): never {
  console.error(`hand-in: ${problem}`);
  process.exit(1);
}

/** True when the path exists and is a directory. */
function isDirectory(path: string): boolean {
  return existsSync(path) && statSync(path).isDirectory();
}

/** The directory this program was asked to fill. */
function outputDirectory(): string {
  const named = process.env.MAKEFUN_OUTPUT_DIR;
  const wanted = named !== undefined && named.trim() !== '' ? named : '/output';
  return resolve(wanted);
}

/**
 * Check that one payload tree sits beside this program and return its
 * path. A tree that is not there means there is nothing to hand in.
 */
function payloadTree(root: string, name: 'game' | 'screenshots'): string {
  const tree = join(root, name);
  if (!isDirectory(tree)) {
    giveUp(`no ${name}/ directory beside main.ts (looked in ${root})`);
  }
  return tree;
}

/** Copy one payload tree over, replacing whatever an earlier run left. */
function carryOver(from: string, to: string): void {
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true });
}

/** The hand-in itself: check, copy, describe, write. */
function handIn(): void {
  const root = dirname(fileURLToPath(import.meta.url));

  const gameFrom = payloadTree(root, 'game');
  if (!existsSync(join(gameFrom, 'index.html'))) {
    giveUp('game/index.html is missing, so there is no game to hand in');
  }
  const shotsFrom = payloadTree(root, 'screenshots');

  const out = outputDirectory();
  mkdirSync(out, { recursive: true });
  carryOver(gameFrom, join(out, 'game'));
  carryOver(shotsFrom, join(out, 'screenshots'));

  // Describe the copies rather than the originals, so the dossier
  // speaks about exactly the trees that were handed in.
  const dossier = buildDossier(out, DOSSIER_CAPS);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(
    `hand-in: game/ and screenshots/ copied to ${out}; dossier.json written (${dossier.length} bytes)`,
  );
}

try {
  handIn();
} catch (error) {
  giveUp(error instanceof Error ? error.message : String(error));
}
