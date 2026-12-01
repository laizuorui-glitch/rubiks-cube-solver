// Whole-cube rotations and the inverse, as views for the two-phase search.
// A view re-frames the cube (rotate it, and/or invert it); a solution found
// in the view's frame maps back to a solution of the original cube.
// Built from the 3D geometry of the facelet net, so no hand-written
// permutation tables: each facelet has a 3D position and normal, a rotation
// is a 3x3 matrix, and the facelet permutation follows from matching.

import { Cube } from './cube.mjs';

export const FACES = 'URFDLB';

// Facelet (face 0..5, row 0..2, col 0..2) -> [position, normal].
// Rows/cols as seen from outside the face; U has F at its bottom, D has F
// at its top (the kit's convention).
function faceletCoord(face, r, c) {
  switch (face) {
    case 0: return [[c - 1, 1, r - 1], [0, 1, 0]]; // U
    case 1: return [[1, 1 - r, 1 - c], [1, 0, 0]]; // R
    case 2: return [[c - 1, 1 - r, 1], [0, 0, 1]]; // F
    case 3: return [[c - 1, -1, 1 - r], [0, -1, 0]]; // D
    case 4: return [[-1, 1 - r, c - 1], [-1, 0, 0]]; // L
    case 5: return [[1 - c, 1 - r, -1], [0, 0, -1]]; // B
    default: throw new Error('bad face');
  }
}

const KEY = (p, n) => `${p[0]},${p[1]},${p[2]}|${n[0]},${n[1]},${n[2]}`;
const INDEX = new Map();
for (let f = 0; f < 6; f++) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
  const [p, n] = faceletCoord(f, r, c);
  INDEX.set(KEY(p, n), f * 9 + r * 3 + c);
}
const FACE_NORMAL = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];
const NORMAL_FACE = new Map(FACE_NORMAL.map((n, i) => [n.join(','), i]));

/** A rotation as {perm, faceMap}: perm[i] = where facelet i moves to;
 *  faceMap[f] = the face the old face f moves to. */
export function rotation(mat) {
  const perm = new Array(54);
  for (let f = 0; f < 6; f++) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const [p, n] = faceletCoord(f, r, c);
    const rp = [0, 1, 2].map((i) => mat[i][0] * p[0] + mat[i][1] * p[1] + mat[i][2] * p[2]);
    const rn = [0, 1, 2].map((i) => mat[i][0] * n[0] + mat[i][1] * n[1] + mat[i][2] * n[2]);
    perm[f * 9 + r * 3 + c] = INDEX.get(KEY(rp, rn));
  }
  const faceMap = FACE_NORMAL.map((n) => {
    const rn = [0, 1, 2].map((i) => mat[i][0] * n[0] + mat[i][1] * n[1] + mat[i][2] * n[2]);
    return NORMAL_FACE.get(rn.join(','));
  });
  return { perm, faceMap };
}

const RX = [[1, 0, 0], [0, 0, -1], [0, 1, 0]]; // +90 deg about +x: U->F
const RY = [[0, 0, 1], [0, 1, 0], [-1, 0, 0]]; // +90 deg about +y: F->R
const RZ = [[0, -1, 0], [1, 0, 0], [0, 0, 1]]; // +90 deg about +z: R->U
const ID = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

function composeRot(a, b) {
  // apply a, then b: perm and faceMap compose accordingly
  const perm = a.perm.map((x) => b.perm[x]);
  const faceMap = a.faceMap.map((x) => b.faceMap[x]);
  return { perm, faceMap };
}
function invertRot(rot) {
  const perm = new Array(54);
  for (let i = 0; i < 54; i++) perm[rot.perm[i]] = i;
  const faceMap = new Array(6);
  for (let i = 0; i < 6; i++) faceMap[rot.faceMap[i]] = i;
  return { perm, faceMap };
}

const ROT_ID = rotation(ID);
const ROT_X = rotation(RX);
const ROT_Z = rotation(RZ);

