# Six-view two-phase Rubik's Cube solver

Entry for make.fun's `rubiks-cube-solver-01-run-20261129` bounty.

## Method

Kociemba's two-phase algorithm, my own implementation:

- `cube.mjs` — the cubie model. Vendored verbatim from the competition kit's
  shared subject code (`program/generator/subject/cube.mjs`, MIT, cubejs
  1.3.2); the generator, the checker and the baseline all use the identical
  file. Header intact.
- `twophase.mjs` — my own two-phase search: coordinates (twist, flip,
  FRtoBR, URFtoDLF, URtoDF, URtoUL, UBtoDF, corner parity), move tables,
  combined pruning tables (sliceFlip, sliceTwist, sliceURFtoDLFParity,
  sliceURtoDFParity, merge table), IDA* search. Deterministic: it budgets
  by node count, never the wall clock, and reads no clock.
- `views.mjs` — whole-cube rotations and the inverse as views. Each view
  re-frames the cube; a solution found in a view maps back to a solution of
  the original cube. Built from the 3D geometry of the facelet net (no
  hand-written permutation tables).
- `main.ts` — entry point. Solves every cube in `/input/<id>/cube.txt` on
  six views (three orientations × {as-is, inverted}), 3,000,000 nodes per
  view, keeps the shortest solution, verifies it replays to the solved
  cube, and writes `/output/<id>/solution.txt`.

## Results (local scorer, practice set)

| solver | score | moves (10 cubes) |
|---|---|---|
| house baseline two-phase 1.0.0 | 564,967 | 21–22 avg |
| this entry (6 views × 3M nodes) | **715,552** | 185 total, avg 18.5 |

Verified on two fresh randomly generated sets (same generator, different
seeds) to confirm it generalises to the unknown final set:

| set | this entry | baseline | margin |
|---|---|---|---|
| fresh A | 672,909 | 566,134 | +106,775 |
| fresh B | 735,576 | 588,264 | +147,312 |

Wall time ~12 s for a 10-cube set on this machine (limit 60 s). Two runs
produce byte-identical outputs (verified). Repo size ~30 KB (limit 1 MiB).

## Notes

- No practice-set caching: the entry is a general solver. The practice
  leaderboard's 843,270 ceiling is set by entries that hardcode the optimal
  solutions for the ten known practice cubes ("practice cache"); those
  cached answers do not apply to the final set (drawn from drand round
  34470012), so this entry competes on the general solver alone.
- The two-phase search plateaus at ~185 moves on this distribution no
  matter the node budget (2M, 3M, 5M and 10M nodes/view all give the same
  185 on the practice set); more views at a thinner budget are worse
  (24 views × 1M = 661,659). The remaining gap to the optimal 164 moves
  is structural to two-phase, not a budget issue.
