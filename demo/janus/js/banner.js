import * as THREE from 'three';

// The sanjak's breeze, recomputed every frame from elapsed time. It mirrors
// demo/janus/source/banner.py: rows keep their surface length exactly (the ripple profile
// becomes segment angles integrated from the hoist), droop in the cloth plane by a chord
// angle that swells over 10 s, and every period divides 20 s so the cycle loops.

const TAU = Math.PI * 2;

function readParameters(extras) {
  const parameters = {};
  for (const [key, value] of Object.entries(extras)) {
    if (key.startsWith('banner_')) parameters[key.slice(7)] = value;
  }
  return parameters;
}

function createShape(p) {
  const swellPhase = Math.asin((p.droopMid - p.droopRest) / p.droopSwing);
  const k1 = TAU / p.rippleLength;
  const w1 = TAU / p.ripplePeriod;
  const q1 = TAU / p.rippleSlant;
  const k2 = TAU / p.smallLength;
  const w2 = TAU / p.smallPeriod;
  const q2 = TAU / p.smallSlant;
  const columns = p.columns + 1;
  const rows = p.rows + 1;
  const out = new Float32Array(rows * columns * 3);
  const offsets = new Float64Array(columns);
  return function shape(t) {
    const swell = Math.sin((TAU * t) / p.swellPeriod + swellPhase);
    const theta = THREE.MathUtils.degToRad(p.droopMid - p.droopSwing * swell);
    const gust = 1 + 0.2 * swell;
    for (let row = 0; row < rows; row += 1) {
      const v = -p.fringe + row * p.dv;
      for (let column = 0; column < columns; column += 1) {
        const s = column * p.ds;
        const envelope = Math.min(Math.max(s / p.width, 0), 1) ** p.envelopePower;
        const ripple = p.rippleAmp * Math.sin(k1 * s - w1 * t + q1 * v);
        const small = p.smallAmp * Math.sin(k2 * s - w2 * t + q2 * v + 1.3);
        const drape = p.drapeAmp * Math.sin((TAU * (0.9 * s + 1.2 * v)) / 0.9 + 0.5);
        offsets[column] = envelope * (gust * (ripple + small) + drape);
      }
      let x = p.hoistOffset;
      let y = v;
      let n = 0;
      let index = row * columns * 3;
      out[index] = x;
      out[index + 1] = y;
      out[index + 2] = -n;
      for (let column = 0; column < columns - 1; column += 1) {
        const alpha = Math.atan2(offsets[column + 1] - offsets[column], p.ds);
        const middle = (column + 0.5) * p.ds;
        const phi = theta + p.droopCurve * (middle / p.width - 0.5);
        const step = p.ds * Math.cos(alpha);
        x += step * Math.cos(phi);
        y -= step * Math.sin(phi);
        n += p.ds * Math.sin(alpha);
        index += 3;
        out[index] = x;
        out[index + 1] = y;
        out[index + 2] = -n;
      }
    }
    return out;
  };
}

export function createBanner(mesh) {
  if (!mesh) return { update() {}, reach: () => 0 };
  const p = readParameters(mesh.userData);
  const geometry = mesh.geometry;
  const cloth = geometry.attributes.uv1;
  const position = geometry.attributes.position;
  const columns = p.columns + 1;
  const lookup = new Uint32Array(position.count);
  // glTF stores texture coordinates with V flipped, so the cloth's v comes back as 1 - v.
  for (let index = 0; index < position.count; index += 1) {
    const column = Math.round(cloth.getX(index) / p.ds);
    const row = Math.round((1 - cloth.getY(index) + p.fringe) / p.dv);
    lookup[index] = (row * columns + column) * 3;
  }
  const shape = createShape(p);
  position.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  function update(time) {
    const grid = shape(time);
    const array = position.array;
    for (let index = 0; index < position.count; index += 1) {
      const source = lookup[index];
      array[index * 3] = grid[source];
      array[index * 3 + 1] = grid[source + 1];
      array[index * 3 + 2] = grid[source + 2];
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
  }
  function reach() {
    const point = new THREE.Vector3();
    let widest = 0;
    mesh.updateWorldMatrix(true, false);
    for (let step = 0; step < 40; step += 1) {
      const grid = shape((step / 40) * p.period);
      for (let index = 0; index < grid.length; index += 3) {
        point.set(grid[index], grid[index + 1], grid[index + 2]).applyMatrix4(mesh.matrixWorld);
        widest = Math.max(widest, Math.hypot(point.x, point.z));
      }
    }
    return widest;
  }
  return { update, reach };
}
