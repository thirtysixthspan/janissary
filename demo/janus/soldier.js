// Yusuf, the Janissary standard-bearer: one classic script, no modules, no network.
// Every THREE and DOM access stays inside a function, and the page starts only when
// document exists, so a bare node:vm evaluation defines the pure constants below.

var FIGURE_HEIGHT_M = 1.85;
var BORK_CROWN_FRACTION = 0.9226;
var SOLE_TO_FINIAL_M = FIGURE_HEIGHT_M / BORK_CROWN_FRACTION;

// Heights in metres above the sole, converted from the reference manifest's
// sole-to-finial fractions. The finial is the figure's highest point.
var FIGURE_LANDMARKS = {
  finialTip: 1 * SOLE_TO_FINIAL_M,
  plumeTip: 0.9391 * SOLE_TO_FINIAL_M,
  borkCrown: 0.9226 * SOLE_TO_FINIAL_M,
  borkBase: 0.8519 * SOLE_TO_FINIAL_M,
  chin: 0.6181 * SOLE_TO_FINIAL_M,
  shoulder: 0.6082 * SOLE_TO_FINIAL_M,
  sashTop: 0.3959 * SOLE_TO_FINIAL_M,
  sashBottom: 0.3465 * SOLE_TO_FINIAL_M,
  skirtHem: 0.1531 * SOLE_TO_FINIAL_M,
  knee: 0.1284 * SOLE_TO_FINIAL_M,
  bootTop: 0.0996 * SOLE_TO_FINIAL_M,
  bannerTop: 0.9292 * SOLE_TO_FINIAL_M,
  bannerBottom: 0.0132 * SOLE_TO_FINIAL_M,
};

// The figure faces +z; its own right side is -x. The staff is planted on that side,
// just outside the right boot, so the banner hangs away from the body.
var STAFF_X = -0.24;
var STAFF_Z = 0.14;

// The staff shaft radius is shared with the staff builder, and GRIP_CLEARANCE is
// the gap the finger-wrap math keeps between any finger surface and the shaft.
var STAFF_RADIUS = 0.014;
var GRIP_CLEARANCE = 0.0015;
var FINGER_RADIUS = 0.0075;

// Plain numbers only: the arm lengths, shoulder and grip points, and unit elbow poles
// in figure-root space. The resting idle re-solves these without touching THREE.
var ARM_RIG = {
  upperArm: 0.3,
  forearm: 0.26,
  shoulderLeft: [0.19, 1.19, 0],
  shoulderRight: [-0.19, 1.19, 0],
  gripLeft: [STAFF_X, 0.865, STAFF_Z],
  gripRight: [STAFF_X, 1.007, STAFF_Z],
  elbowPoleLeft: [0.94, -0.32, -0.11],
  elbowPoleRight: [-0.9, -0.37, -0.24],
  staffRadius: STAFF_RADIUS,
};

// Eye layers: a full sclera sphere, then an iris cap and a smaller pupil cap
// stacked outward from its surface, so the layers shrink outward and never z-fight.
var EYE_RADIUS = 0.012;
var IRIS_RADIUS = 0.0062;
var PUPIL_RADIUS = 0.0026;
var IRIS_OFFSET = 0.0004;
var PUPIL_OFFSET = 0.0008;

// Hand-baked cross-sections from the checked-in reference profiles (the page never
// reads that file). Row i of 64 sits at height i / 63 of the sole-to-finial height; a
// part takes every sample inside its manifest landmark span. halfWidth and halfDepth
// are metres. widthFrom and depthFrom record where each number came from: 'front' is
// the south view's silhouette, 'hand' is a hand-tuned value. In yusuf-fallback mode the
// head rows are rescaled about the chin to adult proportion (one seventh of the
// sole-to-crown height).
var REFERENCE_PROFILES = {
  soleToCrownM: 1.85,
  soleToFinialM: 2.0052,
  parts: {
    bork: [
      { h: 1.7187, halfWidth: 0.1352, halfDepth: 0.1217, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.7506, halfWidth: 0.0901, halfDepth: 0.0811, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.7824, halfWidth: 0.0764, halfDepth: 0.0688, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.8142, halfWidth: 0.0627, halfDepth: 0.0565, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.8461, halfWidth: 0.049, halfDepth: 0.0441, widthFrom: 'front', depthFrom: 'hand' },
    ],
    head: [
      { h: 1.2405, halfWidth: 0.1126, halfDepth: 0.0811, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.2584, halfWidth: 0.106, halfDepth: 0.0763, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.2764, halfWidth: 0.106, halfDepth: 0.0763, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.2943, halfWidth: 0.106, halfDepth: 0.0763, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.3123, halfWidth: 0.0983, halfDepth: 0.0708, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.3302, halfWidth: 0.0983, halfDepth: 0.0708, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.3481, halfWidth: 0.0983, halfDepth: 0.0708, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.3661, halfWidth: 0.0983, halfDepth: 0.0708, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.384, halfWidth: 0.0983, halfDepth: 0.0708, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.402, halfWidth: 0.0983, halfDepth: 0.0708, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.4199, halfWidth: 0.0983, halfDepth: 0.0708, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.4379, halfWidth: 0.0983, halfDepth: 0.0708, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.4558, halfWidth: 0.106, halfDepth: 0.0763, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.4737, halfWidth: 0.106, halfDepth: 0.0763, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.4917, halfWidth: 0.0983, halfDepth: 0.0708, widthFrom: 'front', depthFrom: 'hand' },
    ],
    kaftanSkirt: [
      { h: 0.3183, halfWidth: 0.3329, halfDepth: 0.2397, widthFrom: 'front', depthFrom: 'hand' },
      { h: 0.3501, halfWidth: 0.3211, halfDepth: 0.2312, widthFrom: 'front', depthFrom: 'hand' },
      { h: 0.3819, halfWidth: 0.3779, halfDepth: 0.2721, widthFrom: 'front', depthFrom: 'hand' },
      { h: 0.4138, halfWidth: 0.3779, halfDepth: 0.2721, widthFrom: 'front', depthFrom: 'hand' },
      { h: 0.4456, halfWidth: 0.3661, halfDepth: 0.2636, widthFrom: 'front', depthFrom: 'hand' },
      { h: 0.4774, halfWidth: 0.16, halfDepth: 0.1152, widthFrom: 'hand', depthFrom: 'hand' },
      { h: 0.5093, halfWidth: 0.16, halfDepth: 0.1152, widthFrom: 'hand', depthFrom: 'hand' },
      { h: 0.5411, halfWidth: 0.16, halfDepth: 0.1152, widthFrom: 'hand', depthFrom: 'hand' },
      { h: 0.5729, halfWidth: 0.16, halfDepth: 0.1152, widthFrom: 'hand', depthFrom: 'hand' },
      { h: 0.6047, halfWidth: 0.16, halfDepth: 0.1152, widthFrom: 'hand', depthFrom: 'hand' },
      { h: 0.6366, halfWidth: 0.16, halfDepth: 0.1152, widthFrom: 'hand', depthFrom: 'hand' },
      { h: 0.6684, halfWidth: 0.16, halfDepth: 0.1152, widthFrom: 'hand', depthFrom: 'hand' },
    ],
    salvar: [
      { h: 0.2228, halfWidth: 0.1165, halfDepth: 0.0722, widthFrom: 'front', depthFrom: 'hand' },
      { h: 0.2546, halfWidth: 0.1557, halfDepth: 0.0965, widthFrom: 'front', depthFrom: 'hand' },
      { h: 0.2865, halfWidth: 0.3339, halfDepth: 0.207, widthFrom: 'front', depthFrom: 'hand' },
    ],
    boots: [
      { h: 0, halfWidth: 0.1038, halfDepth: 0.0623, widthFrom: 'front', depthFrom: 'hand' },
      { h: 0.0318, halfWidth: 0.1322, halfDepth: 0.0793, widthFrom: 'front', depthFrom: 'hand' },
      { h: 0.0637, halfWidth: 0.1312, halfDepth: 0.0787, widthFrom: 'front', depthFrom: 'hand' },
      { h: 0.0955, halfWidth: 0.1057, halfDepth: 0.0634, widthFrom: 'front', depthFrom: 'hand' },
      { h: 0.1273, halfWidth: 0.0989, halfDepth: 0.0593, widthFrom: 'front', depthFrom: 'hand' },
      { h: 0.1591, halfWidth: 0.0862, halfDepth: 0.0517, widthFrom: 'front', depthFrom: 'hand' },
      { h: 0.191, halfWidth: 0.1057, halfDepth: 0.0634, widthFrom: 'front', depthFrom: 'hand' },
    ],
    banner: [
      { h: 0.0318, halfWidth: 0.0299, halfDepth: 0.0036, widthFrom: 'hand', depthFrom: 'hand' },
      { h: 0.0637, halfWidth: 0.0294, halfDepth: 0.0035, widthFrom: 'hand', depthFrom: 'hand' },
      { h: 0.0955, halfWidth: 0.0289, halfDepth: 0.0035, widthFrom: 'hand', depthFrom: 'hand' },
      { h: 0.1273, halfWidth: 0.0284, halfDepth: 0.0034, widthFrom: 'hand', depthFrom: 'hand' },
      { h: 0.1591, halfWidth: 0.0278, halfDepth: 0.0033, widthFrom: 'hand', depthFrom: 'hand' },
      { h: 0.191, halfWidth: 0.0273, halfDepth: 0.0033, widthFrom: 'hand', depthFrom: 'hand' },
      { h: 0.2228, halfWidth: 0.0268, halfDepth: 0.0032, widthFrom: 'hand', depthFrom: 'hand' },
      { h: 0.2546, halfWidth: 0.0263, halfDepth: 0.0032, widthFrom: 'hand', depthFrom: 'hand' },
      { h: 0.2865, halfWidth: 0.0258, halfDepth: 0.0031, widthFrom: 'hand', depthFrom: 'hand' },
      { h: 0.3183, halfWidth: 0.0252, halfDepth: 0.003, widthFrom: 'hand', depthFrom: 'hand' },
      { h: 0.3501, halfWidth: 0.0247, halfDepth: 0.003, widthFrom: 'hand', depthFrom: 'hand' },
      { h: 0.3819, halfWidth: 0.0242, halfDepth: 0.0029, widthFrom: 'hand', depthFrom: 'hand' },
      { h: 0.4138, halfWidth: 0.0237, halfDepth: 0.0028, widthFrom: 'hand', depthFrom: 'hand' },
      { h: 0.4456, halfWidth: 0.0232, halfDepth: 0.0028, widthFrom: 'hand', depthFrom: 'hand' },
      { h: 0.4774, halfWidth: 0.1547, halfDepth: 0.0186, widthFrom: 'front', depthFrom: 'hand' },
      { h: 0.5093, halfWidth: 0.1802, halfDepth: 0.0216, widthFrom: 'front', depthFrom: 'hand' },
      { h: 0.5411, halfWidth: 0.1802, halfDepth: 0.0216, widthFrom: 'front', depthFrom: 'hand' },
      { h: 0.5729, halfWidth: 0.1802, halfDepth: 0.0216, widthFrom: 'front', depthFrom: 'hand' },
      { h: 0.6047, halfWidth: 0.1802, halfDepth: 0.0216, widthFrom: 'front', depthFrom: 'hand' },
      { h: 0.6366, halfWidth: 0.1684, halfDepth: 0.0202, widthFrom: 'front', depthFrom: 'hand' },
      { h: 0.6684, halfWidth: 0.1684, halfDepth: 0.0202, widthFrom: 'front', depthFrom: 'hand' },
      { h: 0.7002, halfWidth: 0.1684, halfDepth: 0.0202, widthFrom: 'front', depthFrom: 'hand' },
      { h: 0.7321, halfWidth: 0.1684, halfDepth: 0.0202, widthFrom: 'front', depthFrom: 'hand' },
      { h: 0.7639, halfWidth: 0.1527, halfDepth: 0.0183, widthFrom: 'front', depthFrom: 'hand' },
      { h: 0.7957, halfWidth: 0.1527, halfDepth: 0.0183, widthFrom: 'front', depthFrom: 'hand' },
      { h: 0.8275, halfWidth: 0.1429, halfDepth: 0.0172, widthFrom: 'front', depthFrom: 'hand' },
      { h: 0.8594, halfWidth: 0.1547, halfDepth: 0.0186, widthFrom: 'front', depthFrom: 'hand' },
      { h: 0.8912, halfWidth: 0.1841, halfDepth: 0.0221, widthFrom: 'front', depthFrom: 'hand' },
      { h: 0.923, halfWidth: 0.2115, halfDepth: 0.0254, widthFrom: 'front', depthFrom: 'hand' },
      { h: 0.9549, halfWidth: 0.2115, halfDepth: 0.0254, widthFrom: 'front', depthFrom: 'hand' },
      { h: 0.9867, halfWidth: 0.2115, halfDepth: 0.0254, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.0185, halfWidth: 0.2115, halfDepth: 0.0254, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.0503, halfWidth: 0.2115, halfDepth: 0.0254, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.0822, halfWidth: 0.2115, halfDepth: 0.0254, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.114, halfWidth: 0.2115, halfDepth: 0.0254, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.1458, halfWidth: 0.1978, halfDepth: 0.0237, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.1777, halfWidth: 0.1978, halfDepth: 0.0237, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.2095, halfWidth: 0.1978, halfDepth: 0.0237, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.2413, halfWidth: 0.1821, halfDepth: 0.0219, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.2731, halfWidth: 0.1821, halfDepth: 0.0219, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.305, halfWidth: 0.1821, halfDepth: 0.0219, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.3368, halfWidth: 0.1821, halfDepth: 0.0219, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.3686, halfWidth: 0.1684, halfDepth: 0.0202, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.4005, halfWidth: 0.1684, halfDepth: 0.0202, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.4323, halfWidth: 0.1684, halfDepth: 0.0202, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.4641, halfWidth: 0.1547, halfDepth: 0.0186, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.4959, halfWidth: 0.1547, halfDepth: 0.0186, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.5278, halfWidth: 0.141, halfDepth: 0.0169, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.5596, halfWidth: 0.141, halfDepth: 0.0169, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.5914, halfWidth: 0.1273, halfDepth: 0.0153, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.6233, halfWidth: 0.1273, halfDepth: 0.0153, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.6551, halfWidth: 0.1136, halfDepth: 0.0136, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.6869, halfWidth: 0.1116, halfDepth: 0.0134, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.7187, halfWidth: 0.0979, halfDepth: 0.0117, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.7506, halfWidth: 0.0842, halfDepth: 0.0101, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.7824, halfWidth: 0.0842, halfDepth: 0.0101, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.8142, halfWidth: 0.0705, halfDepth: 0.0085, widthFrom: 'front', depthFrom: 'hand' },
      { h: 1.8461, halfWidth: 0.0548, halfDepth: 0.0066, widthFrom: 'front', depthFrom: 'hand' },
    ],
  },
};

