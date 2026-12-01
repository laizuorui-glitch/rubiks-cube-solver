// Six-view two-phase Rubik's Cube solver.
// Solves each cube in /input/<id>/cube.txt and writes the shortest solution
// found to /output/<id>/solution.txt (moves whitespace-separated, half-turn
// metric). Deterministic: the search budgets by node count, never the wall
// clock, and reads no clock, so two runs write byte-identical outputs.
//
// Method: Kociemba's two-phase algorithm (my own implementation in
// twophase.mjs; coordinates, move tables, pruning tables, IDA* search),
// run on six views of the cube (three orientations x {as-is, inverted},
// views.mjs) with a fixed node budget per view, keeping the shortest
// solution. The cube model (cube.mjs) is the kit's shared subject code
// (MIT, see LICENSE). Node 22 runs this file with types stripped; it uses
// erasable syntax only (no type annotations).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';
import { VIEWS } from './views.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const NODES_PER_VIEW = 3000000;
const MAX_LENGTH = 22;

initTables();
for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  let best = null;
  for (const v of VIEWS) {
    const { moves } = solve(v.toView(cube), { maxLength: MAX_LENGTH, nodes: NODES_PER_VIEW });
    if (!moves) continue;
    const back = v.fromView(moves);
    // Safety net: only accept a solution that replays to the solved cube.
    if (!cube.clone().apply(back).isSolved()) continue;
    if (!best || back.length < best.length) best = back;
  }
  if (!best) {
    // Fallback (should not happen): a single-view search with a larger budget.
    const { moves } = solve(cube, { maxLength: MAX_LENGTH, nodes: NODES_PER_VIEW * 4 });
    if (!moves || !cube.clone().apply(moves).isSolved()) throw new Error(`${id}: no solution found`);
    best = moves;
  }
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), best.map(moveName).join(' ') + '\n');
}