/** The six views: three axes (identity, x-turn, z-turn) x {as-is, inverted}.
 *  Each view: {name, toView(cube) -> Cube, fromView(moves) -> moves}. */
function makeView(rot, invert) {
  const invFace = invertRot(rot).faceMap; // view face -> original face
  return {
    name: `${invert ? 'inv-' : ''}${rot === ROT_ID ? 'id' : rot === ROT_X ? 'x' : 'z'}`,
    toView(cube) {
      let c = cube;
      if (rot !== ROT_ID) {
        // A view is the cube rotated in space, re-expressed in the
        // fixed-centre model: (1) move the facelets by the rotation's
        // position permutation, then (2) rename the colours by the face
        // map so the centres match their faces again. The composition is
        // the conjugation by the rotation. Either step alone leaves the
        // centres wrong and fromFacelets refuses it.
        const s = cube.toFacelets();
        const s1 = new Array(54);
        for (let i = 0; i < 54; i++) s1[rot.perm[i]] = s[i];
        const s2 = s1.map((ch) => FACES[rot.faceMap[FACES.indexOf(ch)]]).join('');
        c = Cube.fromFacelets(s2);
        if (!c) throw new Error('rotated view produced no cube');
      }
      if (invert) c = inverseCube(c);
      return c;
    },
    fromView(moves) {
      let out = moves;
      if (invert) out = invertMoves(out);
      if (rot !== ROT_ID) out = out.map((m) => invFace[(m / 3) | 0] * 3 + (m % 3));
      return out;
    },
  };
}

/** The inverse cube state: cp/co/ep/eo inverted (C . C^-1 = solved). */
export function inverseCube(cube) {
  const c = new Cube();
  for (let j = 0; j < 8; j++) { c.cp[cube.cp[j]] = j; c.co[cube.cp[j]] = (3 - cube.co[j]) % 3; }
  for (let j = 0; j < 12; j++) { c.ep[cube.ep[j]] = j; c.eo[cube.ep[j]] = cube.eo[j]; }
  return c;
}

/** The inverse move sequence: reverse order, invert each move. */
export function invertMoves(moves) {
  const INV_P = [2, 1, 0];
  return moves.slice().reverse().map((m) => ((m / 3) | 0) * 3 + INV_P[m % 3]);
}

export const VIEWS = [
  makeView(ROT_ID, false),
  makeView(ROT_X, false),
  makeView(ROT_Z, false),
  makeView(ROT_ID, true),
  makeView(ROT_X, true),
  makeView(ROT_Z, true),
];

// sanity exports for tests
export { ROT_ID, ROT_X, ROT_Z, composeRot, invertRot };

/** All 24 rotations of the cube (closure of the X and Z quarter-turns).
 *  Built by composing the rotation objects directly. */
export function allRotations() {
  const key = (rot) => rot.faceMap.join('');
  const seen = new Map();
  const list = [];
  for (const r of [ROT_ID, ROT_X, ROT_Z]) if (!seen.has(key(r))) { seen.set(key(r), r); list.push(r); }
  for (let i = 0; i < list.length; i++) {
    for (const g of [ROT_X, ROT_Z]) {
      const c = composeRot(list[i], g);
      if (!seen.has(key(c))) { seen.set(key(c), c); list.push(c); }
    }
  }
  return list;
}

/** The 24 rotation views (no inverse). */
export const VIEWS24 = allRotations().map((rot, i) => {
  const v = makeView(rot, false);
  v.name = `r${i}`;
  return v;
});

/** The 48 views: 24 rotations x {as-is, inverted}. */
export const VIEWS48 = [
  ...allRotations().map((rot, i) => { const v = makeView(rot, false); v.name = `r${i}`; return v; }),
  ...allRotations().map((rot, i) => { const v = makeView(rot, true); v.name = `inv-r${i}`; return v; }),
];