// Linear interpolation of a part's baked rows at a height in metres.
function profileAt(part, height) {
  var rows = REFERENCE_PROFILES.parts[part];
  if (!rows || rows.length === 0) return { halfWidth: 0.05, halfDepth: 0.04 };
  if (height <= rows[0].h) return rows[0];
  if (height >= rows.at(-1).h) return rows.at(-1);
  for (var index = 1; index < rows.length; index += 1) {
    var upper = rows[index];
    if (height > upper.h) continue;
    var lower = rows[index - 1];
    var mix = (height - lower.h) / (upper.h - lower.h);
    return {
      halfWidth: lower.halfWidth + (upper.halfWidth - lower.halfWidth) * mix,
      halfDepth: lower.halfDepth + (upper.halfDepth - lower.halfDepth) * mix,
    };
  }
  return rows.at(-1);
}

// A smooth fold-ridge multiplier: 1 plus a small wave whose strength follows an
// envelope over the spine, staying between 2% and 5% of the local radius.
function foldRidges(options) {
  var ridges = options.ridges;
  var amplitude = options.amplitude;
  var phase = options.phase || 0;
  var envelope = options.envelope || function () {
    return 1;
  };
  return function (t, angle) {
    return 1 + amplitude * envelope(t) * Math.sin(ridges * angle + phase * t);
  };
}

