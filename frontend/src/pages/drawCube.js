import { colors } from './scan.js';
import { add, axes, cross, dot, down, right, rotateBlock, scale } from './solution.js';

const unit = v => scale(v, 1 / Math.sqrt(dot(v, v)));
const camera = unit([0.57, 0.565, 1]);
const horizontal = unit(cross(axes.U, camera));
const vertical = cross(horizontal, camera);
const project = v => [dot(v, horizontal), dot(v, vertical)];
const highlight = '#47edfa';

function tile(ctx, size, radius, fill, edge, width) {
  ctx.beginPath();
  ctx.roundRect(-size / 2, -size / 2, size, size, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = width;
  ctx.stroke();
}

function drawBlock(ctx, block, lit, muted) {
  for (const side of block.sides) {
    const { n, sticker } = side;
    if (dot(camera, n) < 0.0001) continue;
    const center = project(add(block.p, scale(n, 0.496)));
    ctx.save();
    ctx.transform(...project(side.across), ...project(side.vertical), ...center);
    tile(ctx, 1.003, 0.085, '#111a24', '#070d14', 0.02);
    if (sticker) {
      const isCenter = dot(block.p, block.p) < 1.1;
      tile(ctx, 0.903, isCenter ? 0.204 : 0.118, colors[sticker].hex,
        lit ? '#ffffff85' : '#ffffff35', 0.023);
      const gloss = ctx.createLinearGradient(-0.35, -0.46, 0.4, 0.54);
      const brightness = Math.max(0, n[1] * 0.17 - n[0] * 0.04);
      gloss.addColorStop(0, `rgba(255,255,255,${0.12 + brightness})`);
      gloss.addColorStop(0.43, 'rgba(255,255,255,.012)');
      gloss.addColorStop(1, `rgba(10,19,33,${0.075 + Math.max(0, n[0] * 0.12)})`);
      ctx.fillStyle = gloss;
      ctx.fill();
      if (muted) {
        ctx.fillStyle = 'rgba(4,18,30,.24)';
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

function line(ctx, points, thickness, color, closed = false) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const p of points.slice(1)) ctx.lineTo(...p);
  if (closed) ctx.closePath();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = thickness;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function outline(ctx, axis) {
  // Draw the border on every visible surface touched by the turning layer.
  for (const n of [axes.U, axes.R, axes.F]) {
    const direction = dot(axis, n);
    if (direction < 0) continue;
    const a = right(n);
    const b = down(n);
    const center = add(scale(n, 1.501), direction ? [0, 0, 0] : axis);
    const width = dot(axis, a) ? 0.51 : 1.51;
    const height = dot(axis, b) ? 0.51 : 1.51;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) =>
      project(add(center, add(scale(a, u * width), scale(b, v * height)))));
    line(ctx, corners, 0.079, '#061521', true);
    line(ctx, corners, 0.043, highlight, true);
  }
}

function arrow(ctx, { face, axis, turns }) {
  let points;
  if (face === 'F') {
    points = Array.from({ length: 31 }, (_, i) => {
      const theta = -2.54 + i * 1.88 / 30;
      return project([1.06 * Math.cos(theta), -1.06 * Math.sin(theta), 1.52]);
    });
  } else if (face === 'B') {
    // The back face is hidden. Point along its visible edge on top.
    points = [project([1.06, 1.5, -1]), project([-1.06, 1.5, -1])];
  } else if (axis[0]) {
    const x = axis[0];
    points = [project([x, -1.06 * x, 1.5]), project([x, 1.06 * x, 1.5])];
  } else {
    const y = axis[1];
    points = [project([1.1 * y, y, 1.5]), project([-1.1 * y, y, 1.5])];
  }
  if (turns < 0) points.reverse();
  const end = points.at(-1);
  const prev = points.at(-2);
  const angle = Math.atan2(end[1] - prev[1], end[0] - prev[0]);
  const wing = t => [end[0] - 0.265 * Math.cos(angle + t), end[1] - 0.265 * Math.sin(angle + t)];
  for (const [width, color] of [[0.188, '#01151e'], [0.096, highlight]]) {
    line(ctx, points, width, color);
    line(ctx, [wing(0.74), end, wing(-0.74)], width, color);
  }
}

export function drawCube(canvas, solution, index, progress = 0, guide = false) {
  const ctx = canvas.getContext('2d');
  const size = canvas.width;
  const factor = size / 5.45;
  ctx.resetTransform();
  ctx.clearRect(0, 0, size, size);
  ctx.setTransform(factor, 0, 0, factor, size / 2, size * 0.493);
  ctx.save();
  ctx.translate(0, 2.08);
  ctx.scale(1, 0.21);
  const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1.98);
  shadow.addColorStop(0, 'rgba(0,8,16,.36)');
  shadow.addColorStop(1, 'rgba(0,8,16,0)');
  ctx.fillStyle = shadow;
  ctx.fillRect(-2, -2, 4, 4);
  ctx.restore();

  const move = solution.moves[index];
  const layer = [];
  const base = [];
  for (const block of solution.states[index].blocks) {
    if (move && dot(block.p, move.axis) === 1) {
      layer.push(progress ? rotateBlock(block, move, progress) : block);
    } else {
      base.push(block);
    }
  }
  // Sort each layer independently so a partially turned slice stays intact.
  const groups = move && dot(move.axis, camera) > 0 ? [base, layer] : [layer, base];
  for (const group of groups) {
    group.sort((a, b) => dot(a.p, camera) - dot(b.p, camera));
    for (const block of group) drawBlock(ctx, block, guide && group === layer, guide && group === base);
  }
  if (guide && !progress) {
    outline(ctx, move.axis);
    arrow(ctx, move);
  }
}
