// Coordinates point right, up and towards the viewer. Each face is read
// left to right, top to bottom, as viewed from outside that face.
export const axes = {
  F: [0, 0, 1], R: [1, 0, 0], B: [0, 0, -1],
  L: [-1, 0, 0], U: [0, 1, 0], D: [0, -1, 0],
};
const names = { F: 'Front', R: 'Right', B: 'Back', L: 'Left', U: 'Top', D: 'Bottom' };

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const scale = (v, k) => v.map(x => x * k);
export const add = (a, b) => a.map((x, i) => x + b[i]);
export const right = n => n[1] ? axes.R : cross(axes.U, n);
export const down = n => cross(right(n), n);
const indexOfSticker = (p, n) => 4 + dot(p, right(n)) + 3 * dot(p, down(n));

function makeCube(faces) {
  const blocks = [];
  for (let x = -1; x <= 1; x++) {
    for (let y = -1; y <= 1; y++) {
      for (let z = -1; z <= 1; z++) {
        if (!x && !y && !z) continue;
        const p = [x, y, z];
        const sides = Object.entries(axes).map(([key, n]) => ({
          n, across: right(n), vertical: down(n),
          sticker: dot(p, n) === 1 ? faces[names[key]][indexOfSticker(p, n)] : null,
        }));
        blocks.push({ p, sides });
      }
    }
  }
  return blocks;
}

// Only the nine blocks in the turning layer move. Snap completed turns
// to integer coordinates so replay and stepping back never accumulate drift.
export function rotateBlock(block, move, fraction) {
  const { axis, turns } = move;
  const angle = -turns * fraction * Math.PI / 2;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  function rotate(v) {
    const tangent = cross(axis, v);
    return v.map((value, i) => {
      const result = axis[i] ? value : cos * value + sin * tangent[i];
      return fraction === 1 ? Math.round(result) : result;
    });
  }
  return {
    p: rotate(block.p),
    sides: block.sides.map(side => ({
      n: rotate(side.n), across: rotate(side.across), vertical: rotate(side.vertical),
      sticker: side.sticker,
    })),
  };
}

function readFaces(blocks) {
  const faces = {};
  for (const [key, n] of Object.entries(axes)) {
    const grid = Array(9);
    for (const { p, sides } of blocks) {
      if (dot(p, n) === 1) {
        grid[indexOfSticker(p, n)] = sides.find(side => dot(side.n, n) === 1).sticker;
      }
    }
    faces[names[key]] = grid;
  }
  return faces;
}

function parseMove(token) {
  if (!/^[FRBLUD]['2]?$/.test(token)) {
    throw new Error('The solver returned an unsupported move. Please retry.');
  }
  const face = token[0];
  const reverse = token.endsWith("'");
  const turns = token.endsWith('2') ? 2 : reverse ? -1 : 1;
  const instructions = {
    U: reverse ? 'Turn the top row to the right' : 'Turn the top row to the left',
    D: reverse ? 'Turn the bottom row to the left' : 'Turn the bottom row to the right',
    R: reverse ? 'Turn the right column down' : 'Turn the right column up',
    L: reverse ? 'Turn the left column up' : 'Turn the left column down',
    F: reverse ? 'Turn the front face counterclockwise' : 'Turn the front face clockwise',
    B: reverse ? 'Move the back row right' : 'Move the back row left',
  };
  const amount = turns === 2 ? 'Two quarter turns (180°)' : 'One quarter turn (90°)';
  return {
    face, axis: axes[face], turns, instruction: instructions[face],
    detail: face === 'B' ? 'On top · ' + amount : amount,
  };
}

export function buildSolution(reviewed, solution) {
  const moves = solution.trim() ? solution.trim().split(/\s+/).map(parseMove) : [];
  const states = [{ blocks: makeCube(reviewed), faces: reviewed }];
  for (const move of moves) {
    const blocks = states.at(-1).blocks.map(block =>
      dot(block.p, move.axis) === 1 ? rotateBlock(block, move, 1) : block);
    states.push({ blocks, faces: readFaces(blocks) });
  }

  // Don't teach a sequence that doesn't solve this exact scan.
  for (const [name, stickers] of Object.entries(states.at(-1).faces)) {
    if (stickers.some(code => code !== reviewed[name][4])) {
      throw new Error('The solution did not match the reviewed cube. Check the faces and try again.');
    }
  }
  return { moves, states };
}