// Sweeps superellipse cross-sections along a CatmullRom spine, using the curve's
// Frenet frames so the sections never twist. Indexed position, normal, and UV
// attributes; smooth averaged normals; both ends closed with two shrinking rings
// and a centre fan, so every cap edge is beveled.
function loftGeometry(options) {
  var spine = options.spine;
  var radialSegments = options.radialSegments || 24;
  var spineSegments = options.spineSegments || Math.max(2, Math.ceil(spine.getLength() / 0.02));
  var exponent = options.exponent || 2;
  var halfWidth = options.halfWidth;
  var halfDepth = options.halfDepth;
  var fold = options.fold;
  var bevel = options.bevel === undefined ? 0.5 : options.bevel;
  var frames = spine.computeFrenetFrames(spineSegments, false);
  var positions = [];
  var uvs = [];
  var indices = [];
  var superellipse = 2 / exponent;

  function shaped(angle) {
    var cosine = Math.cos(angle);
    var sine = Math.sin(angle);
    return {
      x: Math.sign(cosine) * Math.pow(Math.abs(cosine), superellipse),
      z: Math.sign(sine) * Math.pow(Math.abs(sine), superellipse),
    };
  }

  for (let ring = 0; ring <= spineSegments; ring += 1) {
    let t = ring / spineSegments;
    let point = spine.getPointAt(t);
    let normal = frames.normals[ring];
    let binormal = frames.binormals[ring];
    let width = halfWidth(t);
    let depth = halfDepth(t);
    for (let step = 0; step < radialSegments; step += 1) {
      let angle = (step / radialSegments) * Math.PI * 2;
      let shape = shaped(angle);
      let ridge = 1;
      if (fold) {
        // The section's world direction lets a fold describe facial planes in
        // figure space (0 is +x, pi/2 is +z) instead of frame-relative angles.
        let worldAngle = Math.atan2(
          normal.z * Math.cos(angle) + binormal.z * Math.sin(angle),
          normal.x * Math.cos(angle) + binormal.x * Math.sin(angle),
        );
        ridge = fold(t, angle, worldAngle);
      }
      let offsetX = shape.x * width * ridge;
      let offsetZ = shape.z * depth * ridge;
      positions.push(
        point.x + normal.x * offsetX + binormal.x * offsetZ,
        point.y + normal.y * offsetX + binormal.y * offsetZ,
        point.z + normal.z * offsetX + binormal.z * offsetZ,
      );
      uvs.push(step / radialSegments, t);
    }
  }

  for (let band = 0; band < spineSegments; band += 1) {
    for (let step = 0; step < radialSegments; step += 1) {
      let next = (step + 1) % radialSegments;
      let a = band * radialSegments + step;
      let b = band * radialSegments + next;
      let c = (band + 1) * radialSegments + step;
      let d = (band + 1) * radialSegments + next;
      indices.push(a, b, c, b, d, c);
    }
  }

  function cap(end, outward) {
    let ring = end === 0 ? 0 : spineSegments;
    let t = end === 0 ? 0 : 1;
    let point = spine.getPointAt(t);
    let normal = frames.normals[ring];
    let binormal = frames.binormals[ring];
    let tangent = frames.tangents[ring].clone().multiplyScalar(outward);
    let width = halfWidth(t);
    let depth = halfDepth(t);
    let length = bevel * Math.min(width, depth);
    let scales = [0.86, 0.55];
    let ringStarts = [];
    for (const scale of scales) {
      ringStarts.push(positions.length / 3);
      let offset = tangent.clone().multiplyScalar(length * ringStarts.length * 0.6);
      for (let step = 0; step < radialSegments; step += 1) {
        let angle = (step / radialSegments) * Math.PI * 2;
        let shape = shaped(angle);
        let offsetX = shape.x * width * scale;
        let offsetZ = shape.z * depth * scale;
        positions.push(
          point.x + offset.x + normal.x * offsetX + binormal.x * offsetZ,
          point.y + offset.y + normal.y * offsetX + binormal.y * offsetZ,
          point.z + offset.z + normal.z * offsetX + binormal.z * offsetZ,
        );
        uvs.push(step / radialSegments, end === 0 ? 0 : 1);
      }
    }
    let centre = positions.length / 3;
    positions.push(point.x + tangent.x * length, point.y + tangent.y * length, point.z + tangent.z * length);
    uvs.push(0.5, end === 0 ? 0 : 1);
    let base = end === 0 ? 0 : spineSegments * radialSegments;
    for (let step = 0; step < radialSegments; step += 1) {
      let next = (step + 1) % radialSegments;
      if (end === 0) {
        indices.push(base + next, base + step, ringStarts[0] + step, base + next, ringStarts[0] + step, ringStarts[0] + next);
      } else {
        indices.push(base + step, base + next, ringStarts[0] + step, base + next, ringStarts[0] + next, ringStarts[0] + step);
      }
    }
    for (const [layer, lower] of ringStarts.entries()) {
      if (layer === ringStarts.length - 1) break;
      let upper = ringStarts[layer + 1];
      for (let step = 0; step < radialSegments; step += 1) {
        let next = (step + 1) % radialSegments;
        if (end === 0) indices.push(lower + next, lower + step, upper + step, lower + next, upper + step, upper + next);
        else indices.push(lower + step, lower + next, upper + step, lower + next, upper + next, upper + step);
      }
    }
    let outer = ringStarts.at(-1);
    for (let step = 0; step < radialSegments; step += 1) {
      let next = (step + 1) % radialSegments;
      if (end === 0) indices.push(outer + next, outer + step, centre);
      else indices.push(outer + step, outer + next, centre);
    }
  }

  cap(0, -1);
  cap(1, 1);

  var geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// Deterministic PRNG for the hair-card masks; the material pass reuses it for its
// seeded texture generators.
function seededRandom(seed) {
  var state = seed >>> 0;
  return function () {
    state = (state + 0x6d_2b_79_f5) >>> 0;
    var value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

// Joint centres for one finger wrapped around the staff, in the staff frame: every
// centre sits on the circle of radius staffRadius + fingerRadius + GRIP_CLEARANCE,
// so no finger surface can enter the shaft, and the joints advance around it in
// order. phase staggers neighbouring fingers.
function gripJointCentres(staffRadius, fingerRadius, phase) {
  var reach = staffRadius + fingerRadius + GRIP_CLEARANCE;
  var centres = [];
  for (var joint = 0; joint < 3; joint += 1) {
    var angle = 0.55 + (phase || 0) + joint * 0.62;
    centres.push({ x: Math.cos(angle) * reach, y: 0, z: Math.sin(angle) * reach });
  }
  return centres;
}

(function () {
  function showWebGLFailure(status) {
    var state = status.dataset.state;
    if (state !== 'loading' && state !== 'ready') return;
    status.dataset.state = 'webgl-failed';
    status.textContent = 'This demo requires WebGL, which is unavailable in this browser.';
    status.hidden = false;
  }

  function showLoadFailure(status) {
    if (status.dataset.state !== 'loading') return;
    status.dataset.state = 'load-failed';
    status.textContent = 'This demo could not load its 3D viewer.';
  }

  // Placeholder material zones; the material pass replaces their maps and response.
  function createMaterialSet(THREE) {
    var zones = {
      skin: { color: 0xb4_78_46, roughness: 0.62 },
      'skin-scar': { color: 0xa8_6a_4a, roughness: 0.72 },
      'skin-burn': { color: 0x8a_4a_36, roughness: 0.78 },
      hair: { color: 0x2b_24_1e, roughness: 0.85 },
      'eye-sclera': { color: 0xd8_d0_c2, roughness: 0.45 },
      'eye-iris': { color: 0x5a_3d_22, roughness: 0.4 },
      'eye-pupil': { color: 0x10_0c_0a, roughness: 0.35 },
      nail: { color: 0xc9_b2_98, roughness: 0.5 },
      'wool-green': { color: 0x1d_44_24, roughness: 0.92 },
      'wool-crimson': { color: 0x8a_12_19, roughness: 0.88 },
      'wool-brown': { color: 0x3f_2a_18, roughness: 0.94 },
      felt: { color: 0xe2_d8_bb, roughness: 0.96 },
      leather: { color: 0x66_40_1f, roughness: 0.7 },
      brass: { color: 0x9d_75_26, roughness: 0.38, metalness: 0.85 },
      wood: { color: 0x4a_2c_14, roughness: 0.66 },
      steel: { color: 0x8a_8f_96, roughness: 0.42, metalness: 0.9 },
      plume: { color: 0x8c_2a_26, roughness: 0.85 },
      lining: { color: 0x10_1f_12, roughness: 0.95 },
    };
    var materials = {};
    for (var zone of Object.keys(zones)) {
      var settings = zones[zone];
      materials[zone] = new THREE.MeshStandardMaterial({
        color: settings.color,
        roughness: settings.roughness,
        metalness: settings.metalness || 0,
      });
    }
    return materials;
  }

  function loftMesh(THREE, materials, zone, options) {
    var mesh = new THREE.Mesh(loftGeometry(options), materials[zone]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  function curveThrough(THREE, points) {
    var vectors = [];
    for (var point of points) vectors.push(new THREE.Vector3(point[0], point[1], point[2]));
    return new THREE.CatmullRomCurve3(vectors, false, 'catmullrom', 0.5);
  }

  // Two-bone solve in figure-root space: the elbow sits on the circle where the
  // upper arm and forearm lengths meet, in the plane of the shoulder-grip axis
  // and the elbow pole direction.
  function solveElbow(THREE, shoulder, grip, pole, upperArm, forearm) {
    var reach = grip.clone().sub(shoulder);
    var distance = Math.min(reach.length(), upperArm + forearm - 0.001);
    var axis = reach.normalize();
    var along = (upperArm * upperArm - forearm * forearm + distance * distance) / (2 * distance);
    var height = Math.sqrt(Math.max(0, upperArm * upperArm - along * along));
    var perpendicular = pole.clone().sub(axis.clone().multiplyScalar(pole.dot(axis)));
    perpendicular.normalize();
    return shoulder.clone().add(axis.multiplyScalar(along)).add(perpendicular.multiplyScalar(height));
  }

  function aimPivot(THREE, pivot, direction) {
    pivot.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), direction.clone().normalize());
  }

  // A closed spherical patch of angular radius asin(capRadius / radius) on the +z
  // side of a sphere, with polar UVs: u runs around, v outward from the centre.
  function capGeometry(THREE, radius, capRadius, rings, segments) {
    var positions = [0, 0, radius];
    var uvs = [0, 0];
    var indices = [];
    var capAngle = Math.asin(capRadius / radius);
    for (var ring = 1; ring <= rings; ring += 1) {
      var polar = capAngle * (ring / rings);
      for (var step = 0; step < segments; step += 1) {
        var angle = (step / segments) * Math.PI * 2;
        positions.push(
          Math.sin(polar) * Math.cos(angle) * radius,
          Math.sin(polar) * Math.sin(angle) * radius,
          Math.cos(polar) * radius,
        );
        uvs.push(step / segments, ring / rings);
      }
    }
    for (var fanStep = 0; fanStep < segments; fanStep += 1) {
      indices.push(0, 1 + fanStep, 1 + ((fanStep + 1) % segments));
    }
    for (var band = 1; band < rings; band += 1) {
      var lower = 1 + (band - 1) * segments;
      var upper = 1 + band * segments;
      for (var quad = 0; quad < segments; quad += 1) {
        var next = (quad + 1) % segments;
        indices.push(lower + quad, upper + quad, lower + next, lower + next, upper + quad, upper + next);
      }
    }
    var geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }

  // One tapered, closed hair lock swept along a curved spine, with clumped ridges.
  function hairLock(THREE, materials, points, width, depth, zone, name) {
    var lock = loftMesh(THREE, materials, zone, {
      spine: curveThrough(THREE, points),
      radialSegments: 10,
      spineSegments: 18,
      exponent: 2,
      halfWidth: function (t) {
        return width * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.9)));
      },
      halfDepth: function (t) {
        return depth * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.9)));
      },
      fold: foldRidges({ ridges: 6, amplitude: 0.1, envelope: function (t) {
        return t;
      } }),
    });
    lock.name = name;
    lock.castShadow = true;
    lock.receiveShadow = true;
    return lock;
  }

  // Thin double-sided hair cards carrying a seeded alpha mask. The coverage
  // settings are functional, not placeholders: the plume and banner fringe reuse them.
  function fringeCardFactory(THREE, materials, maxAnisotropy) {
    var maskSize = 256;

    function hairMask(seed) {
      var canvas = document.createElement('canvas');
      canvas.width = maskSize;
      canvas.height = maskSize;
      var context = canvas.getContext('2d');
      var random = seededRandom(seed);
      for (var hair = 0; hair < 110; hair += 1) {
        var root = random() * maskSize;
        var drift = (random() - 0.5) * 14;
        var length = maskSize * (0.3 + 0.65 * random());
        var shade = 0.3 + 0.7 * random();
        for (var row = 0; row < length; row += 1) {
          var taper = 1 - row / length;
          var alpha = shade * taper * taper;
          if (alpha <= 0.02) break;
          var value = Math.round((0.5 + 0.5 * alpha) * 255);
          context.fillStyle = 'rgb(' + value + ',' + value + ',' + value + ')';
          context.fillRect(Math.round(root + drift * (row / length)), maskSize - 1 - row, taper > 0.55 ? 2 : 1, 1);
        }
      }
      var texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.NoColorSpace;
      texture.wrapS = THREE.ClampToEdgeWrapping;
      texture.wrapT = THREE.ClampToEdgeWrapping;
      texture.anisotropy = maxAnisotropy;
      return texture;
    }

    return function createFringedCard(seed, width, height, zone) {
      var source = materials[zone];
      var material = new THREE.MeshStandardMaterial({
        color: source.color,
        roughness: source.roughness,
        alphaMap: hairMask(seed),
        alphaTest: 0.5,
        alphaToCoverage: true,
        transparent: false,
        side: THREE.DoubleSide,
        depthWrite: true,
      });
      var card = new THREE.Mesh(new THREE.PlaneGeometry(width, height, 3, 4), material);
      card.castShadow = true;
      card.receiveShadow = true;
      return card;
    };
  }

  // Aim a card so its +y edge follows the lock and its +z face looks outward.
  function orientCard(THREE, card, up, normal, tilt) {
    var yAxis = up.clone().normalize();
    var zAxis = normal.clone().normalize();
    var xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();
    zAxis.crossVectors(xAxis, yAxis).normalize();
    card.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis));
    card.rotateY(tilt);
  }

  // Crossed card pairs: each root edge starts 2 mm inside the solid lock and the
  // card face stands 1.5 mm off the lock surface, tilted apart so no view sees
  // them all edge-on.
  function addCardPair(THREE, createFringedCard, parent, options) {
    var tilts = [-0.55, 0.55];
    for (var tilt of tilts) {
      var card = createFringedCard(options.seed + Math.round((tilt + 0.55) * 7), options.width, options.height, 'hair');
      card.position.copy(options.position).addScaledVector(options.normal, 0.0015);
      card.position.addScaledVector(options.up, options.height / 2 - 0.002);
      orientCard(THREE, card, options.up, options.normal, tilt);
      parent.add(card);
    }
  }

  // Yusuf's finished head inside the foundation's envelope: a lathed skull base
  // under one sculpted loft whose blended cross-sections carry the brow, nose,
  // cheek, jaw, and occipital planes, plus the layered eyes, ears, lids, lips, and
  // the grooming. Every curved part is closed and smooth-shaded.
  function buildHead(THREE, materials, headPivot, createFringedCard) {
    var rows = REFERENCE_PROFILES.parts.head;
    var bottom = rows[0].h;
    var span = rows.at(-1).h - bottom;
    function heightAt(t) {
      return bottom + span * t;
    }
    function yAt(t) {
      return heightAt(t) - FIGURE_LANDMARKS.chin;
    }
    function profile(t) {
      return profileAt('head', heightAt(t));
    }

    // Lathed skull base: an egg of revolution under the sculpted shell gives the
    // head an inner volume from every angle, so no side of it is unsupported.
    var skullProfile = [new THREE.Vector2(0, yAt(0.02))];
    for (var ring = 0; ring <= 12; ring += 1) {
      var ringT = 0.02 + 0.96 * (ring / 12);
      var extent = profile(ringT);
      skullProfile.push(new THREE.Vector2(Math.min(extent.halfWidth, extent.halfDepth) * 0.78, yAt(ringT)));
    }
    skullProfile.push(new THREE.Vector2(0, yAt(0.98)));
    var skull = new THREE.Mesh(new THREE.LatheGeometry(skullProfile, 32), materials.skin);
    skull.name = 'skull';
    skull.castShadow = true;
    skull.receiveShadow = true;
    headPivot.add(skull);

    function ridge(t, centre, spread) {
      var delta = (t - centre) / spread;
      return Math.exp(-delta * delta);
    }
    function lobe(angle, centre, spread) {
      var delta = Math.atan2(Math.sin(angle - centre), Math.cos(angle - centre));
      return Math.exp(-(delta * delta) / (spread * spread));
    }
    // Blended facial planes in figure-space angles: pi/2 is the face, -pi/2 the nape.
    function facePlanes(t, angle, worldAngle) {
      var face = worldAngle === undefined ? angle : worldAngle;
      var front = Math.PI / 2;
      var shape = 0;
      shape += 0.18 * ridge(t, 0.63, 0.08) * lobe(face, front, 0.6);
      shape += 0.1 * ridge(t, 0.52, 0.12) * lobe(face, front, 0.2);
      shape += 0.09 * ridge(t, 0.42, 0.05) * lobe(face, front, 0.28);
      shape += 0.05 * ridge(t, 0.42, 0.06) * lobe(face, front - 0.42, 0.18);
      shape += 0.05 * ridge(t, 0.42, 0.06) * lobe(face, front + 0.42, 0.18);
      shape += 0.06 * ridge(t, 0.46, 0.1) * lobe(face, front - 0.95, 0.3);
      shape += 0.06 * ridge(t, 0.46, 0.1) * lobe(face, front + 0.95, 0.3);
      shape += 0.05 * ridge(t, 0.16, 0.1) * lobe(face, front - 1.25, 0.4);
      shape += 0.05 * ridge(t, 0.16, 0.1) * lobe(face, front + 1.25, 0.4);
      shape += 0.06 * ridge(t, 0.06, 0.05) * lobe(face, front, 0.5);
      shape += 0.05 * ridge(t, 0.68, 0.18) * lobe(face, -front, 0.7);
      shape -= 0.04 * ridge(t, 0.68, 0.1) * lobe(face, 0, 0.3);
      shape -= 0.04 * ridge(t, 0.68, 0.1) * lobe(face, Math.PI, 0.3);
      shape -= 0.16 * ridge(t, 0.585, 0.08) * lobe(face, front - 0.5, 0.24);
      shape -= 0.16 * ridge(t, 0.585, 0.08) * lobe(face, front + 0.5, 0.24);
      return 1 + shape;
    }

    var head = loftMesh(THREE, materials, 'skin', {
      spine: curveThrough(THREE, [
        [0, yAt(0), 0.004],
        [0, yAt(0.3), 0.006],
        [0, yAt(0.55), 0.005],
        [0, yAt(0.8), -0.002],
        [0, yAt(1), -0.006],
      ]),
      radialSegments: 48,
      spineSegments: 48,
      exponent: 2.15,
      bevel: 0.25,
      halfWidth: function (t) {
        return profile(t).halfWidth * 0.88;
      },
      halfDepth: function (t) {
        return profile(t).halfDepth * 0.88;
      },
      fold: facePlanes,
    });
    head.name = 'head';
    headPivot.add(head);

    // Deep-set layered eyes: each full sclera sphere hangs from its own named eye
    // pivot at its centre under the head pivot, so the idle can yaw the eyes while
    // the eyelids, which belong to the head, stay put.
    var eyeLevel = 0.148;
    var eyeSpread = 0.033;
    var eyeDepth = 0.054;
    var eyeSides = [
      { label: 'left', name: 'eye-left', x: eyeSpread },
      { label: 'right', name: 'eye-right', x: -eyeSpread },
    ];
    for (var eyeSpec of eyeSides) {
      var eyePivot = new THREE.Group();
      eyePivot.name = eyeSpec.name;
      eyePivot.position.set(eyeSpec.x, eyeLevel, eyeDepth);
      headPivot.add(eyePivot);
      var eyeball = new THREE.Mesh(new THREE.SphereGeometry(EYE_RADIUS, 24, 18), materials['eye-sclera']);
      eyeball.name = 'eyeball-' + eyeSpec.label;
      eyeball.castShadow = true;
      eyePivot.add(eyeball);
      var iris = new THREE.Mesh(capGeometry(THREE, EYE_RADIUS + IRIS_OFFSET, IRIS_RADIUS, 5, 24), materials['eye-iris']);
      iris.name = 'iris-' + eyeSpec.label;
      eyePivot.add(iris);
      var pupil = new THREE.Mesh(capGeometry(THREE, EYE_RADIUS + PUPIL_OFFSET, PUPIL_RADIUS, 4, 20), materials['eye-pupil']);
      pupil.name = 'pupil-' + eyeSpec.label;
      eyePivot.add(pupil);
    }

    for (var lidSide of eyeSides) {
      for (var lidUpper of [1, 0]) {
        var tilt = lidUpper ? 1 : -1;
        var lid = loftMesh(THREE, materials, 'skin', {
          spine: curveThrough(THREE, [
            [lidSide.x - 0.017, eyeLevel + tilt * 0.002, eyeDepth + 0.002],
            [lidSide.x - 0.008, eyeLevel + tilt * 0.008, eyeDepth + 0.008],
            [lidSide.x + 0.006, eyeLevel + tilt * 0.009, eyeDepth + 0.009],
            [lidSide.x + 0.017, eyeLevel + tilt * 0.001, eyeDepth + 0.001],
          ]),
          radialSegments: 12,
          spineSegments: 12,
          exponent: 2,
          halfWidth: function (t) {
            return (lidUpper ? 0.0042 : 0.003) * Math.sin(Math.PI * Math.min(1, t * 1.1));
          },
          halfDepth: function (t) {
            return (lidUpper ? 0.0032 : 0.0024) * Math.sin(Math.PI * Math.min(1, t * 1.1));
          },
        });
        lid.name = 'eyelid-' + lidSide.label + (lidUpper ? '-upper' : '-lower');
        headPivot.add(lid);
      }
    }

    // Nose bridge, tip, wings, and two nostril openings.
    var nose = loftMesh(THREE, materials, 'skin', {
      spine: curveThrough(THREE, [
        [0, 0.175, 0.062],
        [0, 0.152, 0.073],
        [0, 0.132, 0.08],
        [0, 0.118, 0.078],
      ]),
      radialSegments: 16,
      spineSegments: 12,
      exponent: 2,
      halfWidth: function (t) {
        return 0.007 + 0.011 * t * t;
      },
      halfDepth: function (t) {
        return 0.005 + 0.008 * Math.sin(Math.PI * t * 0.7);
      },
    });
    nose.name = 'nose';
    headPivot.add(nose);
    for (var nostrilSide of [-1, 1]) {
      var nostril = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 10, 8), materials.lining);
      nostril.scale.set(1.4, 0.6, 0.8);
      nostril.position.set(nostrilSide * 0.011, 0.1175, 0.08);
      nostril.name = 'nostril-' + (nostrilSide > 0 ? 'left' : 'right');
      headPivot.add(nostril);
    }

    // Closed mouth: upper and lower lips meeting on a dark seam.
    var lips = [
      { name: 'upper-lip', y: 0.096, size: 0.0055, z: 0.073 },
      { name: 'lower-lip', y: 0.081, size: 0.0065, z: 0.072 },
    ];
    for (var lip of lips) {
      var lipMesh = loftMesh(THREE, materials, 'skin', {
        spine: curveThrough(THREE, [
          [-0.023, lip.y - 0.002, lip.z - 0.006],
          [0, lip.y, lip.z],
          [0.023, lip.y - 0.002, lip.z - 0.006],
        ]),
        radialSegments: 12,
        spineSegments: 10,
        exponent: 2.2,
        halfWidth: function (t) {
          return lip.size * Math.sin(Math.PI * Math.min(1, t * 1.05));
        },
        halfDepth: function (t) {
          return lip.size * 0.8 * Math.sin(Math.PI * Math.min(1, t * 1.05));
        },
      });
      lipMesh.name = lip.name;
      headPivot.add(lipMesh);
    }
    var mouthLine = loftMesh(THREE, materials, 'lining', {
      spine: curveThrough(THREE, [
        [-0.02, 0.0885, 0.07],
        [0, 0.088, 0.0735],
        [0.02, 0.0885, 0.07],
      ]),
      radialSegments: 8,
      spineSegments: 8,
      exponent: 2,
      halfWidth: function (t) {
        return 0.0012 * Math.sin(Math.PI * Math.min(1, t * 1.05));
      },
      halfDepth: function () {
        return 0.001;
      },
    });
    mouthLine.name = 'mouth-line';
    headPivot.add(mouthLine);

    // Ears in the round: an outer shell, a helix rim, and a concha on the inner face.
    for (var earSide of [-1, 1]) {
      var earLabel = earSide > 0 ? 'left' : 'right';
      var earX = earSide * 0.093;
      var ear = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), materials.skin);
      ear.scale.set(0.0045, 0.03, 0.016);
      ear.position.set(earX, 0.128, -0.004);
      ear.name = earSide > 0 ? 'ear-left' : 'ear-right';
      ear.castShadow = true;
      headPivot.add(ear);
      var helix = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.0022, 8, 20), materials.skin);
      helix.scale.set(0.55, 1.15, 1);
      helix.rotation.y = Math.PI / 2;
      helix.position.set(earX + earSide * 0.002, 0.13, -0.004);
      helix.name = 'ear-helix-' + earLabel;
      headPivot.add(helix);
      var concha = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), materials.skin);
      concha.scale.set(0.003, 0.016, 0.009);
      concha.position.set(earX + earSide * 0.003, 0.125, 0.003);
      concha.name = 'ear-inner-' + earLabel;
      headPivot.add(concha);
    }

    // Short squared beard: a lofted shell wrapping the jaw and cheeks under the
    // chin, edge locks that square its bottom, and sideburns running up the cheeks.
    var beard = loftMesh(THREE, materials, 'hair', {
      spine: curveThrough(THREE, [
        [0.095, 0.128, -0.012],
        [0.1, 0.09, 0.02],
        [0.085, 0.05, 0.055],
        [0.05, 0.018, 0.078],
        [0, 0.008, 0.085],
        [-0.05, 0.018, 0.078],
        [-0.085, 0.05, 0.055],
        [-0.1, 0.09, 0.02],
        [-0.095, 0.128, -0.012],
      ]),
      radialSegments: 16,
      spineSegments: 40,
      exponent: 2,
      halfWidth: function (t) {
        return 0.016 + 0.008 * Math.sin(Math.PI * t);
      },
      halfDepth: function (t) {
        return 0.012 + 0.006 * Math.sin(Math.PI * t);
      },
      fold: foldRidges({ ridges: 9, amplitude: 0.1, envelope: function (t) {
        return 0.4 + 0.6 * Math.sin(Math.PI * t);
      } }),
    });
    beard.name = 'beard';
    beard.castShadow = true;
    headPivot.add(beard);

    for (var edgeIndex = 0; edgeIndex < 5; edgeIndex += 1) {
      var edgeX = (edgeIndex - 2) * 0.028;
      var edgeDrop = 0.02 + 0.008 * (1 - Math.abs(edgeIndex - 2) / 2);
      var edgeLock = hairLock(THREE, materials, [
        [edgeX, 0.03, 0.078 - Math.abs(edgeX) * 0.5],
        [edgeX * 1.1, 0.03 - edgeDrop * 0.5, 0.075 - Math.abs(edgeX) * 0.5],
        [edgeX * 1.15, 0.03 - edgeDrop, 0.068 - Math.abs(edgeX) * 0.45],
      ], 0.006, 0.0045, 'hair', 'beard-lock-' + edgeIndex);
      headPivot.add(edgeLock);
      addCardPair(THREE, createFringedCard, headPivot, {
        seed: 300 + edgeIndex,
        width: 0.018,
        height: 0.03,
        position: new THREE.Vector3(edgeX, 0.03 - edgeDrop * 0.4, 0.076 - Math.abs(edgeX) * 0.5),
        up: new THREE.Vector3(0, -1, 0.15),
        normal: new THREE.Vector3(edgeX * 2, 0.2, 1),
      });
    }

    for (var sideburnSide of [-1, 1]) {
      for (var sideburnLock = 0; sideburnLock < 2; sideburnLock += 1) {
        var sideburn = hairLock(THREE, materials, [
          [sideburnSide * (0.09 - sideburnLock * 0.008), 0.128, -0.012 + sideburnLock * 0.01],
          [sideburnSide * (0.096 - sideburnLock * 0.006), 0.152, -0.004 + sideburnLock * 0.008],
          [sideburnSide * (0.092 - sideburnLock * 0.004), 0.172, 0.002 + sideburnLock * 0.006],
        ], 0.0055, 0.0038, 'hair', 'sideburn-' + (sideburnSide > 0 ? 'left' : 'right') + '-' + sideburnLock);
        headPivot.add(sideburn);
      }
    }

    // Heavy dark eyebrows with crossed cards at their outer ends.
    for (var browSide of [-1, 1]) {
      var browLabel = browSide > 0 ? 'left' : 'right';
      var brow = loftMesh(THREE, materials, 'hair', {
        spine: curveThrough(THREE, [
          [browSide * 0.012, 0.163, 0.072],
          [browSide * 0.035, 0.168, 0.075],
          [browSide * 0.058, 0.162, 0.064],
        ]),
        radialSegments: 12,
        spineSegments: 10,
        exponent: 2,
        halfWidth: function (t) {
          return 0.006 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.75));
        },
        halfDepth: function (t) {
          return 0.004 * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.7));
        },
        fold: foldRidges({ ridges: 7, amplitude: 0.12, envelope: function (t) {
          return 0.5 + 0.5 * t;
        } }),
      });
      brow.name = 'eyebrow-' + browLabel;
      headPivot.add(brow);
      addCardPair(THREE, createFringedCard, headPivot, {
        seed: 100 + (browSide > 0 ? 0 : 1),
        width: 0.02,
        height: 0.016,
        position: new THREE.Vector3(browSide * 0.042, 0.168, 0.072),
        up: new THREE.Vector3(browSide, 0.35, 0),
        normal: new THREE.Vector3(0, 0.2, 1),
      });
    }

    // Long drooping mustache: tapered locks past the jaw with crossed cards at
    // the tips, all under one named group.
    var mustache = new THREE.Group();
    mustache.name = 'mustache';
    headPivot.add(mustache);
    var mustacheLocks = [
      { width: 0.0075, drop: 0.04, out: 0.052, depth: 0.006 },
      { width: 0.0068, drop: 0.055, out: 0.045, depth: 0.0055 },
      { width: 0.006, drop: 0.07, out: 0.038, depth: 0.005 },
      { width: 0.005, drop: 0.085, out: 0.03, depth: 0.0045 },
    ];
    for (var mustacheSide of [-1, 1]) {
      for (var [lockIndex, lockSpec] of mustacheLocks.entries()) {
        var lock = hairLock(THREE, materials, [
          [mustacheSide * 0.004, 0.116 - lockIndex * 0.002, 0.077],
          [mustacheSide * (0.018 + lockIndex * 0.002), 0.112 - lockIndex * 0.003, 0.082 - lockIndex * 0.002],
          [mustacheSide * (lockSpec.out - 0.008), 0.1 - lockIndex * 0.004, 0.078 - lockIndex * 0.003],
          [mustacheSide * lockSpec.out, 0.116 - lockIndex * 0.004 - lockSpec.drop, 0.07 - lockIndex * 0.002],
        ], lockSpec.width, lockSpec.depth, 'hair', 'mustache-lock-' + (mustacheSide > 0 ? 'left' : 'right') + '-' + lockIndex);
        mustache.add(lock);
      }
      addCardPair(THREE, createFringedCard, mustache, {
        seed: 200 + (mustacheSide > 0 ? 0 : 1),
        width: 0.018,
        height: 0.036,
        position: new THREE.Vector3(mustacheSide * 0.046, 0.038, 0.072),
        up: new THREE.Vector3(mustacheSide * 0.15, -1, 0),
        normal: new THREE.Vector3(0, 0.1, 1),
      });
    }
  }

  // One closed tube segment between two joint centres.
  function fingerSegment(THREE, materials, from, to, radius, name) {
    var segment = new THREE.Mesh(
      new THREE.TubeGeometry(curveThrough(THREE, [from.toArray(), to.toArray()]), 6, radius, 10, false),
      materials.skin,
    );
    segment.name = name;
    segment.castShadow = true;
    segment.receiveShadow = true;
    return segment;
  }

  // One articulated hand around the staff: a lofted palm with thenar and heel
  // bulges, an opposed thumb, four three-phalanx fingers from gripJointCentres,
  // a knuckle sphere at every joint, nails, scarred knuckles, a brass wrist band,
  // and the powder-flash burn on the left forearm. It is authored in the staff
  // frame, so the same wrap math serves both hands and only the palm's placement
  // differs for the left hand's crossing forearm.
  function buildHand(THREE, materials, handPivot, side, grip, elbow, shoulderPivot, elbowPivot) {
    var label = side.toLowerCase();
    var partNames = side === 'Left'
      ? { hand: 'hand-left', band: 'wrist-band-left' }
      : { hand: 'hand-right', band: 'wrist-band-right' };
    var hand = new THREE.Group();
    hand.name = partNames.hand;
    hand.quaternion.copy(shoulderPivot.quaternion.clone().multiply(elbowPivot.quaternion)).invert();
    handPivot.add(hand);

    var palm = loftMesh(THREE, materials, 'skin', {
      spine: curveThrough(THREE, [
        [0.032, -0.042, 0],
        [0.036, 0, 0.004],
        [0.032, 0.042, 0],
      ]),
      radialSegments: 20,
      spineSegments: 16,
      exponent: 2.4,
      halfWidth: function (t) {
        return 0.013 + 0.005 * Math.sin(Math.PI * t);
      },
      halfDepth: function (t) {
        return 0.024 + 0.008 * Math.sin(Math.PI * t);
      },
      fold: function (t, angle, worldAngle) {
        var facing = worldAngle === undefined ? angle : worldAngle;
        return 1 + 0.12 * Math.sin(Math.PI * t) * Math.max(0, Math.cos(facing - 0.6)) * (1 - t);
      },
    });
    palm.name = 'palm-' + label;
    hand.add(palm);

    for (var finger = 0; finger < 4; finger += 1) {
      var baseY = 0.026 - finger * 0.016;
      var joints = gripJointCentres(ARM_RIG.staffRadius, FINGER_RADIUS, finger * 0.14);
      var previous = new THREE.Vector3(0.026, baseY, 0.008);
      var firstCentre = null;
      var lastCentre = null;
      for (var [joint, jointCentre] of joints.entries()) {
        var radius = FINGER_RADIUS * (1 - joint * 0.14);
        var centre = new THREE.Vector3(jointCentre.x, baseY - joint * 0.005, jointCentre.z);
        hand.add(fingerSegment(THREE, materials, previous, centre, radius, 'finger-' + label + '-' + finger + '-' + joint));
        var knuckle = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 10), materials.skin);
        knuckle.position.copy(centre);
        knuckle.name = 'knuckle-' + label + '-' + finger + '-' + joint;
        knuckle.castShadow = true;
        hand.add(knuckle);
        if (joint === 0) firstCentre = centre;
        previous = centre;
        lastCentre = centre;
      }
      var nail = new THREE.Mesh(new THREE.SphereGeometry(FINGER_RADIUS * 0.75, 10, 8), materials.nail);
      nail.scale.set(0.5, 1.3, 0.4);
      nail.position.copy(lastCentre).multiplyScalar(1.12);
      nail.name = 'nail-' + label + '-' + finger;
      hand.add(nail);
      if (finger < 2) {
        var scar = new THREE.Mesh(new THREE.SphereGeometry(0.005, 10, 8), materials['skin-scar']);
        scar.scale.set(1.3, 0.5, 0.7);
        scar.position.copy(firstCentre).multiplyScalar(1.04);
        scar.name = 'knuckle-scar-' + label + '-' + finger;
        hand.add(scar);
      }
    }

    // The thumb crosses the near face of the shaft and rests on the index finger.
    var thumbJoints = [
      new THREE.Vector3(0.03, -0.028, 0.018),
      new THREE.Vector3(0.028, -0.008, 0.026),
      new THREE.Vector3(0.0196, 0.026, 0.021),
    ];
    for (var thumbJoint = 0; thumbJoint < thumbJoints.length - 1; thumbJoint += 1) {
      hand.add(fingerSegment(THREE, materials, thumbJoints[thumbJoint], thumbJoints[thumbJoint + 1], FINGER_RADIUS * 1.05, 'thumb-' + label + '-' + thumbJoint));
      var thumbKnuckle = new THREE.Mesh(new THREE.SphereGeometry(FINGER_RADIUS * 1.05, 12, 10), materials.skin);
      thumbKnuckle.position.copy(thumbJoints[thumbJoint + 1]);
      thumbKnuckle.name = 'thumb-knuckle-' + label + '-' + thumbJoint;
      hand.add(thumbKnuckle);
    }

    var forearmDirection = grip.clone().sub(elbow).normalize();
    var bandProfile = [
      new THREE.Vector2(0.053, -0.009),
      new THREE.Vector2(0.059, -0.007),
      new THREE.Vector2(0.06, 0),
      new THREE.Vector2(0.059, 0.007),
      new THREE.Vector2(0.053, 0.009),
      new THREE.Vector2(0.053, -0.009),
    ];
    var band = new THREE.Mesh(new THREE.LatheGeometry(bandProfile, 28), materials.brass);
    band.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), forearmDirection);
    band.position.copy(forearmDirection).multiplyScalar(-0.035);
    band.name = partNames.band;
    band.castShadow = true;
    hand.add(band);

    if (side === 'Left') {
      var outward = new THREE.Vector3(0, 0, 1);
      outward.addScaledVector(forearmDirection, -outward.dot(forearmDirection)).normalize();
      var burnStart = forearmDirection.clone().multiplyScalar(-0.008).addScaledVector(outward, 0.05);
      var burnEnd = forearmDirection.clone().multiplyScalar(-0.048).addScaledVector(outward, 0.047);
      var burn = loftMesh(THREE, materials, 'skin-burn', {
        spine: curveThrough(THREE, [
          burnStart.toArray(),
          burnStart.clone().lerp(burnEnd, 0.5).addScaledVector(outward, 0.004).toArray(),
          burnEnd.toArray(),
        ]),
        radialSegments: 12,
        spineSegments: 12,
        exponent: 2,
        halfWidth: function (t) {
          return 0.008 + 0.007 * Math.sin(Math.PI * t);
        },
        halfDepth: function () {
          return 0.0022;
        },
        fold: foldRidges({ ridges: 7, amplitude: 0.25, envelope: function (t) {
          return Math.sin(Math.PI * t);
        } }),
      });
      burn.name = 'burn';
      hand.add(burn);
    }

    return hand;
  }

  function buildArm(THREE, materials, root, side, shoulder, grip, pole) {
    var upperArm = ARM_RIG.upperArm;
    var forearm = ARM_RIG.forearm;
    var elbow = solveElbow(THREE, shoulder, grip, pole, upperArm, forearm);

    var shoulderPivot = new THREE.Group();
    shoulderPivot.name = 'shoulderPivot' + side;
    shoulderPivot.position.copy(shoulder);
    root.add(shoulderPivot);
    aimPivot(THREE, shoulderPivot, elbow.clone().sub(shoulder));

    var elbowPivot = new THREE.Group();
    elbowPivot.name = 'elbowPivot' + side;
    elbowPivot.position.set(0, -upperArm, 0);
    shoulderPivot.add(elbowPivot);
    var forearmDirection = grip.clone().sub(elbow).applyQuaternion(shoulderPivot.quaternion.clone().invert());
    aimPivot(THREE, elbowPivot, forearmDirection);

    var handPivot = new THREE.Group();
    handPivot.name = 'handPivot' + side;
    handPivot.position.set(0, -forearm, 0);
    elbowPivot.add(handPivot);

    var upperSleeve = loftMesh(THREE, materials, 'wool-green', {
      spine: curveThrough(THREE, [
        [0, 0.03, 0],
        [0, -upperArm * 0.5, 0.012],
        [0, -upperArm, 0],
      ]),
      radialSegments: 24,
      exponent: 2,
      halfWidth: function (t) {
        return 0.075 - 0.012 * t;
      },
      halfDepth: function (t) {
        return 0.07 - 0.012 * t;
      },
      fold: foldRidges({ ridges: 6, amplitude: 0.03, envelope: function (t) {
        return t;
      } }),
    });
    shoulderPivot.add(upperSleeve);

    var cuff = loftMesh(THREE, materials, 'wool-green', {
      spine: curveThrough(THREE, [
        [0, 0, 0],
        [0, -forearm * 0.6, 0.008],
        [0, -forearm, 0],
      ]),
      radialSegments: 24,
      exponent: 2,
      halfWidth: function (t) {
        return 0.064 - 0.016 * t;
      },
      halfDepth: function (t) {
        return 0.06 - 0.016 * t;
      },
      fold: foldRidges({ ridges: 8, amplitude: 0.035, envelope: function (t) {
        return 1 - t;
      } }),
    });
    elbowPivot.add(cuff);

    buildHand(THREE, materials, handPivot, side, grip, elbow, shoulderPivot, elbowPivot);

    return { shoulderPivot: shoulderPivot, elbowPivot: elbowPivot, handPivot: handPivot, elbow: elbow };
  }

  function buildFigure(THREE, materials, maxAnisotropy) {
    var chestY = (FIGURE_LANDMARKS.sashTop + FIGURE_LANDMARKS.sashBottom) / 2;
    var root = new THREE.Group();
    root.name = 'figureRoot';

    var pelvisGroup = new THREE.Group();
    pelvisGroup.name = 'pelvisGroup';
    root.add(pelvisGroup);

    var chestGroup = new THREE.Group();
    chestGroup.name = 'chestGroup';
    chestGroup.position.y = chestY;
    root.add(chestGroup);

    var neckPivot = new THREE.Group();
    neckPivot.name = 'neckPivot';
    neckPivot.position.y = FIGURE_LANDMARKS.shoulder;
    root.add(neckPivot);

    var headPivot = new THREE.Group();
    headPivot.name = 'headPivot';
    headPivot.position.y = FIGURE_LANDMARKS.chin - FIGURE_LANDMARKS.shoulder;
    neckPivot.add(headPivot);

    var staffPivot = new THREE.Group();
    staffPivot.name = 'staffPivot';
    staffPivot.position.set(STAFF_X, 0, STAFF_Z);
    root.add(staffPivot);

    // Torso under the kaftan. Its width is always hand-tuned: the sleeves cover
    // both sides of the front view at almost every row.
    var torso = loftMesh(THREE, materials, 'wool-brown', {
      spine: curveThrough(THREE, [
        [0, FIGURE_LANDMARKS.sashBottom - chestY, 0],
        [0, FIGURE_LANDMARKS.sashTop - chestY, 0.012],
        [0, 1.02 - chestY, 0.02],
        [0, FIGURE_LANDMARKS.shoulder - chestY, 0.004],
      ]),
      radialSegments: 32,
      exponent: 2.4,
      halfWidth: function (t) {
        return 0.145 + 0.055 * t;
      },
      halfDepth: function (t) {
        return 0.1 + 0.035 * t;
      },
    });
    chestGroup.add(torso);

    // Kaftan bodice, closed over the chest, draping where the sash gathers it.
    var bodice = loftMesh(THREE, materials, 'wool-green', {
      spine: curveThrough(THREE, [
        [0, FIGURE_LANDMARKS.sashTop - 0.02 - chestY, 0],
        [0, FIGURE_LANDMARKS.sashTop + 0.1 - chestY, 0.014],
        [0, 1.06 - chestY, 0.022],
        [0, FIGURE_LANDMARKS.shoulder + 0.01 - chestY, 0.006],
      ]),
      radialSegments: 32,
      exponent: 2.2,
      halfWidth: function (t) {
        return 0.165 + 0.05 * t;
      },
      halfDepth: function (t) {
        return 0.115 + 0.03 * t;
      },
      fold: foldRidges({ ridges: 7, amplitude: 0.025, phase: 2, envelope: function (t) {
        return 1 - t;
      } }),
    });
    chestGroup.add(bodice);

    // Thick neck from the shoulders into the collar opening, with the
    // sternocleidomastoid ridges rising under the jaw.
    var neck = loftMesh(THREE, materials, 'skin', {
      spine: curveThrough(THREE, [
        [0, 0, 0],
        [0, 0.015, 0.004],
        [0, FIGURE_LANDMARKS.chin - FIGURE_LANDMARKS.shoulder + 0.03, 0.008],
      ]),
      radialSegments: 24,
      exponent: 2,
      halfWidth: function (t) {
        return 0.085 - 0.02 * t;
      },
      halfDepth: function (t) {
        return 0.08 - 0.02 * t;
      },
      fold: foldRidges({ ridges: 2, amplitude: 0.04, phase: 1.2, envelope: function (t) {
        return 0.3 + 0.7 * t;
      } }),
    });
    neckPivot.add(neck);

    // Head base between the chin and the adult head top, from the baked head rows.
    var createFringedCard = fringeCardFactory(THREE, materials, maxAnisotropy);
    buildHead(THREE, materials, headPivot, createFringedCard);

    // Kaftan skirt, flared and pleated, closed at both ends.
    var skirtTop = FIGURE_LANDMARKS.sashBottom;
    var skirtBottom = FIGURE_LANDMARKS.skirtHem;
    var skirtSpine = curveThrough(THREE, [
      [0, skirtTop, 0],
      [0, (skirtTop + skirtBottom) / 2, 0.012],
      [0, skirtBottom + 0.01, 0.006],
    ]);
    var skirtSegments = Math.max(2, Math.ceil(skirtSpine.getLength() / 0.02));
    var skirtExponent = 2.1;
    function skirtHeight(t) {
      return skirtTop + (skirtBottom - skirtTop) * t;
    }
    function skirtFold(t, angle) {
      return 1 + 0.035 * (0.4 + 0.6 * t) * Math.sin(12 * angle + 6 * t);
    }
    var skirt = loftMesh(THREE, materials, 'wool-green', {
      spine: skirtSpine,
      spineSegments: skirtSegments,
      radialSegments: 48,
      exponent: skirtExponent,
      halfWidth: function (t) {
        return profileAt('kaftanSkirt', skirtHeight(t)).halfWidth;
      },
      halfDepth: function (t) {
        return profileAt('kaftanSkirt', skirtHeight(t)).halfDepth;
      },
      fold: skirtFold,
    });
    skirt.name = 'kaftanSkirt';
    pelvisGroup.add(skirt);

    // One point of the skirt's surface at parametric height t and sideways
    // offset x, from the same spine, profile, fold, and frames as the loft.
    var skirtFrames = skirtSpine.computeFrenetFrames(skirtSegments, false);
    function ringSurface(index, x) {
      var t = index / skirtSegments;
      var point = skirtSpine.getPointAt(t);
      var halfWidth = profileAt('kaftanSkirt', skirtHeight(t)).halfWidth;
      var halfDepth = profileAt('kaftanSkirt', skirtHeight(t)).halfDepth;
      var normal = skirtFrames.normals[index];
      var binormal = skirtFrames.binormals[index];
      var shapeX = x / (normal.x * halfWidth);
      var cosine = Math.sign(shapeX) * Math.pow(Math.abs(shapeX), skirtExponent / 2);
      var sine = Math.sqrt(Math.max(0, 1 - cosine * cosine));
      var shapeZ = Math.pow(sine, 2 / skirtExponent);
      var ridge = skirtFold(t, Math.atan2(sine, cosine));
      return {
        y: point.y + normal.y * halfWidth * shapeX + binormal.y * halfDepth * shapeZ * ridge,
        z: point.z + normal.z * halfWidth * shapeX + binormal.z * halfDepth * shapeZ * ridge,
      };
    }
    function skirtSurface(t, x) {
      var scaled = Math.min(Math.max(t, 0), 1) * skirtSegments;
      var lower = Math.min(Math.floor(scaled), skirtSegments - 1);
      var mix = scaled - lower;
      var below = ringSurface(lower, x);
      var above = ringSurface(lower + 1, x);
      return { y: below.y + (above.y - below.y) * mix, z: below.z + (above.z - below.z) * mix };
    }
    // A narrow strip lying on the skirt: every point starts at the surface at
    // its own sideways offset and is dropped straight back by its listed amount.
    function backTrim(from, to, profile, capped) {
      var rows = [from];
      for (var trimRing = 0; trimRing <= skirtSegments; trimRing += 1) {
        var trimT = trimRing / skirtSegments;
        if (trimT > from && trimT < to) rows.push(trimT);
      }
      rows.push(to);
      var stride = profile.length;
      var trimPositions = [];
      var trimIndices = [];
      for (var row of rows) {
        for (var point of profile) {
          var surface = skirtSurface(row, point[0]);
          trimPositions.push(point[0], surface.y, surface.z - point[1]);
        }
      }
      for (var span = 0; span < rows.length - 1; span += 1) {
        for (var step = 0; step < stride - 1; step += 1) {
          var near = span * stride + step;
          var far = near + stride;
          trimIndices.push(near, near + 1, far, near + 1, far + 1, far);
        }
      }
      if (capped) {
        var end = (rows.length - 1) * stride;
        trimIndices.push(0, 2, 1, end, end + 1, end + 2);
      }
      return { positions: trimPositions, indices: trimIndices };
    }
    function trimMesh(zone, trim) {
      var geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(trim.positions, 3));
      geometry.setIndex(trim.indices);
      geometry.computeVertexNormals();
      var mesh = new THREE.Mesh(geometry, materials[zone]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    }

    // Back centre seam: a raised cord sewn down the skirt's back edge.
    var backSeam = trimMesh('lining', backTrim(0.01, 0.97, [[-0.007, 0.002], [0, 0.008], [0.007, 0.002]], true));
    backSeam.name = 'kaftanBackSeam';
    pelvisGroup.add(backSeam);

    // Vent: a dark inset slit opening at the hem, on the same back edge.
    var vent = trimMesh('lining', backTrim(0.65, 0.99, [[-0.0175, 0.003], [0.0175, 0.003]], false));
    vent.name = 'kaftanVent';
    pelvisGroup.add(vent);

    // Sash wrapped all the way around the waist in layered bands.
    var sashY = (FIGURE_LANDMARKS.sashTop + FIGURE_LANDMARKS.sashBottom) / 2;
    for (var band of [0, 1, 2]) {
      var ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.155 + band * 0.006, 0.026, 16, 48),
        materials['wool-crimson'],
      );
      ring.position.y = sashY - 0.022 + band * 0.021;
      ring.rotation.x = Math.PI / 2;
      ring.rotation.z = 0.05 * band;
      ring.scale.z = 0.78;
      ring.castShadow = true;
      ring.receiveShadow = true;
      pelvisGroup.add(ring);
    }

    // Şalvar legs and boot shafts, one loft each per side.
    for (var legSide of [-1, 1]) {
      var legX = 0.105 * legSide;
      var legTop = FIGURE_LANDMARKS.sashBottom - 0.06;
      var legBottom = FIGURE_LANDMARKS.bootTop - 0.01;
      var leg = loftMesh(THREE, materials, 'wool-brown', {
        spine: curveThrough(THREE, [
          [legX, legTop, 0],
          [legX, (legTop + legBottom) / 2, 0.03],
          [legX, legBottom, 0.012],
        ]),
        radialSegments: 24,
        exponent: 2.1,
        halfWidth: function (t) {
          var height = legTop + (legBottom - legTop) * t;
          return Math.min(0.085, Math.max(0.052, profileAt('salvar', height).halfWidth * 0.42));
        },
        halfDepth: function (t) {
          var height = legTop + (legBottom - legTop) * t;
          return Math.min(0.075, Math.max(0.045, profileAt('salvar', height).halfDepth * 0.5));
        },
        fold: foldRidges({ ridges: 8, amplitude: 0.05, phase: 3, envelope: function (t) {
          return 0.3 + 0.7 * t;
        } }),
      });
      pelvisGroup.add(leg);

      var bootTop = FIGURE_LANDMARKS.bootTop + 0.02;
      var shaft = loftMesh(THREE, materials, 'leather', {
        spine: curveThrough(THREE, [
          [legX, bootTop, 0],
          [legX, (bootTop + 0.05) / 2, 0.008],
          [legX, 0.05, 0.01],
        ]),
        radialSegments: 24,
        exponent: 2.2,
        halfWidth: function (t) {
          var height = bootTop + (0.05 - bootTop) * t;
          return Math.min(0.08, Math.max(0.052, profileAt('boots', height).halfWidth * 0.62));
        },
        halfDepth: function (t) {
          var height = bootTop + (0.05 - bootTop) * t;
          return Math.min(0.07, Math.max(0.045, profileAt('boots', height).halfDepth * 0.72));
        },
        fold: foldRidges({ ridges: 7, amplitude: 0.04, phase: 1, envelope: function (t) {
          return t;
        } }),
      });
      pelvisGroup.add(shaft);

      var foot = loftMesh(THREE, materials, 'leather', {
        spine: curveThrough(THREE, [
          [legX, 0.055, -0.02],
          [legX, 0.04, 0.06],
          [legX, 0.032, 0.14],
        ]),
        radialSegments: 24,
        exponent: 2.6,
        halfWidth: function (t) {
          return 0.05 - 0.012 * t;
        },
        halfDepth: function (t) {
          return 0.042 - 0.016 * t;
        },
      });
      pelvisGroup.add(foot);

      var sole = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.022, 0.21), materials.leather);
      sole.position.set(legX, 0.011, 0.055);
      sole.castShadow = true;
      sole.receiveShadow = true;
      pelvisGroup.add(sole);
    }

    // Arms solved once onto the planted staff; the hands follow the staff.
    var arms = {};
    for (var arm of [
      { side: 'Left', shoulder: ARM_RIG.shoulderLeft, grip: ARM_RIG.gripLeft, pole: ARM_RIG.elbowPoleLeft },
      { side: 'Right', shoulder: ARM_RIG.shoulderRight, grip: ARM_RIG.gripRight, pole: ARM_RIG.elbowPoleRight },
    ]) {
      arms[arm.side] = buildArm(
        THREE,
        materials,
        root,
        arm.side,
        new THREE.Vector3().fromArray(arm.shoulder),
        new THREE.Vector3().fromArray(arm.grip),
        new THREE.Vector3().fromArray(arm.pole),
      );
    }

    return {
      root: root,
      staffPivot: staffPivot,
      chestGroup: chestGroup,
      pelvisGroup: pelvisGroup,
      neckPivot: neckPivot,
      headPivot: headPivot,
      shoulderPivotLeft: arms.Left.shoulderPivot,
      shoulderPivotRight: arms.Right.shoulderPivot,
      elbowPivotLeft: arms.Left.elbowPivot,
      elbowPivotRight: arms.Right.elbowPivot,
      handPivotLeft: arms.Left.handPivot,
      handPivotRight: arms.Right.handPivot,
    };
  }

  // Rotation-invariant framing box: the measured box widened horizontally to a
  // square around the body axis, so no turntable angle can crop the figure.
  function computeFrameBox(THREE, figureRoot) {
    var box = new THREE.Box3().setFromObject(figureRoot);
    var radius = 0;
    for (var x of [box.min.x, box.max.x]) {
      for (var z of [box.min.z, box.max.z]) radius = Math.max(radius, Math.hypot(x, z));
    }
    box.min.x = -radius;
    box.max.x = radius;
    box.min.z = -radius;
    box.max.z = radius;
    return box;
  }

  var CAMERA_AZIMUTH_DEG = 20;
  var CAMERA_FILL = 0.8;

  // Exact fit: a corner's lateral offset in camera space does not depend on the
  // distance while its depth grows with it, so each corner gives a closed-form
  // minimum distance for the vertical and the horizontal fit. The camera sits at
  // the frame box's vertical centre, waist-to-chest height on the figure, and aims
  // horizontally, so the 80% fit is symmetric and leaves 10% on the tight axis.
  function frameCamera(THREE, camera, frameBox) {
    var centreY = (frameBox.min.y + frameBox.max.y) / 2;
    var tanY = Math.tan((camera.fov * Math.PI) / 360);
    var tanX = tanY * camera.aspect;
    var azimuth = (CAMERA_AZIMUTH_DEG * Math.PI) / 180;
    var sine = Math.sin(azimuth);
    var cosine = Math.cos(azimuth);
    var distance = 0.5;
    for (var x of [frameBox.min.x, frameBox.max.x]) {
      for (var y of [frameBox.min.y, frameBox.max.y]) {
        for (var z of [frameBox.min.z, frameBox.max.z]) {
          var lateral = cosine * x - sine * z;
          var depthBase = sine * x + cosine * z;
          var vertical = y - centreY;
          distance = Math.max(
            distance,
            depthBase + Math.abs(lateral) / (CAMERA_FILL * tanX),
            depthBase + Math.abs(vertical) / (CAMERA_FILL * tanY),
          );
        }
      }
    }
    camera.position.set(sine * distance, centreY, cosine * distance);
    camera.lookAt(0, centreY, 0);
    camera.near = 0.1;
    camera.far = 50;
    camera.updateProjectionMatrix();
    return distance;
  }

  function contactShadowTexture(THREE) {
    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    var context = canvas.getContext('2d');
    var gradient = context.createRadialGradient(128, 128, 8, 128, 128, 120);
    gradient.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
    gradient.addColorStop(0.55, 'rgba(0, 0, 0, 0.24)');
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 256, 256);
    var texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  // The dark museum studio: a lathed turntable disc, a radial contact shadow,
  // a warm shadow-casting key, a cool rim, and a low cool fill.
  function buildStudio(THREE, scene, frameBox) {
    // One turned profile: flat top at the soles' height, two shallow grooves, a
    // rounded rim lip, and a closed underside.
    var profile = [
      [0, -0.04],
      [0.98, -0.04],
      [0.99, -0.03],
      [1.004, -0.01],
      [1.006, 0.002],
      [1, 0.006],
      [0.985, 0.003],
      [0.96, 0],
      [0.88, 0],
      [0.85, -0.002],
      [0.8, -0.006],
      [0.75, 0],
      [0.62, 0],
      [0.6, -0.002],
      [0.55, -0.006],
      [0.5, -0.002],
      [0.4, 0],
      [0, 0],
    ].map(function (point) {
      return new THREE.Vector2(point[0], point[1]);
    });
    var floor = new THREE.Mesh(
      new THREE.LatheGeometry(profile, 96),
      new THREE.MeshStandardMaterial({ color: 0x15_17_1b, roughness: 0.62, metalness: 0.18 }),
    );
    floor.receiveShadow = true;
    scene.add(floor);

    var shadowBlob = new THREE.Mesh(
      new THREE.PlaneGeometry(0.85, 0.6),
      new THREE.MeshBasicMaterial({
        map: contactShadowTexture(THREE),
        transparent: true,
        depthWrite: false,
        opacity: 0.9,
      }),
    );
    shadowBlob.rotation.x = -Math.PI / 2;
    shadowBlob.position.set(0, 0.003, 0.04);
    scene.add(shadowBlob);

    var centreY = (frameBox.min.y + frameBox.max.y) / 2;
    var key = new THREE.DirectionalLight(0xff_d8_b0, 3.1);
    key.position.set(2.4, 2.8, 2.2);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.radius = 3;
    key.shadow.bias = -0.0002;
    key.shadow.normalBias = 0.02;
    var radius = 0;
    for (var x of [frameBox.min.x, frameBox.max.x]) {
      for (var y of [frameBox.min.y, frameBox.max.y]) {
        for (var z of [frameBox.min.z, frameBox.max.z]) radius = Math.max(radius, Math.hypot(x, y - centreY, z));
      }
    }
    var lightDistance = key.position.length();
    var shadowCamera = key.shadow.camera;
    shadowCamera.left = -radius * 1.1;
    shadowCamera.right = radius * 1.1;
    shadowCamera.top = radius * 1.1;
    shadowCamera.bottom = -radius * 1.1;
    shadowCamera.near = 0.1;
    shadowCamera.far = lightDistance * 2 + radius;
    key.target.position.set(0, centreY, 0);
    scene.add(key.target);
    scene.add(key);

    var rim = new THREE.DirectionalLight(0x9f_b8_ff, 1.7);
    rim.position.set(-2.6, 2.1, -2.3);
    rim.target.position.set(0, centreY, 0);
    scene.add(rim.target);
    scene.add(rim);

    var fill = new THREE.HemisphereLight(0xbc_d4_ff, 0x16_11_0c, 0.55);
    scene.add(fill);
  }

  function startViewer() {
    var viewer = document.querySelector('#viewer');
    var status = document.querySelector('#status');
    if (!viewer || !status) return;
    if (typeof THREE === 'undefined') {
      showLoadFailure(status);
      return;
    }

    var probe = document.createElement('canvas');
    if (!probe.getContext('webgl2')) {
      showWebGLFailure(status);
      return;
    }

    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: viewer,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      showWebGLFailure(status);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    try {
      var scene = new THREE.Scene();
      var materials = createMaterialSet(THREE);
      var figure = buildFigure(THREE, materials, Math.min(8, renderer.capabilities.getMaxAnisotropy()));
      scene.add(figure.root);
      var camera = new THREE.PerspectiveCamera(38, 1, 0.1, 50);
      var frameBox = computeFrameBox(THREE, figure.root);
      buildStudio(THREE, scene, frameBox);
    } catch {
      showWebGLFailure(status);
      return;
    }

    function draw() {
      renderer.render(scene, camera);
      if (status.dataset.state === 'loading') {
        status.dataset.state = 'ready';
        status.hidden = true;
      }
    }

    function resize() {
      var width = viewer.clientWidth;
      var height = viewer.clientHeight;
      if (!width || !height) return;
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      frameCamera(THREE, camera, frameBox);
      draw();
    }

    try {
      resize();
    } catch {
      showWebGLFailure(status);
      return;
    }

    function handleResize() {
      try {
        resize();
      } catch {
        showWebGLFailure(status);
      }
    }

    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(handleResize).observe(viewer);
    } else {
      window.addEventListener('resize', handleResize);
    }
  }

  if (typeof document === 'undefined') return;
  startViewer();
})();
