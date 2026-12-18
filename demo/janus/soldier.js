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
// The şalvar legs and boots stand this far either side of the centre line.
var LEG_STANCE_X = 0.22;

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

// The brass tie bands sit on the upper shaft, the lower at least 20 cm above the
// right-hand grip, so both hands close on bare wood and the banner's hoist has
// room to tie between the finial and that band.
var STAFF_BAND_HEIGHTS = [ARM_RIG.gripRight[1] + 0.215, ARM_RIG.gripRight[1] + 0.265];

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
      { h: 0.4774, halfWidth: 0.42, halfDepth: 0.1152, widthFrom: 'hand', depthFrom: 'hand' },
      { h: 0.5093, halfWidth: 0.42, halfDepth: 0.1152, widthFrom: 'hand', depthFrom: 'hand' },
      { h: 0.5411, halfWidth: 0.42, halfDepth: 0.1152, widthFrom: 'hand', depthFrom: 'hand' },
      { h: 0.5729, halfWidth: 0.42, halfDepth: 0.1152, widthFrom: 'hand', depthFrom: 'hand' },
      { h: 0.6047, halfWidth: 0.42, halfDepth: 0.1152, widthFrom: 'hand', depthFrom: 'hand' },
      { h: 0.6366, halfWidth: 0.42, halfDepth: 0.1152, widthFrom: 'hand', depthFrom: 'hand' },
      { h: 0.6684, halfWidth: 0.42, halfDepth: 0.1152, widthFrom: 'hand', depthFrom: 'hand' },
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

// The sanjak banner: one 64-column by 48-row grid from hoist to fly, tied along
// the upper staff below the finial. Its hoist stops clear of the right hand, and
// every row is a drooping arc whose rest width comes from the baked banner rows.
var BANNER_FLY_DROOP_DEGREES = 60;
var BANNER_GRID = (function () {
  var columns = 64;
  var rows = 48;
  var hoistTop = FIGURE_LANDMARKS.finialTip - 0.16 - 0.03;
  var hoistBottom = STAFF_BAND_HEIGHTS[0];
  var hoistHeight = hoistTop - hoistBottom;
  var widestRowWidth = 0;
  for (var row = 0; row < rows; row += 1) {
    var height = hoistTop - (hoistHeight * row) / (rows - 1);
    widestRowWidth = Math.max(widestRowWidth, 2 * profileAt('banner', height).halfWidth);
  }
  return {
    columns: columns,
    rows: rows,
    hoistTop: hoistTop,
    hoistBottom: hoistBottom,
    hoistHeight: hoistHeight,
    widestRowWidth: widestRowWidth,
    boundingRadius: widestRowWidth + hoistHeight / 2 + 0.1,
  };
})();

// The hoist height of one grid row, in metres above the sole.
function bannerHoistHeight(row) {
  return BANNER_GRID.hoistTop - (BANNER_GRID.hoistHeight * row) / (BANNER_GRID.rows - 1);
}

// One row's rest width along the cloth: the baked banner outline at that row's
// hoist height, doubled because REFERENCE_PROFILES stores half-widths.
function bannerRowWidth(row) {
  return 2 * profileAt('banner', bannerHoistHeight(row)).halfWidth;
}

// Writes the rest drape in place and returns the same two arrays. The hoist
// column stays pinned; every row is an arc of its rest width whose tangent eases
// from horizontal at the hoist to 60 degrees below horizontal at the fly; the
// cloth lies in z = 0 with +z unit normals. Pure: no THREE, no DOM.
function bannerRestDrape(positions, normals) {
  var columns = BANNER_GRID.columns;
  var rows = BANNER_GRID.rows;
  var droop = (BANNER_FLY_DROOP_DEGREES * Math.PI) / 180;
  var samples = 8;
  for (var row = 0; row < rows; row += 1) {
    var hoistY = bannerHoistHeight(row);
    var width = bannerRowWidth(row);
    var x = 0;
    var y = hoistY;
    var base = row * columns * 3;
    positions[base] = 0;
    positions[base + 1] = hoistY;
    positions[base + 2] = 0;
    normals[base] = 0;
    normals[base + 1] = 0;
    normals[base + 2] = 1;
    for (var column = 1; column < columns; column += 1) {
      var from = (column - 1) / (columns - 1);
      var to = column / (columns - 1);
      var step = (to - from) / samples;
      for (var sample = 0; sample < samples; sample += 1) {
        var s = from + (sample + 0.5) * step;
        var angle = (droop * (1 - Math.cos(Math.PI * s))) / 2;
        x += Math.cos(angle) * width * step;
        y -= Math.sin(angle) * width * step;
      }
      var index = base + column * 3;
      positions[index] = x;
      positions[index + 1] = y;
      positions[index + 2] = 0;
      normals[index] = 0;
      normals[index + 1] = 0;
      normals[index + 2] = 1;
    }
  }
  return { positions: positions, normals: normals };
}

// ---- Banner breeze ----
// One 20 s cycle shared with the turntable and the resting idle: every period
// divides 20 s, so the cloth loops exactly. Pure arithmetic only, like
// bannerRestDrape, so a bare node:vm evaluation drives it without THREE or DOM.

// The rest drape, computed once: every frame starts from a copy of it instead of
// re-integrating the arcs.
var BANNER_REST = (function () {
  var positions = new Float32Array(BANNER_GRID.columns * BANNER_GRID.rows * 3);
  var normals = new Float32Array(BANNER_GRID.columns * BANNER_GRID.rows * 3);
  bannerRestDrape(positions, normals);
  return { positions: positions, normals: normals };
})();

var BANNER_DROOP_KEYS = [60, 50, 60, 65, 60];
// Travelling ripples: amplitude at the fly in metres, period in seconds (each
// divides 20 s), and whole waves across the cloth.
var BANNER_RIPPLES = [
  { amplitude: 0.045, period: 2.5, waves: 1 },
  { amplitude: 0.009, period: 1.25, waves: 2 },
  { amplitude: 0.004, period: 20 / 12, waves: 3 },
];
var BANNER_CLEARANCE = 0.03;
var BANNER_FLOOR = 0.03;

// Capsules around the parts the cloth must never touch, in the banner's local
// frame: +y up the staff, +x from the hoist toward the fly, hoist on x = 0. The
// endpoints are each part's centreline at rest, and the radius is its largest
// cross-section plus its largest idle-cycle displacement, measured from the rig.
var BANNER_KEEP_OUT = {
  rightHand: { from: [-0.014, 0.975, 0], to: [-0.014, 1.04, 0], radius: 0.04 },
  rightForearm: { from: [0.1905, 1.0338, 0.158], to: [-0.02, 1, 0.01], radius: 0.05 },
  rightShoulder: { from: [-0.064, 1.19, 0.14], to: [0.1905, 1.0338, 0.158], radius: 0.06 },
  headwear: { from: [-0.254, 1.45, 0.14], to: [-0.254, 1.88, 0.14], radius: 0.15 },
};

// The fly droop in degrees at a time: the five-key table over 10 s, cosine-eased
// between keys (zero slope at each) and repeated twice per turn.
function bannerDroop(seconds) {
  var step = IDLE_STAFF_PERIOD / (BANNER_DROOP_KEYS.length - 1);
  var t = idleModulo(seconds, IDLE_STAFF_PERIOD);
  var index = Math.min(BANNER_DROOP_KEYS.length - 2, Math.floor(t / step));
  return idleRamp(t, index * step, step, BANNER_DROOP_KEYS[index], BANNER_DROOP_KEYS[index + 1]);
}

// Writes the breezed cloth into positions and normals in place and returns both
// arrays. Starts from the rest drape, turns each row rigidly about its hoist by
// the swell offset, adds three gust-weighted travelling ripples weighted by u^2,
// draws the fly in so every row keeps its rest length, then clamps the result
// out of the body capsules, off the floor, and onto the outward side of the
// staff, and rebuilds smooth normals from the final positions.
function bannerShape(seconds, positions, normals) {
  const columns = BANNER_GRID.columns;
  const rows = BANNER_GRID.rows;
  let t = idleModulo(seconds, IDLE_LOOK_PERIOD);
  positions.set(BANNER_REST.positions);
  normals.set(BANNER_REST.normals);

  // Swell: a rigid turn of each row about its hoist point, so the fly tangent
  // follows the droop table and every row keeps its rest length.
  const swell = ((bannerDroop(t) - BANNER_FLY_DROOP_DEGREES) * Math.PI) / 180;
  const swellCos = Math.cos(swell);
  const swellSin = Math.sin(swell);
  for (let row = 0; row < rows; row += 1) {
    const hoistY = bannerHoistHeight(row);
    const base = row * columns * 3;
    for (let column = 1; column < columns; column += 1) {
      const index = base + column * 3;
      const x = positions[index];
      const y = positions[index + 1] - hoistY;
      positions[index] = x * swellCos + y * swellSin;
      positions[index + 1] = hoistY + y * swellCos - x * swellSin;
    }
  }

  // Ripples: the crests travel from hoist to fly, ride a shared gust envelope
  // that leaves the cloth exactly at rest at the loop points, and shrink with a
  // row's rest width so a narrow row never asks for more cloth than it has.
  const gust = 0.5 - 0.5 * Math.cos((IDLE_TWO_PI * t) / IDLE_LOOK_PERIOD);
  const widestRow = BANNER_GRID.widestRowWidth;
  for (let row = 0; row < rows; row += 1) {
    const base = row * columns * 3;
    const taper = bannerRowWidth(row) / widestRow;
    for (let column = 0; column < columns; column += 1) {
      const u = column / (columns - 1);
      let offset = 0;
      for (const ripple of BANNER_RIPPLES) {
        offset += ripple.amplitude * Math.sin(IDLE_TWO_PI * (ripple.waves * u - t / ripple.period));
      }
      positions[base + column * 3 + 2] += offset * u * u * gust * taper;
    }
  }

  // Fly draw-in: one factor per row, from the one-pass length equation
  // L(s)^2 = W^2 with L(s) = sum sqrt(s^2 dx^2 + dy^2 + dz^2), linearised about
  // s = 1. Clamped so a row never compresses past 90%.
  for (let row = 0; row < rows; row += 1) {
    const base = row * columns * 3;
    let weightedX = 0;
    let weightedZ = 0;
    for (let column = 1; column < columns; column += 1) {
      const index = base + column * 3;
      const dx = positions[index] - positions[index - 3];
      const dy = positions[index + 1] - positions[index - 2];
      const dz = positions[index + 2] - positions[index - 1];
      const chord = Math.hypot(dx, dy);
      weightedX += (dx * dx) / chord;
      weightedZ += (dz * dz) / chord;
    }
    const scale = Math.sqrt(Math.min(1, Math.max(0.81, 1 - weightedZ / weightedX)));
    for (let column = 1; column < columns; column += 1) positions[base + column * 3] *= scale;
  }

  // Clearance: push any vertex inside a capsule out to its radius plus the
  // clearance, then hold the outward side of the staff and the floor.
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const index = (row * columns + column) * 3;
      let px = positions[index];
      let py = positions[index + 1];
      let pz = positions[index + 2];
      for (const name in BANNER_KEEP_OUT) {
        const capsule = BANNER_KEEP_OUT[name];
        const from = capsule.from;
        const to = capsule.to;
        const axisX = to[0] - from[0];
        const axisY = to[1] - from[1];
        const axisZ = to[2] - from[2];
        let along = ((px - from[0]) * axisX + (py - from[1]) * axisY + (pz - from[2]) * axisZ) /
          (axisX * axisX + axisY * axisY + axisZ * axisZ);
        along = Math.min(1, Math.max(0, along));
        const nearestX = from[0] + axisX * along;
        const nearestY = from[1] + axisY * along;
        const nearestZ = from[2] + axisZ * along;
        const awayX = px - nearestX;
        const awayY = py - nearestY;
        const awayZ = pz - nearestZ;
        const distance = Math.hypot(awayX, awayY, awayZ);
        const limit = capsule.radius + BANNER_CLEARANCE;
        if (distance >= limit) continue;
        const push = (limit + 0.001) / (distance || 1);
        px = nearestX + awayX * push;
        py = nearestY + awayY * push;
        pz = nearestZ + awayZ * push;
        if (px < 0) {
          px = nearestX + limit + 0.001;
          py = nearestY;
          pz = nearestZ;
        }
      }
      positions[index] = Math.max(px, 0);
      positions[index + 1] = Math.max(py, BANNER_FLOOR);
      positions[index + 2] = pz;
    }
  }

  // Normals: central differences along i and j (one-sided at the edges), with
  // n = normalize(dv x du); a degenerate cross keeps the rest +z normal.
  for (let row = 0; row < rows; row += 1) {
    const lower = row > 0 ? row - 1 : row;
    const upper = row < rows - 1 ? row + 1 : row;
    for (let column = 0; column < columns; column += 1) {
      const left = column > 0 ? column - 1 : column;
      const right = column < columns - 1 ? column + 1 : column;
      const start = (row * columns + left) * 3;
      const end = (row * columns + right) * 3;
      const below = (lower * columns + column) * 3;
      const above = (upper * columns + column) * 3;
      const duX = positions[end] - positions[start];
      const duY = positions[end + 1] - positions[start + 1];
      const duZ = positions[end + 2] - positions[start + 2];
      const dvX = positions[above] - positions[below];
      const dvY = positions[above + 1] - positions[below + 1];
      const dvZ = positions[above + 2] - positions[below + 2];
      const normalX = dvY * duZ - dvZ * duY;
      const normalY = dvZ * duX - dvX * duZ;
      const normalZ = dvX * duY - dvY * duX;
      const length = Math.hypot(normalX, normalY, normalZ);
      const normal = (row * columns + column) * 3;
      if (length < 1e-12) {
        normals[normal] = 0;
        normals[normal + 1] = 0;
        normals[normal + 2] = 1;
      } else {
        normals[normal] = normalX / length;
        normals[normal + 1] = normalY / length;
        normals[normal + 2] = normalZ / length;
      }
    }
  }
  return { positions: positions, normals: normals };
}

// The boot shaft's superellipse exponent, shared by the loft and the finish
// details that must sit on its surface.
var BOOT_SHAFT_EXPONENT = 2.2;

// The shaft's lofted cross-section at a height: the clamped reference rows the
// shaft loft uses, so studs and creases stay on the leather as it tapers.
function bootShaftSurface(height) {
  return {
    halfWidth: Math.min(0.08, Math.max(0.052, profileAt('boots', height).halfWidth * 0.62)),
    halfDepth: Math.min(0.07, Math.max(0.045, profileAt('boots', height).halfDepth * 0.72)),
  };
}

// A point on that cross-section along a direction in the x/z plane.
function bootShaftPoint(height, directionX, directionZ) {
  var surface = bootShaftSurface(height);
  var scale = Math.pow(
    Math.pow(Math.abs(directionX) / surface.halfWidth, BOOT_SHAFT_EXPONENT) +
      Math.pow(Math.abs(directionZ) / surface.halfDepth, BOOT_SHAFT_EXPONENT),
    -1 / BOOT_SHAFT_EXPONENT,
  );
  return { x: directionX * scale, z: directionZ * scale };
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
  var foldDepths = [];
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
      // Only inward (valley) displacement is occlusion; ridges stay at zero.
      foldDepths.push(Math.max(0, (1 - ridge) * (width + depth) * 0.5));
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
        foldDepths.push(0);
        uvs.push(step / radialSegments, end === 0 ? 0 : 1);
      }
    }
    let centre = positions.length / 3;
    positions.push(point.x + tangent.x * length, point.y + tangent.y * length, point.z + tangent.z * length);
    foldDepths.push(0);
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
  if (fold) geometry.setAttribute('foldDepth', new THREE.Float32BufferAttribute(foldDepths, 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// A new indexed geometry holding only the given triangle indices: every
// referenced vertex is copied once, each attribute verbatim, so a subset keeps
// the source's positions, normals, UVs, and fold depths exactly.
function subsetGeometry(THREE, geometry, indices) {
  var remap = new Map();
  var used = [];
  for (var index of indices) {
    if (!remap.has(index)) remap.set(index, remap.size);
    used.push(remap.get(index));
  }
  var subset = new THREE.BufferGeometry();
  for (var name of Object.keys(geometry.attributes)) {
    var attribute = geometry.getAttribute(name);
    var values = new attribute.array.constructor(remap.size * attribute.itemSize);
    for (var [original, mapped] of remap) {
      var from = original * attribute.itemSize;
      values.set(attribute.array.subarray(from, from + attribute.itemSize), mapped * attribute.itemSize);
    }
    subset.setAttribute(name, new THREE.BufferAttribute(values, attribute.itemSize));
  }
  subset.setIndex(used);
  return subset;
}

// Splits a loft's side faces into the band inBand(t, worldAngle) selects and the
// rest, duplicating the vertices the two parts share so each keeps its own copy
// in place: positions, normals, and UVs are copied unchanged, so the split never
// moves the surface. The loft layout is ring-major (ring * radialSegments + step)
// with both end caps appended after the side, so every side quad is one run of
// six indices and the caps stay with the rest. worldAngle is the section
// direction in figure space (0 is +x, pi/2 +z), derived as loftGeometry derives
// it for the fold callback.
function splitLoftBand(THREE, geometry, options, inBand) {
  var radialSegments = options.radialSegments || 24;
  var spineSegments = options.spineSegments || Math.max(2, Math.ceil(options.spine.getLength() / 0.02));
  var frames = options.spine.computeFrenetFrames(spineSegments, false);
  var index = geometry.getIndex();
  var bandIndices = [];
  var restIndices = [];
  for (var quad = 0; quad < spineSegments * radialSegments; quad += 1) {
    var ring = Math.floor(quad / radialSegments);
    var step = quad % radialSegments;
    var angle = ((step + 0.5) / radialSegments) * Math.PI * 2;
    var normal = frames.normals[ring];
    var binormal = frames.binormals[ring];
    var worldAngle = Math.atan2(
      normal.z * Math.cos(angle) + binormal.z * Math.sin(angle),
      normal.x * Math.cos(angle) + binormal.x * Math.sin(angle),
    );
    var target = inBand((ring + 0.5) / spineSegments, worldAngle) ? bandIndices : restIndices;
    for (var offset = quad * 6; offset < quad * 6 + 6; offset += 1) target.push(index.getX(offset));
  }
  for (var cap = spineSegments * radialSegments * 6; cap < index.count; cap += 1) restIndices.push(index.getX(cap));
  var band = subsetGeometry(THREE, geometry, bandIndices);
  var rest = subsetGeometry(THREE, geometry, restIndices);
  var depths = geometry.getAttribute('foldDepth');
  if (depths) {
    var foldMaxDepth = 0;
    for (var vertex = 0; vertex < depths.count; vertex += 1) {
      foldMaxDepth = Math.max(foldMaxDepth, depths.getX(vertex));
    }
    band.userData.foldMaxDepth = foldMaxDepth;
    rest.userData.foldMaxDepth = foldMaxDepth;
  }
  return { band: band, rest: rest };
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

// The material palette and its texture descriptors: every zone the figure uses,
// its anchor colour sampled from the period reference, the map resolution, the
// physical width one tile covers in centimetres, and its PBR response. Plain
// data, so a bare node:vm evaluation can inspect it without THREE or a document.
var MATERIAL_ZONES = {
  'wool-green': {
    mapSize: 1024,
    tileCm: 12,
    base: '#1d4424',
    roughness: 0.9,
    metalness: 0,
    sheen: 0.4,
    sheenRoughness: 0.8,
    normalScale: 0.6,
    repeat: 3,
    pattern: 'twill',
    seed: 0x1d_44_24,
    vertexColors: true,
  },
  'wool-crimson': {
    mapSize: 512,
    tileCm: 12,
    base: '#8a1219',
    roughness: 0.85,
    metalness: 0,
    sheen: 0.45,
    sheenRoughness: 0.7,
    normalScale: 0.6,
    repeat: 3,
    pattern: 'twill',
    seed: 0x8a_12_19,
    vertexColors: true,
  },
  'wool-brown': {
    mapSize: 512,
    tileCm: 12,
    base: '#3f2a18',
    roughness: 0.92,
    metalness: 0,
    sheen: 0.35,
    sheenRoughness: 0.85,
    normalScale: 0.6,
    repeat: 3,
    pattern: 'twill',
    seed: 0x3f_2a_18,
    vertexColors: true,
  },
  'silk-banner': {
    mapSize: 512,
    tileCm: 4,
    base: '#8a1219',
    roughness: 0.35,
    metalness: 0,
    sheen: 0.8,
    sheenRoughness: 0.3,
    normalScale: 0.5,
    repeat: 1,
    pattern: 'plain',
    seed: 0x51_1c_ba,
    vertexColors: false,
  },
  felt: {
    mapSize: 512,
    tileCm: 8,
    base: '#e2d8bb',
    roughness: 0.95,
    metalness: 0,
    sheen: 0.3,
    sheenRoughness: 0.9,
    normalScale: 0.6,
    repeat: 2,
    pattern: 'nap',
    seed: 0xfe_17_d8,
    vertexColors: true,
  },
  leather: {
    mapSize: 1024,
    tileCm: 10,
    base: '#66401f',
    roughness: 0.6,
    metalness: 0,
    clearcoat: 0.15,
    clearcoatRoughness: 0.5,
    normalScale: 0.8,
    repeat: 2,
    pattern: 'grain',
    seed: 0x1e_47_60,
    vertexColors: true,
  },
  wood: {
    mapSize: 512,
    tileCm: 16,
    base: '#4a2c14',
    roughness: 0.55,
    metalness: 0,
    clearcoat: 0.2,
    clearcoatRoughness: 0.4,
    normalScale: 0.8,
    repeat: 2,
    pattern: 'rings',
    seed: 0x4a_2c_14,
    vertexColors: false,
  },
  brass: {
    mapSize: 512,
    tileCm: 6,
    base: '#9d7526',
    roughness: 0.35,
    metalness: 1,
    normalScale: 0.6,
    repeat: 2,
    pattern: 'patina',
    seed: 0x9d_75_26,
    vertexColors: false,
  },
  steel: {
    mapSize: 512,
    tileCm: 8,
    base: '#9aa0a6',
    roughness: 0.28,
    metalness: 1,
    normalScale: 0.5,
    repeat: 2,
    pattern: 'brushed',
    seed: 0x5e_ee_1a,
    vertexColors: false,
  },
  skin: {
    mapSize: 1024,
    tileCm: 10,
    base: '#b47846',
    roughness: 0.55,
    metalness: 0,
    sheen: 0.15,
    sheenRoughness: 0.6,
    normalScale: 0.6,
    repeat: 2,
    pattern: 'weathered',
    seed: 0x5c_1a_b4,
    vertexColors: true,
  },
  hair: {
    mapSize: 512,
    tileCm: 4,
    base: '#4c4a47',
    roughness: 0.6,
    metalness: 0,
    sheen: 0.3,
    sheenRoughness: 0.7,
    normalScale: 0.8,
    repeat: 2,
    pattern: 'strands',
    seed: 0x4c_4a_47,
    vertexColors: true,
  },
  stubble: {
    mapSize: 512,
    tileCm: 2,
    base: '#b47846',
    roughness: 0.7,
    metalness: 0,
    sheen: 0.2,
    sheenRoughness: 0.8,
    normalScale: 0.6,
    repeat: 2,
    pattern: 'stubble',
    seed: 0x57_bb_1e,
    vertexColors: true,
  },
  plume: {
    mapSize: 512,
    tileCm: 6,
    base: '#8c2a26',
    roughness: 0.8,
    metalness: 0,
    sheen: 0.4,
    sheenRoughness: 0.6,
    normalScale: 0.6,
    repeat: 2,
    pattern: 'barbs',
    seed: 0x8c_2a_26,
    vertexColors: true,
  },
  eye: {
    mapSize: 512,
    tileCm: 1.2,
    base: '#d8d0c2',
    roughness: 0.12,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    normalScale: 0.2,
    repeat: 1,
    pattern: 'plain',
    seed: 0xe7_e1_d4,
    vertexColors: false,
  },
  lining: {
    mapSize: 1024,
    tileCm: 12,
    base: '#1d4424',
    roughness: 0.95,
    metalness: 0,
    normalScale: 0.6,
    repeat: 3,
    pattern: 'twill',
    seed: 0x1d_44_24,
    vertexColors: true,
  },
};

// Zones whose maps another zone already generates; only their material differs.
var SHARED_ZONE_MAPS = { lining: 'wool-green' };

// The generated canvases behind every material zone, keyed like MATERIAL_ZONES
// and filled once at startup. The 3D material setup and the authoring swatch
// grid both read it, so a map cannot drift between them.
var MATERIAL_TEXTURES = {};

// One periodic wave table shared by the pattern passes, so no per-pixel
// trigonometry is needed and every pattern wraps at the tile edge.
var PATTERN_WAVE = (function () {
  var values = [];
  for (var index = 0; index < 128; index += 1) {
    values.push((Math.sin((index / 128) * Math.PI * 2) + 1) / 2);
  }
  return values;
})();

// A pattern's per-pixel detail depends only on the coordinate modulo 128, so each
// pattern is tabulated once into a 128x128 tile and read back with a bitmask.
var PATTERN_TABLES = {};
var PATTERN_BASE_MIX = {
  twill: 0,
  plain: 0,
  nap: 0.05,
  grain: 0.1,
  rings: 0,
  patina: 0.18,
  brushed: 0.05,
  weathered: 0.08,
  strands: 0,
  stubble: 0,
  barbs: 0,
};

function patternTable(pattern) {
  if (Object.hasOwn(PATTERN_TABLES, pattern)) return PATTERN_TABLES[pattern];
  var table = new Float32Array(128 * 128);
  for (var y = 0; y < 128; y += 1) {
    for (var x = 0; x < 128; x += 1) {
      var diagonal = PATTERN_WAVE[(x + y) % 128];
      var weft = PATTERN_WAVE[(y * 3) % 128];
      var value;
      switch (pattern) {
        case 'twill': {
          value = 0.16 * (diagonal - 0.5) + 0.07 * (weft - 0.5) + 0.05 * ((((x + y) >> 2) % 2 === 0) ? 1 : -1);
          break;
        }
        case 'plain': {
          value = 0.07 * (((x + y) % 2 === 0) ? 1 : -1) + 0.04 * (weft - 0.5);
          break;
        }
        case 'nap': {
          value = 0.09 * (PATTERN_WAVE[(x + 2 * y) % 128] - 0.5);
          break;
        }
        case 'grain': {
          value = 0.2 * (PATTERN_WAVE[(x * 3 + y * 5) % 128] - 0.5);
          break;
        }
        case 'rings': {
          value = 0.22 * (PATTERN_WAVE[(x * 5 + y * 2) % 128] - 0.5);
          break;
        }
        case 'patina': {
          value = 0.05 * (PATTERN_WAVE[(x + 3 * y) % 128] - 0.5);
          break;
        }
        case 'brushed': {
          value = 0.14 * (PATTERN_WAVE[(y * 7) % 128] - 0.5);
          break;
        }
        case 'weathered': {
          value = 0.1 * (PATTERN_WAVE[(x + y * 2) % 128] - 0.5);
          break;
        }
        case 'strands': {
          value = 0.24 * (PATTERN_WAVE[(x + 3 * y) % 128] - 0.5);
          break;
        }
        case 'stubble': {
          value = (x * 5 + y * 11) % 32 < 2 ? 0.22 : -0.04;
          break;
        }
        case 'barbs': {
          value = 0.2 * (PATTERN_WAVE[(x - 2 * y + 256) % 128] - 0.5);
          break;
        }
        default: {
          value = 0;
        }
      }
      table[y * 128 + x] = value;
    }
  }
  PATTERN_TABLES[pattern] = table;
  return table;
}

function clampUnit(value) {
  return Math.min(1, Math.max(0, value));
}

// Split a #rrggbb anchor into its 0-255 channels.
function hexChannels(hex) {
  var value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

// A zone's seamless single-channel height field, drawn from its seed and pattern
// and normalized to [0, 1]. A smooth value-noise lattice wraps at the tile edge
// (indices modulo the cell count) and the tabulated pattern adds the micro
// detail, so the first and last rows and columns are neighbours. Pure: only Math
// and the seeded PRNG.
function seededHeightField(size, seed, pattern) {
  var cells = 32;
  var random = seededRandom(seed);
  var values = [];
  for (var index = 0; index < cells * cells; index += 1) values.push(random());
  var detail = patternTable(pattern);
  var baseMix = PATTERN_BASE_MIX[pattern] || 0;
  var field = new Float32Array(size * size);

  var x0s = new Int32Array(size);
  var x1s = new Int32Array(size);
  var xWeights = new Float32Array(size);
  for (var column = 0; column < size; column += 1) {
    var latticeX = (column / size) * cells;
    var x0 = Math.floor(latticeX);
    var fx = latticeX - x0;
    x0s[column] = x0 % cells;
    x1s[column] = (x0 + 1) % cells;
    xWeights[column] = fx * fx * (3 - 2 * fx);
  }
  for (var y = 0; y < size; y += 1) {
    var latticeY = (y / size) * cells;
    var y0 = Math.floor(latticeY);
    var fy = latticeY - y0;
    var sy = fy * fy * (3 - 2 * fy);
    var row0 = (y0 % cells) * cells;
    var row1 = ((y0 + 1) % cells) * cells;
    var detailRow = (y & 127) * 128;
    var offset = y * size;
    for (var x = 0; x < size; x += 1) {
      var weight = xWeights[x];
      var top = values[row0 + x0s[x]] * (1 - weight) + values[row0 + x1s[x]] * weight;
      var bottom = values[row1 + x0s[x]] * (1 - weight) + values[row1 + x1s[x]] * weight;
      var base = top * (1 - sy) + bottom * sy;
      field[offset + x] = clampUnit(base + detail[detailRow + (x & 127)] + baseMix * (base - 0.5));
    }
  }
  return field;
}

// Tangent-space normal map from a height field, encoded to [0, 1] RGB with the
// decoded vectors unit length. A flat field gives (0.5, 0.5, 1); a ramp tilts the
// normal against the slope.
function heightToNormal(field, size) {
  var normals = new Float64Array(size * size * 3);
  var scale = size * 0.5;
  for (var y = 0; y < size; y += 1) {
    var row = y * size;
    var down = ((y - 1 + size) % size) * size;
    var up = ((y + 1) % size) * size;
    for (var x = 0; x < size; x += 1) {
      var left = field[row + ((x - 1 + size) % size)];
      var right = field[row + ((x + 1) % size)];
      var slopeX = (right - left) * scale;
      var slopeY = (field[up + x] - field[down + x]) * scale;
      var length = Math.sqrt(slopeX * slopeX + slopeY * slopeY + 1);
      var index = (row + x) * 3;
      normals[index] = (-slopeX / length) * 0.5 + 0.5;
      normals[index + 1] = (-slopeY / length) * 0.5 + 0.5;
      normals[index + 2] = (1 / length) * 0.5 + 0.5;
    }
  }
  return normals;
}

// The occlusion limits: any one bake term tops out at 35% darkening.
var OCCLUSION_LIMIT = 0.35;
var CONTACT_FULL_CM = 0.5;
var CONTACT_FADE_CM = 2;

// Fold valleys darken in proportion to their inward depth, eased with a
// smoothstep and scaled to the limit. Convex ridges (depth <= 0) stay untouched.
function foldOcclusion(depth, maxDepth) {
  if (depth <= 0 || maxDepth <= 0) return 0;
  var normalized = Math.min(depth / maxDepth, 1);
  return OCCLUSION_LIMIT * normalized * normalized * (3 - 2 * normalized);
}

// Contact darkening factor: 1 at the surface, easing to 0 at 2 cm.
function contactOcclusion(distanceCm) {
  if (distanceCm <= CONTACT_FULL_CM) return 1;
  if (distanceCm >= CONTACT_FADE_CM) return 0;
  var t = (CONTACT_FADE_CM - distanceCm) / (CONTACT_FADE_CM - CONTACT_FULL_CM);
  return t * t * (3 - 2 * t);
}

// A vertex's combined darkening: the larger of its fold and contact terms, so
// the total never exceeds the limit.
function combinedDarkening(foldDepth, maxFoldDepth, contactDistanceCm) {
  return Math.min(
    OCCLUSION_LIMIT,
    Math.max(foldOcclusion(foldDepth, maxFoldDepth), OCCLUSION_LIMIT * contactOcclusion(contactDistanceCm)),
  );
}

// The pairs baked in both directions. The staff is a neighbour only: its wood
// and brass materials carry no vertex colours.
var CONTACT_ZONES = [
  ['neck', 'collar'],
  ['sash', 'kaftan'],
  ['sashKnots', 'sash'],
  ['upperArms', 'torso'],
  ['bootShafts', 'salvarLegs'],
  ['head', 'borkBrim'],
  ['forearms', 'wristBands'],
  ['fingers', 'staff'],
];

// Which meshes implement each contact zone name.
function partMeshPattern(part) {
  switch (part) {
    case 'neck': {
      return /^neck$/;
    }
    case 'collar': {
      return /^kaftanCollar$/;
    }
    case 'sash': {
      return /^sash(Wrap|Knot|Bind|Tail)/;
    }
    case 'kaftan': {
      return /^kaftan(Bodice|Skirt)/;
    }
    case 'sashKnots': {
      return /^sashKnot/;
    }
    case 'upperArms': {
      return /^upperSleeve-/;
    }
    case 'torso': {
      return /^torso$/;
    }
    case 'bootShafts': {
      return /^bootShaft-/;
    }
    case 'salvarLegs': {
      return /^salvarLeg-/;
    }
    case 'head': {
      return /^(head|skull|shavedScalp)$/;
    }
    case 'borkBrim': {
      return /^borkCrown$/;
    }
    case 'forearms': {
      return /^(forearmSleeve|kaftanCuff)/;
    }
    case 'wristBands': {
      return /^wrist-band-/;
    }
    case 'fingers': {
      return /^finger-/;
    }
    case 'staff': {
      return /^staffShaft$/;
    }
    default: {
      return null;
    }
  }
}

function meshesForPart(root, part) {
  var pattern = partMeshPattern(part);
  var matches = [];
  if (!pattern) return matches;
  root.traverse(function (object) {
    if (object.isMesh && pattern.test(object.name || '')) matches.push(object);
  });
  return matches;
}

function contactNeighbours(receiverMeshes, neighbourMeshes) {
  var receivers = new Set(receiverMeshes);
  return neighbourMeshes.filter(function (mesh) {
    return !receivers.has(mesh);
  });
}

// The glossy eye finish, shared by the sclera and the iris disc.
var EYE_CLEARCOAT = 1;
var EYE_CLEARCOAT_ROUGHNESS = 0.03;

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

// ---- Resting idle ----
// One 20 s cycle in step with the turntable: the breath every 4 s, the look every
// 20 s, and the staff rock every 10 s. Pure arithmetic only, so a bare node:vm
// evaluation drives it without THREE or a document, and it allocates nothing.

var IDLE_TWO_PI = Math.PI * 2;
var IDLE_BREATH_PERIOD = 4;
var IDLE_LOOK_PERIOD = 20;
var IDLE_STAFF_PERIOD = 10;
var IDLE_LOOK_LIMIT = (25 * Math.PI) / 180;
var IDLE_EYE_LIMIT = (10 * Math.PI) / 180;
var IDLE_EYE_LEAD = 0.2;
// The left arm rests almost straight, so its elbow angle changes about 40 rad per
// metre of shoulder-to-grip distance; this tilt keeps every arm offset under 3°.
var IDLE_STAFF_ROCK = (0.05 * Math.PI) / 180;
var IDLE_REACH_MARGIN = 0.001;
var IDLE_CHEST_WIDTH = 0.01;
var IDLE_CHEST_DEPTH = 0.015;
var IDLE_LIFT = 0.003;
var IDLE_REST_LIFT = IDLE_LIFT * 0.5;
var IDLE_ELBOW = [0, 0, 0];

function idleModulo(value, period) {
  return value - Math.floor(value / period) * period;
}

function idleClamp(value, minimum, maximum) {
  return Math.min(Math.max(value, minimum), maximum);
}

function idleRamp(value, start, duration, from, to) {
  var phase = idleClamp((value - start) / duration, 0, 1);
  return from + (to - from) * (0.5 - 0.5 * Math.cos(Math.PI * phase));
}

// The look curve: centre, left hold, centre, right hold, centre over 20 s.
function idleLook(seconds) {
  var t = idleModulo(seconds, IDLE_LOOK_PERIOD);
  if (t < 2) return 0;
  if (t < 3.5) return idleRamp(t, 2, 1.5, 0, IDLE_LOOK_LIMIT);
  if (t < 5.5) return IDLE_LOOK_LIMIT;
  if (t < 7) return idleRamp(t, 5.5, 1.5, IDLE_LOOK_LIMIT, 0);
  if (t < 10) return 0;
  if (t < 11.5) return idleRamp(t, 10, 1.5, 0, -IDLE_LOOK_LIMIT);
  if (t < 13.5) return -IDLE_LOOK_LIMIT;
  if (t < 15) return idleRamp(t, 13.5, 1.5, -IDLE_LOOK_LIMIT, 0);
  return 0;
}

// Solves one arm for the lifted shoulder and the tilted staff, writing the elbow
// point into out and the solved reach into out.reach, and returning the interior
// elbow angle. A given angle replaces the reach the shoulder-grip distance implies.
function idleSolveArm(rig, shoulder, grip, pole, lift, tilt, out, angle) {
  var upperArm = rig.upperArm;
  var forearm = rig.forearm;
  var shoulderY = shoulder[1] + lift;
  var gripY = grip[1] * Math.cos(tilt);
  var gripZ = grip[2] + grip[1] * Math.sin(tilt);
  var reachX = grip[0] - shoulder[0];
  var reachY = gripY - shoulderY;
  var reachZ = gripZ - shoulder[2];
  var distance = Math.hypot(reachX, reachY, reachZ);
  var reach = angle === undefined
    ? idleClamp(distance, Math.abs(upperArm - forearm) + IDLE_REACH_MARGIN, upperArm + forearm - IDLE_REACH_MARGIN)
    : Math.sqrt(upperArm * upperArm + forearm * forearm - 2 * upperArm * forearm * Math.cos(angle));
  var along = (upperArm * upperArm - forearm * forearm + reach * reach) / (2 * reach);
  var height = Math.sqrt(Math.max(0, upperArm * upperArm - along * along));
  var axisX = reachX / distance;
  var axisY = reachY / distance;
  var axisZ = reachZ / distance;
  var poleAlong = pole[0] * axisX + pole[1] * axisY + pole[2] * axisZ;
  var perpendicularX = pole[0] - axisX * poleAlong;
  var perpendicularY = pole[1] - axisY * poleAlong;
  var perpendicularZ = pole[2] - axisZ * poleAlong;
  var perpendicularLength = Math.hypot(perpendicularX, perpendicularY, perpendicularZ);
  out[0] = shoulder[0] + axisX * along + (perpendicularX / perpendicularLength) * height;
  out[1] = shoulderY + axisY * along + (perpendicularY / perpendicularLength) * height;
  out[2] = shoulder[2] + axisZ * along + (perpendicularZ / perpendicularLength) * height;
  out.reach = reach;
  return Math.acos(idleClamp((upperArm * upperArm + forearm * forearm - reach * reach) / (2 * upperArm * forearm), -1, 1));
}

// Writes one arm's angular offsets from its rest solve.
function idleArmOffsets(rig, side, lift, tilt, out) {
  var left = side === 'Left';
  var shoulder = left ? rig.shoulderLeft : rig.shoulderRight;
  var grip = left ? rig.gripLeft : rig.gripRight;
  var pole = left ? rig.elbowPoleLeft : rig.elbowPoleRight;
  var restElbow = left ? rig.elbowLeft : rig.elbowRight;
  var restAngle = left ? rig.elbowAngleLeft : rig.elbowAngleRight;
  var angle = idleSolveArm(rig, shoulder, grip, pole, lift, tilt, IDLE_ELBOW);
  var upperX = IDLE_ELBOW[0] - shoulder[0];
  var upperY = IDLE_ELBOW[1] - (shoulder[1] + lift);
  var upperZ = IDLE_ELBOW[2] - shoulder[2];
  var restX = restElbow[0] - shoulder[0];
  var restY = restElbow[1] - (shoulder[1] + IDLE_REST_LIFT);
  var restZ = restElbow[2] - shoulder[2];
  var crossX = restY * upperZ - restZ * upperY;
  var crossY = restZ * upperX - restX * upperZ;
  var crossZ = restX * upperY - restY * upperX;
  var swing = Math.atan2(Math.hypot(crossX, crossY, crossZ), restX * upperX + restY * upperY + restZ * upperZ);
  if (left) {
    out.shoulderOffsetLeft = swing;
    out.elbowOffsetLeft = angle - restAngle;
  } else {
    out.shoulderOffsetRight = swing;
    out.elbowOffsetRight = angle - restAngle;
  }
}

// The rest solve is the t = 0 pose: mid-breath, shoulder lifted, staff vertical.
ARM_RIG.elbowLeft = [0, 0, 0];
ARM_RIG.elbowRight = [0, 0, 0];
ARM_RIG.elbowAngleLeft = idleSolveArm(ARM_RIG, ARM_RIG.shoulderLeft, ARM_RIG.gripLeft, ARM_RIG.elbowPoleLeft, IDLE_REST_LIFT, 0, ARM_RIG.elbowLeft);
ARM_RIG.elbowAngleRight = idleSolveArm(ARM_RIG, ARM_RIG.shoulderRight, ARM_RIG.gripRight, ARM_RIG.elbowPoleRight, IDLE_REST_LIFT, 0, ARM_RIG.elbowRight);

// Writes every idle field into out and returns it. Each field is a number, so
// out's shape never changes after startup.
function idlePose(seconds, out) {
  var breath = 0.5 + 0.5 * Math.sin((IDLE_TWO_PI * idleModulo(seconds, IDLE_BREATH_PERIOD)) / IDLE_BREATH_PERIOD);
  out.chestWidth = 1 + IDLE_CHEST_WIDTH * breath;
  out.chestDepth = 1 + IDLE_CHEST_DEPTH * breath;
  out.lift = IDLE_LIFT * breath;
  var look = idleLook(seconds);
  out.neckYaw = look * 0.4;
  out.headYaw = look * 0.6;
  out.eyeYaw = idleClamp(idleLook(seconds + IDLE_EYE_LEAD) - look, -IDLE_EYE_LIMIT, IDLE_EYE_LIMIT);
  out.staffTilt = IDLE_STAFF_ROCK * Math.sin((IDLE_TWO_PI * idleModulo(seconds, IDLE_STAFF_PERIOD)) / IDLE_STAFF_PERIOD);
  idleArmOffsets(ARM_RIG, 'Left', out.lift, out.staffTilt, out);
  idleArmOffsets(ARM_RIG, 'Right', out.lift, out.staffTilt, out);
  return out;
}

// The staff-tilt margin: the idle rocks the staff by at most 0.05 degrees, and
// the frame keeps 5 cm of headroom around every measured axis.
var FRAME_MARGIN = 0.05;

// The breeze's reach past the rest cloth: travelling ripples top out at 6 cm
// and the clearance pass holds 3 cm off the keep-out capsules, both pinned by
// scripts/demo-janus.test.mjs.
var BANNER_SWEEP_MARGIN = 0.06 + BANNER_CLEARANCE;

// One measured pass over the assembled figure, before any turntable turn.
// figureBox is the figure's own bounds plus the frame margin, and sizes the
// studio lights. frameBox squares it horizontally around the body axis, adding
// the banner's sweep margin, so no turntable angle can crop the breezed cloth.
// The cloth's vertical span stays inside the figure's own bounds - its hoist
// column is pinned at the top and the clearance pass clamps it off the floor -
// so the sweep adds nothing vertically.
function computeFrameBoxes(THREE, figureRoot) {
  figureRoot.updateWorldMatrix(true, true);
  var figureBox = new THREE.Box3().setFromObject(figureRoot).expandByScalar(FRAME_MARGIN);
  var frameBox = figureBox.clone();
  var radius = 0;
  for (var x of [figureBox.min.x, figureBox.max.x]) {
    for (var z of [figureBox.min.z, figureBox.max.z]) radius = Math.max(radius, Math.hypot(x, z));
  }
  radius += BANNER_SWEEP_MARGIN;
  frameBox.min.x = -radius;
  frameBox.max.x = radius;
  frameBox.min.z = -radius;
  frameBox.max.z = radius;
  return { frame: frameBox, figure: figureBox };
}

// The authoring still views: each named view turns the figure from the front by
// these degrees, in the turntable's own sign, so positive turns the figure's
// front toward the viewer's right and `?view=right` and `?view=front&yaw=90` are
// the same frame.
var VIEW_YAW = {
  front: 0,
  right: 90,
  back: 180,
  'south-east': 45,
  'south-west': -45,
};
var AUTHORING_YAW_LIMIT = 180;

// Reads ?view= and &yaw= once. A missing, empty, or unknown view keeps the
// turntable; a named still view takes an integer yaw override, clamped to the
// limit, and ignores anything that is not an integer literal. Outside a still
// view yaw is never read.
function parseAuthoringView(params) {
  var view = params.get('view');
  if (view === 'swatches') return { mode: 'swatches' };
  if (!view || !Object.hasOwn(VIEW_YAW, view)) return { mode: 'turntable' };
  var yaw = VIEW_YAW[view];
  var override = params.get('yaw');
  if (override !== null && /^-?\d+$/.test(override)) {
    yaw = Math.max(-AUTHORING_YAW_LIMIT, Math.min(AUTHORING_YAW_LIMIT, Number(override)));
  }
  return { mode: 'still', yaw: yaw };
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

  function createCanvas(size) {
    var canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    return canvas;
  }

  // One texture's shared settings: sRGB only for colour maps, mipmapped linear
  // filtering, repeat wrapping at the zone's tile repeat, and the renderer's
  // anisotropy capped at 8.
  function configureTexture(THREE, texture, srgb, repeat, maxAnisotropy) {
    if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = Math.min(maxAnisotropy, 8);
    if (repeat) texture.repeat.set(repeat, repeat);
    return texture;
  }

  // One zone's map set from a single height field: colour, roughness, and normal
  // agree because they are all derived from the same seeded field. The field is
  // sampled at half the map's resolution and each sample fills a 2x2 pixel block,
  // so the maps keep their full 512-1024 pixel size while the per-pixel maths
  // stays cheap; pixels are packed one 32-bit write at a time. Plain canvases:
  // the Three.js textures are wrapped around them by createZoneTextures.
  function createZoneMaps(descriptor) {
    var size = descriptor.mapSize;
    var resolution = size / 2;
    var field = seededHeightField(resolution, descriptor.seed, descriptor.pattern);
    var normals = heightToNormal(field, resolution);
    var anchor = hexChannels(descriptor.base);
    var patina = descriptor.pattern === 'patina';
    var flecked = descriptor.pattern === 'strands' || descriptor.pattern === 'stubble';
    var weathered = descriptor.pattern === 'weathered';
    var ringed = descriptor.pattern === 'rings';
    var colourCanvas = createCanvas(size);
    var colourContext = colourCanvas.getContext('2d');
    var colourImage = colourContext.createImageData(size, size);
    var colourPixels = new Uint32Array(colourImage.data.buffer, colourImage.data.byteOffset, colourImage.data.byteLength / 4);
    var roughnessCanvas = createCanvas(size);
    var roughnessContext = roughnessCanvas.getContext('2d');
    var roughnessImage = roughnessContext.createImageData(size, size);
    var roughnessPixels = new Uint32Array(roughnessImage.data.buffer, roughnessImage.data.byteOffset, roughnessImage.data.byteLength / 4);
    var normalCanvas = createCanvas(size);
    var normalContext = normalCanvas.getContext('2d');
    var normalImage = normalContext.createImageData(size, size);
    var normalPixels = new Uint32Array(normalImage.data.buffer, normalImage.data.byteOffset, normalImage.data.byteLength / 4);
    for (var y = 0; y < resolution; y += 1) {
      var row = y * resolution;
      for (var x = 0; x < resolution; x += 1) {
        var index = row + x;
        var height = field[index];
        var shade = 0.82 + 0.36 * height;
        var red = anchor[0] * shade;
        var green = anchor[1] * shade;
        var blue = anchor[2] * shade;
        if (patina) {
          var tarnish = 0.85 + 0.2 * height;
          red = red * tarnish + 18 * height;
          green = green * tarnish + 12 * height;
          blue *= tarnish;
        } else if (flecked) {
          var fleck = height > 0.72 ? (height - 0.72) * 260 : 0;
          red += fleck;
          green += fleck;
          blue += fleck;
        } else if (weathered) {
          red *= 0.96 + 0.08 * height;
          green *= 0.94 + 0.1 * height;
        } else if (ringed) {
          blue *= 0.9 + 0.2 * height;
        }
        var colour =
          (255 << 24) | (Math.trunc(Math.min(255, blue)) << 16) | (Math.trunc(Math.min(255, green)) << 8) | Math.trunc(Math.min(255, red));
        var roughness = Math.trunc(Math.max(0.04, Math.min(1, descriptor.roughness + (height - 0.5) * 0.2)) * 255) & 255;
        var roughnessPixel = (255 << 24) | (roughness << 16) | (roughness << 8) | roughness;
        var normalPixel =
          (255 << 24) |
          (Math.trunc(normals[index * 3 + 2] * 255) << 16) |
          (Math.trunc(normals[index * 3 + 1] * 255) << 8) |
          Math.trunc(normals[index * 3] * 255);
        for (var blockY = 0; blockY < 2; blockY += 1) {
          var target = (y * 2 + blockY) * size + x * 2;
          colourPixels[target] = colour;
          colourPixels[target + 1] = colour;
          roughnessPixels[target] = roughnessPixel;
          roughnessPixels[target + 1] = roughnessPixel;
          normalPixels[target] = normalPixel;
          normalPixels[target + 1] = normalPixel;
        }
      }
    }
    colourContext.putImageData(colourImage, 0, 0);
    roughnessContext.putImageData(roughnessImage, 0, 0);
    normalContext.putImageData(normalImage, 0, 0);
    return { color: colourCanvas, roughness: roughnessCanvas, normal: normalCanvas, tileCm: descriptor.tileCm };
  }

  // Fills MATERIAL_TEXTURES once: every zone's canvases plus its real-world tile
  // size, with a shared zone pointing at the maps its source zone generated.
  function createMaterialTextures() {
    for (var zone of Object.keys(MATERIAL_ZONES)) {
      if (Object.hasOwn(SHARED_ZONE_MAPS, zone)) continue;
      MATERIAL_TEXTURES[zone] = createZoneMaps(MATERIAL_ZONES[zone]);
    }
    for (var sharedZone of Object.keys(SHARED_ZONE_MAPS)) {
      MATERIAL_TEXTURES[sharedZone] = MATERIAL_TEXTURES[SHARED_ZONE_MAPS[sharedZone]];
    }
  }

  // One zone's Three.js textures from the shared canvases: sRGB only for the
  // colour map, repeat wrapping at the zone's tile repeat, and the renderer's
  // anisotropy capped at 8.
  function createZoneTextures(THREE, canvases, descriptor, maxAnisotropy) {
    return {
      map: configureTexture(THREE, new THREE.CanvasTexture(canvases.color), true, descriptor.repeat, maxAnisotropy),
      roughnessMap: configureTexture(THREE, new THREE.CanvasTexture(canvases.roughness), false, descriptor.repeat, maxAnisotropy),
      normalMap: configureTexture(THREE, new THREE.CanvasTexture(canvases.normal), false, descriptor.repeat, maxAnisotropy),
    };
  }

  // One material per zone, shared by every mesh in it. The map carries the
  // anchor, so the base colour stays white; the descriptor's response values
  // carry sheen, clearcoat, metalness, and vertex-colour participation.
  function createZoneMaterial(THREE, zone, descriptor, maps) {
    var parameters = {
      color: 0xff_ff_ff,
      map: maps.map,
      roughnessMap: maps.roughnessMap,
      normalMap: maps.normalMap,
      normalScale: new THREE.Vector2(descriptor.normalScale, descriptor.normalScale),
      metalness: descriptor.metalness || 0,
      roughness: 1,
      vertexColors: !!descriptor.vertexColors,
    };
    var material;
    if (descriptor.sheen || descriptor.clearcoat) {
      parameters.sheen = descriptor.sheen || 0;
      parameters.sheenRoughness = descriptor.sheenRoughness === undefined ? 0.8 : descriptor.sheenRoughness;
      parameters.sheenColor = new THREE.Color('#fff4e0');
      parameters.clearcoat = descriptor.clearcoat || 0;
      parameters.clearcoatRoughness = descriptor.clearcoatRoughness || 0.5;
      material = new THREE.MeshPhysicalMaterial(parameters);
    } else {
      material = new THREE.MeshStandardMaterial(parameters);
    }
    material.name = zone;
    return material;
  }

  // The 512-pixel iris disc: warm brown radial fibres alternating lighter and
  // darker, with a darker limbal ring in the outer 8% of the radius. The pupil is
  // left to the geometry cap that covers the centre.
  function createIrisCanvas() {
    var size = 512;
    var canvas = createCanvas(size);
    var context = canvas.getContext('2d');
    var centre = size / 2;
    context.fillStyle = '#3a2415';
    context.fillRect(0, 0, size, size);
    var random = seededRandom(0x1_12_15);
    var shades = ['#7a5326', '#4a2c14', '#a97b3a'];
    for (var fibre = 0; fibre < 240; fibre += 1) {
      var angle = (fibre / 240) * Math.PI * 2 + random() * 0.02;
      var inner = size * (0.18 + 0.02 * random());
      var outer = size * (0.44 + 0.02 * random());
      context.strokeStyle = shades[fibre % shades.length];
      context.lineWidth = 1 + 2 * random();
      context.save();
      context.translate(centre, centre);
      context.rotate(angle);
      context.fillStyle = shades[fibre % shades.length];
      context.fillRect(inner, 0, outer - inner, 1 + 2 * random());
      context.restore();
    }
    context.strokeStyle = '#1d1208';
    context.lineWidth = size * 0.02;
    context.beginPath();
    context.arc(centre, centre, size * 0.47, 0, Math.PI * 2);
    context.stroke();
    return canvas;
  }

  function createIrisMaterial(THREE, maxAnisotropy) {
    var texture = configureTexture(THREE, new THREE.CanvasTexture(createIrisCanvas()), true, 1, maxAnisotropy);
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    var material = new THREE.MeshPhysicalMaterial({
      map: texture,
      metalness: 0,
      roughness: 0.12,
      clearcoat: EYE_CLEARCOAT,
      clearcoatRoughness: EYE_CLEARCOAT_ROUGHNESS,
    });
    material.name = 'eye-iris';
    return material;
  }

  // The lining: the wool maps, a darker desaturated green, matte, and back faces
  // only, so it is what the camera sees through the outer cloth's openings.
  function createLiningMaterial(THREE, maps) {
    var anchor = new THREE.Color('#1d4424');
    var hsl = anchor.getHSL({});
    anchor.setHSL(hsl.h, hsl.s * 0.7, hsl.l * 0.6);
    var material = new THREE.MeshStandardMaterial({
      color: anchor,
      map: maps.map,
      roughnessMap: maps.roughnessMap,
      normalMap: maps.normalMap,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughness: 0.95,
      metalness: 0,
      side: THREE.BackSide,
      vertexColors: true,
    });
    material.name = 'lining';
    return material;
  }

  function createMaterialSet(THREE, maxAnisotropy) {
    createMaterialTextures();
    var materials = {};
    var zoneMaps = {};
    for (var zone of Object.keys(MATERIAL_ZONES)) {
      if (Object.hasOwn(SHARED_ZONE_MAPS, zone)) continue;
      zoneMaps[zone] = createZoneTextures(THREE, MATERIAL_TEXTURES[zone], MATERIAL_ZONES[zone], maxAnisotropy);
    }
    for (var sharedZone of Object.keys(SHARED_ZONE_MAPS)) {
      zoneMaps[sharedZone] = zoneMaps[SHARED_ZONE_MAPS[sharedZone]];
    }
    for (var zoneName of Object.keys(MATERIAL_ZONES)) {
      materials[zoneName] = createZoneMaterial(THREE, zoneName, MATERIAL_ZONES[zoneName], zoneMaps[zoneName]);
    }
    materials.lining = createLiningMaterial(THREE, zoneMaps.lining);
    materials.darkInset = new THREE.MeshStandardMaterial({ color: 0x0d_1a_0f, roughness: 0.92, metalness: 0 });
    materials.darkInset.name = 'dark-inset';
    materials['eye-sclera'] = materials.eye;
    materials['eye-iris'] = createIrisMaterial(THREE, maxAnisotropy);
    materials['eye-pupil'] = new THREE.MeshPhysicalMaterial({ color: 0x10_0c_0a, roughness: 0.2, metalness: 0 });
    materials.nail = materials.skin;
    materials['skin-scar'] = materials.skin;
    materials['skin-burn'] = materials.skin;
    return materials;
  }

  function loftMesh(THREE, materials, zone, options) {
    var mesh = new THREE.Mesh(loftGeometry(options), materials[zone]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  function curveThrough(THREE, points, closed) {
    var vectors = [];
    for (var point of points) vectors.push(new THREE.Vector3(point[0], point[1], point[2]));
    return new THREE.CatmullRomCurve3(vectors, !!closed, 'catmullrom', 0.5);
  }

  // Turned solid from one (radius, height) profile; a profile whose ends meet
  // closes the volume, so no side is open.
  function latheMesh(THREE, materials, zone, profile, segments, name) {
    var points = [];
    for (var pair of profile) points.push(new THREE.Vector2(pair[0], pair[1]));
    var mesh = new THREE.Mesh(new THREE.LatheGeometry(points, segments), materials[zone]);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  // One closed or open tube swept along a Catmull-Rom curve through points.
  function tubeMesh(THREE, materials, zone, points, radius, segments, name, closed) {
    var curve = curveThrough(THREE, points, closed);
    var mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, segments, radius, 8, !!closed), materials[zone]);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  // Beveled solid extruded from a 2D outline, so a panel has real depth and a
  // finished edge on both faces.
  function extrudeMesh(THREE, materials, zone, outline, depth, bevel, name) {
    var shape = new THREE.Shape();
    shape.moveTo(outline[0][0], outline[0][1]);
    for (var index = 1; index < outline.length; index += 1) shape.lineTo(outline[index][0], outline[index][1]);
    shape.closePath();
    var geometry = new THREE.ExtrudeGeometry(shape, {
      depth: depth,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      curveSegments: 12,
    });
    var mesh = new THREE.Mesh(geometry, materials[zone]);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  // One point of a lofted surface at parametric height t and section angle,
  // using the same superellipse, fold, and Frenet-frame math as loftGeometry.
  // Trim bands and cords sample it to lie exactly on the cloth they decorate.
  function loftSurface(options) {
    var spine = options.spine;
    var segments = options.segments || Math.max(2, Math.ceil(spine.getLength() / 0.02));
    var exponent = options.exponent || 2;
    var superellipse = 2 / exponent;
    var frames = spine.computeFrenetFrames(segments, false);
    return function (t, angle) {
      var clamped = Math.min(Math.max(t, 0), 1);
      var index = Math.min(Math.floor(clamped * segments), segments);
      var point = spine.getPointAt(clamped);
      var normal = frames.normals[index];
      var binormal = frames.binormals[index];
      var cosine = Math.cos(angle);
      var sine = Math.sin(angle);
      var shapeX = Math.sign(cosine) * Math.pow(Math.abs(cosine), superellipse);
      var shapeZ = Math.sign(sine) * Math.pow(Math.abs(sine), superellipse);
      var ridge = options.fold ? options.fold(clamped, angle) : 1;
      var width = options.halfWidth(clamped) * ridge;
      var depth = options.halfDepth(clamped) * ridge;
      return {
        x: point.x + normal.x * shapeX * width + binormal.x * shapeZ * depth,
        y: point.y + normal.y * shapeX * width + binormal.y * shapeZ * depth,
        z: point.z + normal.z * shapeX * width + binormal.z * shapeZ * depth,
      };
    };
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
        map: source.map,
        roughnessMap: source.roughnessMap,
        normalMap: source.normalMap,
        normalScale: source.normalScale ? source.normalScale.clone() : new THREE.Vector2(0.5, 0.5),
        vertexColors: true,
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

    // The shaved scalp is the sides and back of the skull, lowest at the nape
    // and rising to the temples, kept clear of the face so the jaw and cheeks
    // stay bare. Angles are figure-space: 0 is +x, pi/2 the face, -pi/2 the nape.
    var SCALP_REACH = 2.2;
    function shavedScalp(t, worldAngle) {
      var fromNape = Math.atan2(Math.sin(worldAngle + Math.PI / 2), Math.cos(worldAngle + Math.PI / 2));
      if (Math.abs(fromNape) > SCALP_REACH) return false;
      return t >= 0.4 + 0.2 * Math.abs(Math.sin(fromNape));
    }

    var headSpine = curveThrough(THREE, [
      [0, yAt(0), 0.004],
      [0, yAt(0.3), 0.006],
      [0, yAt(0.55), 0.005],
      [0, yAt(0.8), -0.002],
      [0, yAt(1), -0.006],
    ]);
    var headParts = splitLoftBand(THREE, loftGeometry({
      spine: headSpine,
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
    }), { spine: headSpine, radialSegments: 48, spineSegments: 48 }, shavedScalp);
    var head = new THREE.Mesh(headParts.rest, materials.skin);
    head.name = 'head';
    head.castShadow = true;
    head.receiveShadow = true;
    headPivot.add(head);
    var scalp = new THREE.Mesh(headParts.band, materials.stubble);
    scalp.name = 'shavedScalp';
    scalp.castShadow = true;
    scalp.receiveShadow = true;
    headPivot.add(scalp);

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
      var nostril = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 10, 8), materials.darkInset);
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
    var mouthLine = loftMesh(THREE, materials, 'darkInset', {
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
    upperSleeve.name = 'upperSleeve-' + side;
    shoulderPivot.add(upperSleeve);

    var forearmSleeve = loftMesh(THREE, materials, 'wool-green', {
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
    forearmSleeve.name = 'forearmSleeve' + side;
    elbowPivot.add(forearmSleeve);

    buildHand(THREE, materials, handPivot, side, grip, elbow, shoulderPivot, elbowPivot);

    return { shoulderPivot: shoulderPivot, elbowPivot: elbowPivot, handPivot: handPivot, elbow: elbow };
  }

  // Yusuf's headdress: a tall white felt börk turned as one closed lathe profile
  // with a rolled brim and fold rings, vertical panel-seam cords, and a gold braid
  // band at the brim. The profile's taper follows the baked bork rows, stretched
  // from the brow line to the borkCrown landmark so the brim clears the brow.
  function buildBork(THREE, materials, headPivot) {
    var bork = new THREE.Group();
    bork.name = 'bork';
    headPivot.add(bork);

    var brimY = 0.18;
    var crownY = FIGURE_LANDMARKS.borkCrown - FIGURE_LANDMARKS.chin;
    var brimRadius = 0.138;
    var innerRadius = 0.1;
    var rows = REFERENCE_PROFILES.parts.bork;
    function crownRadius(fraction) {
      var scaled = Math.min(Math.max(fraction, 0), 1) * (rows.length - 1);
      var lower = Math.min(Math.floor(scaled), rows.length - 2);
      var mix = scaled - lower;
      return rows[lower].halfWidth + (rows[lower + 1].halfWidth - rows[lower].halfWidth) * mix;
    }
    var wallSpan = crownY - brimY - 0.02;
    function wallY(fraction) {
      return brimY + 0.018 + wallSpan * fraction;
    }

    // Closed cross-section: under the brim, around its rolled edge, up the crown,
    // over the rounded top, and back down the hollow interior to the brim.
    var profile = [
      [innerRadius, brimY],
      [brimRadius * 0.75, brimY - 0.004],
      [brimRadius, brimY + 0.001],
      [brimRadius + 0.006, brimY + 0.011],
      [brimRadius - 0.002, brimY + 0.021],
    ];
    for (var outerStep = 0; outerStep <= 10; outerStep += 1) {
      var outerFraction = outerStep / 10;
      profile.push([crownRadius(outerFraction) + 0.0025 * Math.sin(outerFraction * Math.PI * 6), wallY(outerFraction)]);
    }
    profile.push([crownRadius(1) * 0.55, crownY + 0.004], [0, crownY + 0.012]);
    for (var innerStep = 10; innerStep >= 0; innerStep -= 1) {
      var innerFraction = innerStep / 10;
      profile.push([Math.max(0.088, crownRadius(innerFraction) - 0.02), wallY(innerFraction)]);
    }
    profile.push([innerRadius, brimY + 0.016], [innerRadius, brimY]);
    var crown = latheMesh(THREE, materials, 'felt', profile, 48, 'borkCrown');
    bork.add(crown);

    var seams = new THREE.Group();
    seams.name = 'borkSeams';
    bork.add(seams);
    for (var seamIndex = 0; seamIndex < 6; seamIndex += 1) {
      var azimuth = (seamIndex / 6) * Math.PI * 2;
      var seamPoints = [];
      for (var seamStep = 0; seamStep <= 8; seamStep += 1) {
        var seamFraction = seamStep / 8;
        var radius = crownRadius(seamFraction) + 0.003;
        seamPoints.push([Math.cos(azimuth) * radius, wallY(seamFraction), Math.sin(azimuth) * radius]);
      }
      seams.add(tubeMesh(THREE, materials, 'felt', seamPoints, 0.0015, 24, 'borkSeam-' + seamIndex, false));
    }

    var braid = latheMesh(THREE, materials, 'brass', [
      [brimRadius - 0.012, brimY + 0.024],
      [brimRadius - 0.002, brimY + 0.027],
      [brimRadius + 0.001, brimY + 0.034],
      [brimRadius - 0.003, brimY + 0.041],
      [brimRadius - 0.013, brimY + 0.043],
      [brimRadius - 0.014, brimY + 0.033],
      [brimRadius - 0.012, brimY + 0.024],
    ], 48, 'borkBraid');
    bork.add(braid);
    return bork;
  }

  // The brass kaşıklık holder clipped to the brim's front centre: a banded collar
  // at its foot, an ornate extruded plate, a turned finial, and a shallow dent
  // pressed into the front of the body while its back stays closed and polished.
  function buildKasiklik(THREE, materials, bork) {
    var kasiklik = new THREE.Group();
    kasiklik.name = 'kasiklik';
    bork.add(kasiklik);
    var mountZ = 0.128;

    var body = latheMesh(THREE, materials, 'brass', [
      [0, 0.198],
      [0.017, 0.2],
      [0.019, 0.212],
      [0.016, 0.222],
      [0.02, 0.232],
      [0.022, 0.248],
      [0.018, 0.262],
      [0.021, 0.276],
      [0.017, 0.292],
      [0.014, 0.308],
      [0.015, 0.318],
      [0, 0.32],
    ], 20, 'kasiklikBody');
    body.position.z = mountZ;
    // The dent: a shallow inward press on the front face only, so the back
    // stays a closed, polished surface.
    var bodyPosition = body.geometry.getAttribute('position');
    for (var vertex = 0; vertex < bodyPosition.count; vertex += 1) {
      var x = bodyPosition.getX(vertex);
      var y = bodyPosition.getY(vertex);
      var z = bodyPosition.getZ(vertex);
      var radial = Math.hypot(x, z);
      if (radial === 0) continue;
      var front = Math.max(0, z / radial);
      var dent = Math.exp(-Math.pow((y - 0.26) / 0.022, 2)) * front * front;
      bodyPosition.setX(vertex, x * (1 - 0.3 * dent));
      bodyPosition.setZ(vertex, z * (1 - 0.3 * dent));
    }
    bodyPosition.needsUpdate = true;
    body.geometry.computeVertexNormals();
    kasiklik.add(body);

    for (var collarIndex = 0; collarIndex < 2; collarIndex += 1) {
      var collarRing = latheMesh(THREE, materials, 'brass', [
        [0.02, 0],
        [0.026, 0.002],
        [0.027, 0.005],
        [0.026, 0.008],
        [0.02, 0.01],
        [0.02, 0],
      ], 24, 'kasiklikCollar-' + collarIndex);
      collarRing.position.set(0, 0.202 + collarIndex * 0.012, mountZ);
      kasiklik.add(collarRing);
    }

    var ornament = extrudeMesh(THREE, materials, 'brass', [
      [0, 0.032],
      [0.013, 0.011],
      [0.009, -0.01],
      [0, -0.022],
      [-0.009, -0.01],
      [-0.013, 0.011],
    ], 0.004, 0.001, 'kasiklikOrnament');
    ornament.position.set(0, 0.262, mountZ + 0.019);
    kasiklik.add(ornament);

    var finial = latheMesh(THREE, materials, 'brass', [
      [0, 0.318],
      [0.013, 0.32],
      [0.015, 0.328],
      [0.01, 0.338],
      [0.006, 0.346],
      [0, 0.354],
    ], 24, 'kasiklikFinial');
    finial.position.z = mountZ;
    kasiklik.add(finial);
    return kasiklik;
  }

  // Faded red plume rising from the kaşıklık: one tapered quill, overlapping
  // tapered vanes all round (so the rear has feathers too), and thin double-sided
  // cards whose seeded masks carry the barb fringe. The card material keeps the
  // alpha-coverage contract: alphaToCoverage, alphaTest 0.5, no transparency.
  function buildPlume(THREE, materials, bork, createFringedCard) {
    var plume = new THREE.Group();
    plume.name = 'plume';
    bork.add(plume);
    var mountZ = 0.128;
    var baseY = 0.345;
    var tipY = FIGURE_LANDMARKS.plumeTip - FIGURE_LANDMARKS.chin;

    var quill = loftMesh(THREE, materials, 'plume', {
      spine: curveThrough(THREE, [
        [0, baseY, mountZ],
        [0, (baseY + tipY) / 2, mountZ + 0.006],
        [0, tipY, mountZ + 0.012],
      ]),
      radialSegments: 8,
      spineSegments: 20,
      exponent: 2,
      halfWidth: function (t) {
        return 0.0035 * (1 - 0.8 * t);
      },
      halfDepth: function (t) {
        return 0.0035 * (1 - 0.8 * t);
      },
    });
    quill.name = 'plumeQuill';
    plume.add(quill);

    var vanes = new THREE.Group();
    vanes.name = 'plumeVanes';
    plume.add(vanes);
    var random = seededRandom(77);
    for (var level = 0; level < 7; level += 1) {
      var fraction = 0.1 + level * 0.1;
      var levelY = baseY + (tipY - baseY) * fraction;
      for (var vaneIndex = 0; vaneIndex < 6; vaneIndex += 1) {
        var azimuth = (vaneIndex / 6) * Math.PI * 2 + level * 0.45;
        var outX = Math.cos(azimuth);
        var outZ = Math.sin(azimuth);
        var reach = 0.05 + 0.03 * (1 - fraction) + random() * 0.01;
        var lift = 0.05 + random() * 0.015;
        var vane = loftMesh(THREE, materials, 'plume', {
          spine: curveThrough(THREE, [
            [outX * 0.004, levelY, mountZ + outZ * 0.004],
            [outX * reach * 0.45, levelY + lift * 0.35, mountZ + outZ * reach * 0.45],
            [outX * reach, levelY + lift, mountZ + outZ * reach],
          ]),
          radialSegments: 8,
          spineSegments: 8,
          exponent: 2,
          halfWidth: function (t) {
            return 0.0012 + 0.0035 * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.8));
          },
          halfDepth: function (t) {
            return 0.004 + 0.012 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.85));
          },
          fold: foldRidges({ ridges: 5, amplitude: 0.18, envelope: function (t) {
            return t;
          } }),
        });
        vane.name = 'plumeVane-' + level + '-' + vaneIndex;
        vanes.add(vane);
      }
    }

    var cards = new THREE.Group();
    cards.name = 'plumeCards';
    plume.add(cards);
    for (var cardIndex = 0; cardIndex < 4; cardIndex += 1) {
      var cardFraction = 0.2 + cardIndex * 0.17;
      var cardY = baseY + (tipY - baseY) * cardFraction;
      var cardWidth = 0.045 - cardIndex * 0.006;
      var cardHeight = 0.11 - cardIndex * 0.012;
      for (var cardSide of [1, -1]) {
        var card = createFringedCard(700 + cardIndex * 2 + (cardSide > 0 ? 0 : 1), cardWidth, cardHeight, 'plume');
        card.material.name = 'plumeCardMaterial';
        card.material.alphaTest = 0.5;
        card.material.alphaToCoverage = true;
        card.position.set(cardSide * 0.012, cardY, mountZ + cardSide * 0.016);
        orientCard(
          THREE,
          card,
          new THREE.Vector3(cardSide * 0.25, 1, 0),
          new THREE.Vector3(cardSide * 0.35, 0.15, cardSide),
          cardSide * 0.3,
        );
        cards.add(card);
      }
    }
    return plume;
  }

  // The kaftan's trim over the foundation cloth: a standing collar and three
  // frogging rows on the chest, folded cuffs on the forearms, a gold hem trim
  // running all the way around the hem (front and back, ending at the vent),
  // and the cords along the front parting. The registry keeps each named piece
  // together even though the pieces hang from different pivots.
  function buildKaftanDetails(THREE, materials, options) {
    var kaftanDetails = {};

    var outer = 0.108;
    var inner = 0.09;
    var gap = 0.3;
    var start = -Math.PI / 2 + gap;
    var end = Math.PI * 1.5 - gap;
    var collarOutline = [];
    for (var step = 0; step <= 20; step += 1) {
      var angle = start + (end - start) * (step / 20);
      collarOutline.push([Math.cos(angle) * outer, Math.sin(angle) * outer]);
    }
    for (var back = 20; back >= 0; back -= 1) {
      var innerAngle = start + (end - start) * (back / 20);
      collarOutline.push([Math.cos(innerAngle) * inner, Math.sin(innerAngle) * inner]);
    }
    var collar = extrudeMesh(THREE, materials, 'wool-green', collarOutline, 0.04, 0.004, 'kaftanCollar');
    collar.rotation.x = -Math.PI / 2;
    collar.position.set(0, FIGURE_LANDMARKS.shoulder - 0.005 - options.chestGroup.position.y, 0.006);
    options.chestGroup.add(collar);
    kaftanDetails.collar = collar;

    var cuffProfile = [
      [0.052, 0.024],
      [0.062, 0.022],
      [0.07, 0.012],
      [0.072, 0],
      [0.068, -0.012],
      [0.06, -0.022],
      [0.052, -0.02],
      [0.05, -0.006],
      [0.05, 0.01],
      [0.052, 0.024],
    ];
    kaftanDetails.cuffs = [];
    for (var side of ['Left', 'Right']) {
      var pivot = side === 'Left' ? options.elbowPivotLeft : options.elbowPivotRight;
      var cuff = latheMesh(THREE, materials, 'wool-green', cuffProfile, 24, 'kaftanCuff' + side);
      cuff.position.y = -ARM_RIG.forearm * 0.55;
      pivot.add(cuff);
      kaftanDetails.cuffs.push(cuff);
    }

    var frogging = new THREE.Group();
    frogging.name = 'kaftanFrogging';
    options.chestGroup.add(frogging);
    var rowIndex = 0;
    for (var rowT of [0.28, 0.44, 0.6]) {
      var cordPoints = [];
      for (var cordStep = 0; cordStep <= 10; cordStep += 1) {
        var x = -0.1 + 0.2 * (cordStep / 10);
        var front = options.bodiceFrontAt(rowT, x);
        cordPoints.push([x, front.y, front.z + 0.004]);
      }
      frogging.add(tubeMesh(THREE, materials, 'brass', cordPoints, 0.0035, 24, 'froggingCord-' + rowIndex, false));
      for (var buttonX of [-0.085, 0, 0.085]) {
        var buttonFront = options.bodiceFrontAt(rowT, buttonX);
        var button = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.007, 0.012, 10), materials.brass);
        button.rotation.x = Math.PI / 2;
        button.position.set(buttonX, buttonFront.y, buttonFront.z + 0.008);
        button.name = 'froggingButton-' + rowIndex + '-' + Math.round((buttonX + 0.1) * 1000);
        button.castShadow = true;
        frogging.add(button);
      }
      rowIndex += 1;
    }
    kaftanDetails.frogging = frogging;

    // The hem trim: two flat bands lying just proud of the skirt, from the front
    // parting around each side to the vent, so the back is trimmed as well.
    var hemTrim = new THREE.Group();
    hemTrim.name = 'hemTrim';
    options.pelvisGroup.add(hemTrim);
    var hemFront = Math.PI * 1.5;
    var hemVent = Math.PI / 2;
    var gapFront = 0.3;
    var gapVent = 0.18;
    for (var hemSide of [1, -1]) {
      var trimPoints = [];
      var trimStart = hemSide > 0 ? hemFront + gapFront : hemVent + gapVent;
      var trimEnd = hemSide > 0 ? hemVent - gapVent + Math.PI * 2 : hemFront - gapFront;
      for (var trimStep = 0; trimStep <= 36; trimStep += 1) {
        var trimAngle = trimStart + (trimEnd - trimStart) * (trimStep / 36);
        var surface = options.skirtPointAt(0.975, trimAngle);
        var radial = Math.hypot(surface.x, surface.z) || 1;
        trimPoints.push([
          surface.x + (surface.x / radial) * 0.002,
          surface.y,
          surface.z + (surface.z / radial) * 0.002,
        ]);
      }
      var trim = loftMesh(THREE, materials, 'brass', {
        spine: curveThrough(THREE, trimPoints),
        spineSegments: 72,
        radialSegments: 8,
        exponent: 4,
        halfWidth: function () {
          return 0.004;
        },
        halfDepth: function () {
          return 0.011;
        },
      });
      trim.name = hemSide > 0 ? 'hemTrimRight' : 'hemTrimLeft';
      hemTrim.add(trim);
    }
    kaftanDetails.hemTrim = hemTrim;

    for (var partingSide of [1, -1]) {
      var partingPoints = [];
      var partingAngle = hemFront + partingSide * gapFront;
      for (var partingStep = 0; partingStep <= 12; partingStep += 1) {
        var partingT = 0.02 + 0.97 * (partingStep / 12);
        var partingSurface = options.skirtPointAt(partingT, partingAngle);
        var partingRadial = Math.hypot(partingSurface.x, partingSurface.z) || 1;
        partingPoints.push([
          partingSurface.x + (partingSurface.x / partingRadial) * 0.002,
          partingSurface.y,
          partingSurface.z + (partingSurface.z / partingRadial) * 0.002,
        ]);
      }
      var parting = tubeMesh(THREE, materials, 'brass', partingPoints, 0.004, 36, 'frontParting-' + (partingSide > 0 ? 'Right' : 'Left'), false);
      options.pelvisGroup.add(parting);
    }
    return kaftanDetails;
  }

  // Layered crimson sash over the foundation wrap: three wrapped bands, two
  // stacked knots at the front, and two tails that drape down the kaftan's front
  // to about the knee.
  function buildSash(THREE, materials, pelvisGroup, options) {
    var sash = new THREE.Group();
    sash.name = 'sash';
    pelvisGroup.add(sash);
    var centreY = (FIGURE_LANDMARKS.sashTop + FIGURE_LANDMARKS.sashBottom) / 2;

    var wraps = new THREE.Group();
    wraps.name = 'sashWraps';
    sash.add(wraps);
    for (var band = 0; band < 3; band += 1) {
      var bandY = centreY - 0.026 + band * 0.026;
      var wrapPoints = [];
      for (var step = 0; step < 16; step += 1) {
        var angle = (step / 16) * Math.PI * 2;
        wrapPoints.push([
          Math.cos(angle) * (0.26 + band * 0.005),
          bandY + Math.sin(angle * 2 + band) * 0.004,
          Math.sin(angle) * (0.19 + band * 0.004),
        ]);
      }
      wraps.add(tubeMesh(THREE, materials, 'wool-crimson', wrapPoints, 0.011, 64, 'sashWrap-' + band, true));
    }

    var knots = new THREE.Group();
    knots.name = 'sashKnots';
    sash.add(knots);
    var lowerKnotZ = 0;
    for (var knot = 0; knot < 2; knot += 1) {
      var knotY = centreY + 0.006 - knot * 0.034;
      var knotZ = 0.15 + knot * 0.005;
      lowerKnotZ = knotZ;
      var loopPoints = [];
      for (var loopStep = 0; loopStep < 12; loopStep += 1) {
        var loopAngle = (loopStep / 12) * Math.PI * 2;
        loopPoints.push([
          Math.cos(loopAngle) * 0.03,
          knotY + Math.sin(loopAngle) * 0.017,
          knotZ + Math.sin(loopAngle * 2) * 0.004,
        ]);
      }
      knots.add(tubeMesh(THREE, materials, 'wool-crimson', loopPoints, 0.009, 24, 'sashKnot-' + knot, true));
      knots.add(tubeMesh(THREE, materials, 'wool-crimson', [
        [-0.012, knotY, knotZ - 0.002],
        [0, knotY, knotZ + 0.012],
        [0.012, knotY, knotZ - 0.002],
      ], 0.007, 12, 'sashKnotBind-' + knot, false));
    }

    var tails = new THREE.Group();
    tails.name = 'sashTails';
    sash.add(tails);
    for (var tailSide of [-1, 1]) {
      var tailPoints = [];
      for (var tailStep = 0; tailStep <= 24; tailStep += 1) {
        var tailT = tailStep / 24;
        var tailY = centreY - 0.04 - (centreY - 0.04 - 0.27) * tailT;
        var tailX = tailSide * (0.028 + 0.012 * tailT);
        tailPoints.push([
          tailX,
          tailY,
          tailStep === 0 ? lowerKnotZ : options.skirtFrontAt(tailY, tailX) + 0.02,
        ]);
      }
      var tail = loftMesh(THREE, materials, 'wool-crimson', {
        spine: curveThrough(THREE, tailPoints),
        spineSegments: 32,
        radialSegments: 10,
        exponent: 3,
        halfWidth: function (t) {
          return 0.018 * (1 - 0.25 * t);
        },
        halfDepth: function () {
          return 0.0009;
        },
      });
      tail.name = 'sashTail-' + (tailSide > 0 ? 'Left' : 'Right');
      tails.add(tail);
    }
    return sash;
  }

  // The battle-axe hung head-down from a leather loop at the left hip: a turned
  // wooden haft with brass bands and an end cap, two beveled crescent blades
  // extruded on either side, so the second blade and the loop's back are finished.
  function buildAxe(THREE, materials, pelvisGroup) {
    var axe = new THREE.Group();
    axe.name = 'axe';
    axe.position.set(0.18, 0.73, 0.05);
    axe.rotation.z = 0.18;
    pelvisGroup.add(axe);

    var haftProfile = [
      [0, -0.25],
      [0.0095, -0.25],
      [0.0105, -0.1],
      [0.0105, 0.02],
      [0.0095, 0.06],
      [0, 0.06],
    ];
    axe.add(latheMesh(THREE, materials, 'wood', haftProfile, 16, 'axeHaft'));

    for (var bandIndex = 0; bandIndex < 2; bandIndex += 1) {
      var bandY = -0.07 + bandIndex * 0.06;
      var band = latheMesh(THREE, materials, 'brass', [
        [0.0098, bandY - 0.008],
        [0.0125, bandY - 0.005],
        [0.0128, bandY],
        [0.0125, bandY + 0.005],
        [0.0098, bandY + 0.008],
        [0.0098, bandY - 0.008],
      ], 16, 'axeBand-' + bandIndex);
      axe.add(band);
    }

    var endCap = latheMesh(THREE, materials, 'brass', [
      [0, 0.055],
      [0.0115, 0.058],
      [0.0125, 0.068],
      [0.0085, 0.08],
      [0.004, 0.088],
      [0, 0.09],
    ], 16, 'axeEndCap');
    axe.add(endCap);

    var bladeOutline = [
      [0.012, 0.055],
      [0.05, 0.048],
      [0.078, 0.026],
      [0.09, 0],
      [0.078, -0.026],
      [0.05, -0.048],
      [0.012, -0.055],
      [0.018, -0.03],
      [0.022, 0],
      [0.018, 0.03],
    ];
    var bladeDepth = 0.013;
    for (var bladeSide of [1, -1]) {
      var outline = [];
      for (var outlinePoint of bladeOutline) outline.push([outlinePoint[0] * bladeSide, outlinePoint[1]]);
      var blade = extrudeMesh(THREE, materials, 'steel', outline, bladeDepth, 0.0015, 'axeBlade-' + (bladeSide > 0 ? 'Front' : 'Back'));
      blade.rotation.y = -Math.PI / 2;
      blade.position.set(bladeDepth / 2, -0.19, 0);
      axe.add(blade);
    }

    var loopPoints = [];
    for (var loopStep = 0; loopStep < 10; loopStep += 1) {
      var loopAngle = (loopStep / 10) * Math.PI * 2;
      loopPoints.push([
        0,
        0.03 + Math.sin(loopAngle) * 0.045,
        Math.cos(loopAngle) * 0.032,
      ]);
    }
    axe.add(tubeMesh(THREE, materials, 'leather', loopPoints, 0.0045, 32, 'axeLoop', true));
    return axe;
  }

  // A gathered cuff band closing each şalvar leg at the knee.
  function buildSalvarCuffs(THREE, materials, pelvisGroup) {
    var cuffs = new THREE.Group();
    cuffs.name = 'salvarCuffs';
    pelvisGroup.add(cuffs);
    for (var side of [-1, 1]) {
      var points = [];
      for (var step = 0; step < 12; step += 1) {
        var angle = (step / 12) * Math.PI * 2;
        points.push([
          LEG_STANCE_X * side + Math.cos(angle) * 0.072,
          FIGURE_LANDMARKS.knee + Math.sin(angle * 2) * 0.002,
          0.02 + Math.sin(angle) * 0.052,
        ]);
      }
      cuffs.add(tubeMesh(THREE, materials, 'wool-brown', points, 0.008, 32, 'salvarCuff-' + (side > 0 ? 'Left' : 'Right'), true));
    }
    return cuffs;
  }

  // Boot finish over the foundation shafts, feet, and soles: toe caps, heels,
  // a welted sole plate studded with iron hobnails, side studs, ankle crease
  // ridges, heel counters, and back seams, on both boots.
  function buildBoots(THREE, materials, pelvisGroup) {
    var boots = new THREE.Group();
    boots.name = 'boots';
    pelvisGroup.add(boots);
    for (var side of [-1, 1]) {
      var label = side > 0 ? 'left' : 'right';
      var boot = new THREE.Group();
      boot.name = 'boots-' + label;
      boots.add(boot);
      var legX = LEG_STANCE_X * side;

      var toeCapOutline = [
        [-0.05, 0.09],
        [-0.035, 0.115],
        [0, 0.13],
        [0.035, 0.115],
        [0.05, 0.09],
        [0.042, 0.075],
        [0.025, 0.1],
        [0, 0.112],
        [-0.025, 0.1],
        [-0.042, 0.075],
      ];
      var toeCap = extrudeMesh(THREE, materials, 'leather', toeCapOutline, 0.008, 0.001, 'bootToeCap-' + label);
      toeCap.rotation.x = Math.PI / 2;
      toeCap.position.set(legX, 0.038, 0);
      boot.add(toeCap);

      var heelOutline = [
        [0, 0],
        [0.05, 0],
        [0.05, 0.03],
        [0.02, 0.04],
        [0, 0.04],
      ];
      var heel = extrudeMesh(THREE, materials, 'leather', heelOutline, 0.09, 0.0015, 'bootHeel-' + label);
      heel.rotation.y = -Math.PI / 2;
      heel.position.set(legX + 0.045, 0.002, -0.055);
      boot.add(heel);

      var soleOutline = [
        [-0.048, -0.105],
        [0.048, -0.105],
        [0.052, -0.09],
        [0.052, 0.1],
        [0.048, 0.115],
        [-0.048, 0.115],
        [-0.052, 0.1],
        [-0.052, -0.09],
      ];
      var solePlate = extrudeMesh(THREE, materials, 'leather', soleOutline, 0.008, 0.001, 'bootSole-' + label);
      solePlate.rotation.x = Math.PI / 2;
      solePlate.position.set(legX, 0.031, 0.055);
      boot.add(solePlate);

      var nailIndex = 0;
      for (var nailX of [-0.0495, 0.0495]) {
        for (var nailZ of [-0.08, -0.03, 0.02, 0.07, 0.1]) {
          var nail = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0035, 0.025, 8), materials.steel);
          nail.position.set(legX + nailX, 0.0105, 0.055 + nailZ);
          nail.name = 'bootHobnail-' + label + '-' + nailIndex;
          nail.castShadow = true;
          boot.add(nail);
          nailIndex += 1;
        }
      }

      for (var studIndex = 0; studIndex < 3; studIndex += 1) {
        var studHeight = 0.1 + studIndex * 0.04;
        var studSurface = bootShaftPoint(studHeight, 1, 0);
        var stud = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.005, 0.01, 10), materials.steel);
        stud.rotation.z = -side * Math.PI / 2;
        stud.position.set(legX + side * (studSurface.x + 0.001), studHeight, 0.008);
        stud.name = 'bootStud-' + label + '-' + studIndex;
        stud.castShadow = true;
        boot.add(stud);
      }

      for (var creaseIndex = 0; creaseIndex < 2; creaseIndex += 1) {
        var creasePoints = [];
        var creaseY = 0.058 + creaseIndex * 0.016;
        for (var creaseStep = 0; creaseStep <= 6; creaseStep += 1) {
          var creaseAngle = -1.1 + 2.2 * (creaseStep / 6);
          var creaseSurface = bootShaftPoint(creaseY, Math.sin(creaseAngle), Math.cos(creaseAngle));
          creasePoints.push([
            legX + creaseSurface.x,
            creaseY + Math.cos(creaseAngle * 2) * 0.003,
            0.01 + creaseSurface.z,
          ]);
        }
        boot.add(tubeMesh(THREE, materials, 'leather', creasePoints, 0.003, 18, 'bootCrease-' + label + '-' + creaseIndex, false));
      }

      var counterOutline = [
        [-0.05, -0.035],
        [-0.03, -0.05],
        [0, -0.055],
        [0.03, -0.05],
        [0.05, -0.035],
        [0.04, -0.025],
        [0.02, -0.04],
        [0, -0.043],
        [-0.02, -0.04],
        [-0.04, -0.025],
      ];
      var counter = extrudeMesh(THREE, materials, 'leather', counterOutline, 0.08, 0.0015, 'bootHeelCounter-' + label);
      counter.rotation.x = Math.PI / 2;
      counter.position.set(legX, 0.13, 0);
      boot.add(counter);

      var backSeamPoints = [
        [legX, 0.05, -0.042],
        [legX, 0.13, -0.048],
        [legX, 0.21, -0.05],
      ];
      boot.add(tubeMesh(THREE, materials, 'leather', backSeamPoints, 0.0025, 16, 'bootBackSeam-' + label, false));
    }
    return boots;
  }

  // The banner grid: 64 columns from hoist to fly by 48 rows from top to bottom,
  // positions and normals dynamic so the breeze can rewrite them in place, and a
  // bounding sphere assigned once to cover the rest drape and the whole sweep.
  function createBannerGeometry(THREE) {
    var columns = BANNER_GRID.columns;
    var rows = BANNER_GRID.rows;
    var positions = new Float32Array(columns * rows * 3);
    var normals = new Float32Array(columns * rows * 3);
    bannerRestDrape(positions, normals);
    var uvs = new Float32Array(columns * rows * 2);
    var indices = [];
    for (var row = 0; row < rows; row += 1) {
      for (var column = 0; column < columns; column += 1) {
        var vertex = row * columns + column;
        uvs[vertex * 2] = column / (columns - 1);
        uvs[vertex * 2 + 1] = row / (rows - 1);
      }
    }
    for (var cellRow = 0; cellRow < rows - 1; cellRow += 1) {
      for (var cellColumn = 0; cellColumn < columns - 1; cellColumn += 1) {
        var near = cellRow * columns + cellColumn;
        var far = near + columns;
        indices.push(near, far, near + 1, near + 1, far, far + 1);
      }
    }
    var geometry = new THREE.BufferGeometry();
    var position = new THREE.Float32BufferAttribute(positions, 3);
    position.setUsage(THREE.DynamicDrawUsage);
    var normal = new THREE.Float32BufferAttribute(normals, 3);
    normal.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', position);
    geometry.setAttribute('normal', normal);
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.boundingSphere = new THREE.Sphere(
      new THREE.Vector3(0, (BANNER_GRID.hoistTop + BANNER_GRID.hoistBottom) / 2, 0),
      BANNER_GRID.boundingRadius,
    );
    return geometry;
  }

  // Two 1024-pixel canvases from one seed: a colour map (sRGB) carrying the fine
  // silk weave, the gold border and emblems, and the fringe's transparent gaps,
  // and a packed finish map (linear) whose green is roughness and blue metalness,
  // derived from the colour design so the gold areas are exactly the embroidered
  // ones. No image file is loaded: every mark is drawn in code.
  function createBannerMaps(THREE, maxAnisotropy) {
    var size = 1024;
    var colourCanvas = document.createElement('canvas');
    colourCanvas.width = size;
    colourCanvas.height = size;
    var colour = colourCanvas.getContext('2d');
    var random = seededRandom(0xb4_11_e7);
    var golds = ['#9d7526', '#b98d31', '#7d5a1b', '#c9a24a'];

    colour.fillStyle = '#8a1219';
    colour.fillRect(0, 0, size, size);

    // Fine plain weave: alternating warp and weft stripes one pixel wide.
    for (var thread = 0; thread < size; thread += 2) {
      colour.fillStyle = (thread / 2) % 2 === 0 ? 'rgba(255, 214, 190, 0.05)' : 'rgba(30, 0, 4, 0.07)';
      colour.fillRect(thread, 0, 1, size);
      colour.fillRect(0, thread, size, 1);
    }

    // Broad double gold rule inset just inside the fringe band.
    function goldRing(inset, thickness) {
      colour.fillStyle = golds[Math.floor(random() * golds.length)];
      colour.fillRect(inset, inset, size - 2 * inset, thickness);
      colour.fillRect(inset, size - inset - thickness, size - 2 * inset, thickness);
      colour.fillRect(inset, inset + thickness, thickness, size - 2 * inset - 2 * thickness);
      colour.fillRect(size - inset - thickness, inset + thickness, thickness, size - 2 * inset - 2 * thickness);
    }
    goldRing(64, 22);
    goldRing(108, 12);

    // Crescent: an outer disc with an offset disc cut out by the even-odd rule.
    colour.fillStyle = golds[0];
    colour.beginPath();
    colour.arc(size * 0.55, size * 0.24, size * 0.1, 0, Math.PI * 2);
    colour.arc(size * 0.59, size * 0.24, size * 0.082, 0, Math.PI * 2);
    colour.fill('evenodd');

    // Five-pointed star beside the crescent.
    colour.fillStyle = golds[1];
    colour.beginPath();
    for (var point = 0; point < 10; point += 1) {
      var radius = size * (point % 2 === 0 ? 0.045 : 0.02);
      var angle = (point * Math.PI) / 5 - Math.PI / 2;
      if (point === 0) colour.moveTo(size * 0.74 + Math.cos(angle) * radius, size * 0.17 + Math.sin(angle) * radius);
      else colour.lineTo(size * 0.74 + Math.cos(angle) * radius, size * 0.17 + Math.sin(angle) * radius);
    }
    colour.closePath();
    colour.fill();

    // Mirrored ornament centred below the emblems.
    colour.fillStyle = golds[2];
    colour.beginPath();
    colour.moveTo(size / 2, size * 0.46);
    colour.bezierCurveTo(size * 0.62, size * 0.5, size * 0.63, size * 0.62, size / 2, size * 0.7);
    colour.bezierCurveTo(size * 0.37, size * 0.62, size * 0.38, size * 0.5, size / 2, size * 0.46);
    colour.closePath();
    colour.fill();
    colour.fillStyle = golds[3];
    colour.beginPath();
    colour.moveTo(size / 2, size * 0.51);
    colour.lineTo(size * 0.545, size * 0.58);
    colour.lineTo(size / 2, size * 0.65);
    colour.lineTo(size * 0.455, size * 0.58);
    colour.closePath();
    colour.fill();

    // Fringe: clear the outer two column intervals on the fly and two row
    // intervals on the bottom edge, then draw a knotted header and separate
    // threads with seeded length variation, leaving the gaps transparent.
    var flyBand = Math.round((2 / (BANNER_GRID.columns - 1)) * size);
    var bottomBand = Math.round((2 / (BANNER_GRID.rows - 1)) * size);
    var header = 8;
    var pitch = 9;
    var threadWidth = 4;
    colour.globalCompositeOperation = 'destination-out';
    colour.fillStyle = '#000';
    colour.fillRect(size - flyBand, 0, flyBand, size);
    colour.fillRect(0, size - bottomBand, size, bottomBand);
    colour.globalCompositeOperation = 'source-over';
    colour.fillStyle = golds[0];
    colour.fillRect(size - flyBand, 0, header, size - bottomBand);
    colour.fillRect(0, size - bottomBand, size - flyBand, header);
    for (var threadY = 0; threadY < size - bottomBand; threadY += pitch) {
      colour.fillStyle = golds[Math.floor(random() * golds.length)];
      colour.fillRect(size - flyBand + header, threadY, (flyBand - header) * (0.5 + 0.5 * random()), threadWidth);
    }
    for (var threadX = 0; threadX < size - flyBand; threadX += pitch) {
      colour.fillStyle = golds[Math.floor(random() * golds.length)];
      colour.fillRect(threadX, size - bottomBand + header, threadWidth, (bottomBand - header) * (0.5 + 0.5 * random()));
    }

    var finishCanvas = document.createElement('canvas');
    finishCanvas.width = size;
    finishCanvas.height = size;
    var finish = finishCanvas.getContext('2d');
    var finishRandom = seededRandom(0xb4_11_e7);
    var design = colour.getImageData(0, 0, size, size);
    var packed = finish.createImageData(size, size);
    for (var pixel = 0; pixel < design.data.length; pixel += 4) {
      var metallic = design.data[pixel + 1] > 60 && design.data[pixel + 1] > design.data[pixel + 2] + 30;
      var roughness = (metallic ? 0.3 : 0.65) + (finishRandom() - 0.5) * 0.04;
      packed.data[pixel + 1] = Math.round(roughness * 255);
      packed.data[pixel + 2] = metallic ? 255 : 0;
      packed.data[pixel + 3] = 255;
    }
    finish.putImageData(packed, 0, 0);

    function bannerTexture(canvas, srgb) {
      var texture = new THREE.CanvasTexture(canvas);
      if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = THREE.ClampToEdgeWrapping;
      texture.wrapT = THREE.ClampToEdgeWrapping;
      texture.flipY = false;
      texture.anisotropy = maxAnisotropy;
      return texture;
    }
    var colourTexture = bannerTexture(colourCanvas, true);
    var finishTexture = bannerTexture(finishCanvas, false);

    // The tiled plain-weave normal is a separate texture with its own repeat, so
    // the weave tiles without repeating the banner's emblems.
    var weaveSize = 512;
    var weaveField = seededHeightField(weaveSize, 0xb4_11_e7, 'plain');
    var weaveNormal = heightToNormal(weaveField, weaveSize);
    var weaveCanvas = createCanvas(weaveSize);
    var weaveContext = weaveCanvas.getContext('2d');
    var weaveImage = weaveContext.createImageData(weaveSize, weaveSize);
    for (var weavePixel = 0; weavePixel < weaveSize * weaveSize; weavePixel += 1) {
      weaveImage.data[weavePixel * 4] = Math.round(weaveNormal[weavePixel * 3] * 255);
      weaveImage.data[weavePixel * 4 + 1] = Math.round(weaveNormal[weavePixel * 3 + 1] * 255);
      weaveImage.data[weavePixel * 4 + 2] = Math.round(weaveNormal[weavePixel * 3 + 2] * 255);
      weaveImage.data[weavePixel * 4 + 3] = 255;
    }
    weaveContext.putImageData(weaveImage, 0, 0);
    var weaveTexture = bannerTexture(weaveCanvas, false);
    weaveTexture.wrapS = THREE.RepeatWrapping;
    weaveTexture.wrapT = THREE.RepeatWrapping;
    weaveTexture.repeat.set(8, 8);
    return { colourTexture: colourTexture, finishTexture: finishTexture, weaveTexture: weaveTexture };
  }

  // One double-sided silk material: the colour design as map, the packed finish
  // as roughness and metalness, a warm sheen, and alpha coverage for the fringe.
  function createBannerMaterial(THREE, maps) {
    var material = new THREE.MeshPhysicalMaterial({
      map: maps.colourTexture,
      roughnessMap: maps.finishTexture,
      metalnessMap: maps.finishTexture,
      normalMap: maps.weaveTexture,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: 1,
      metalness: 1,
      side: THREE.DoubleSide,
      sheen: 0.8,
      sheenColor: 0xff_f1_d8,
      sheenRoughness: 0.3,
      alphaTest: 0.5,
      alphaToCoverage: true,
      transparent: false,
    });
    material.name = 'silk-banner';
    return material;
  }

  // The banner hangs from the upper staff: its hoist column rides the shaft's
  // outward surface below the finial, the cloth swings away from the body, and
  // the group turns with the staff.
  function buildBanner(THREE, staff, maxAnisotropy) {
    var group = new THREE.Group();
    group.name = 'banner';
    group.position.x = -ARM_RIG.staffRadius;
    group.rotation.y = Math.PI;
    staff.add(group);
    var mesh = new THREE.Mesh(
      createBannerGeometry(THREE),
      createBannerMaterial(THREE, createBannerMaps(THREE, maxAnisotropy)),
    );
    mesh.name = 'bannerCloth';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  // The banner staff: a bare wooden shaft through both grip heights, a turned
  // brass finial at the top, two brass tie bands above the right hand, and a
  // brass ferrule at the foot. The shaft takes ARM_RIG.staffRadius, so the
  // closed fingers keep their GRIP_CLEARANCE.
  function buildStaff(THREE, materials, staffPivot, maxAnisotropy) {
    var staff = new THREE.Group();
    staff.name = 'staff';
    staffPivot.add(staff);
    var radius = ARM_RIG.staffRadius;
    var tip = FIGURE_LANDMARKS.finialTip;
    var finialBase = tip - 0.16;

    var shaft = latheMesh(THREE, materials, 'wood', [
      [0, 0.05],
      [radius, 0.05],
      [radius, finialBase],
      [0, finialBase],
    ], 24, 'staffShaft');
    staff.add(shaft);

    var finial = latheMesh(THREE, materials, 'brass', [
      [0, finialBase],
      [radius, finialBase],
      [radius + 0.004, finialBase + 0.012],
      [radius + 0.002, finialBase + 0.032],
      [0.02, finialBase + 0.05],
      [0.024, finialBase + 0.07],
      [0.018, finialBase + 0.09],
      [0.012, finialBase + 0.11],
      [0.006, finialBase + 0.135],
      [0, tip],
    ], 24, 'staffFinial');
    staff.add(finial);

    var bands = new THREE.Group();
    bands.name = 'staffBands';
    staff.add(bands);
    for (var [bandIndex, bandY] of STAFF_BAND_HEIGHTS.entries()) {
      bands.add(latheMesh(THREE, materials, 'brass', [
        [radius, bandY - 0.012],
        [radius + 0.004, bandY - 0.008],
        [radius + 0.005, bandY],
        [radius + 0.004, bandY + 0.008],
        [radius, bandY + 0.012],
        [radius, bandY - 0.012],
      ], 20, 'staffBand-' + bandIndex));
    }

    var ferrule = latheMesh(THREE, materials, 'brass', [
      [0, 0],
      [radius + 0.004, 0],
      [radius + 0.003, 0.012],
      [radius + 0.001, 0.05],
      [radius + 0.002, 0.062],
      [0, 0.066],
    ], 20, 'staffFerrule');
    staff.add(ferrule);
    buildBanner(THREE, staff, maxAnisotropy);
    return staff;
  }

  // ---- Occlusion bake ----

  // Every vertex-colour material needs a bound colour attribute: an unbound one
  // renders black, so a mesh without one starts white.
  function whiteColourAttribute(THREE, geometry) {
    var existing = geometry.getAttribute('color');
    if (existing) return existing;
    var count = geometry.getAttribute('position').count;
    var values = new Float32Array(count * 3);
    values.fill(1);
    var attribute = new THREE.Float32BufferAttribute(values, 3);
    geometry.setAttribute('color', attribute);
    return attribute;
  }

  // World-space triangle vertices of a mesh, flattened as xyz triples.
  function triangleSoup(THREE, mesh) {
    mesh.updateWorldMatrix(true, false);
    var geometry = mesh.geometry;
    var position = geometry.getAttribute('position');
    var index = geometry.getIndex();
    var point = new THREE.Vector3();
    var count = (index || position).count;
    var triangles = [];
    for (let corner = 0; corner < count; corner += 1) {
      var vertex = index ? index.getX(corner) : corner;
      point.fromBufferAttribute(position, vertex).applyMatrix4(mesh.matrixWorld);
      triangles.push(point.x, point.y, point.z);
    }
    return triangles;
  }

  var CONTACT_CELL_M = 0.02;

  function cellKey(x, y, z) {
    return x + ',' + y + ',' + z;
  }

  // A uniform grid of triangle offsets keyed by 2 cm cell, so a receiver vertex
  // only tests the triangles near it.
  function buildTriangleGrid(triangles) {
    var grid = new Map();
    var size = CONTACT_CELL_M;
    for (let offset = 0; offset < triangles.length; offset += 9) {
      var minX = Math.min(triangles[offset], triangles[offset + 3], triangles[offset + 6]);
      var maxX = Math.max(triangles[offset], triangles[offset + 3], triangles[offset + 6]);
      var minY = Math.min(triangles[offset + 1], triangles[offset + 4], triangles[offset + 7]);
      var maxY = Math.max(triangles[offset + 1], triangles[offset + 4], triangles[offset + 7]);
      var minZ = Math.min(triangles[offset + 2], triangles[offset + 5], triangles[offset + 8]);
      var maxZ = Math.max(triangles[offset + 2], triangles[offset + 5], triangles[offset + 8]);
      for (let x = Math.floor(minX / size); x <= Math.floor(maxX / size); x += 1) {
        for (let y = Math.floor(minY / size); y <= Math.floor(maxY / size); y += 1) {
          for (let z = Math.floor(minZ / size); z <= Math.floor(maxZ / size); z += 1) {
            var key = cellKey(x, y, z);
            var bucket = grid.get(key);
            if (!bucket) {
              bucket = [];
              grid.set(key, bucket);
            }
            bucket.push(offset);
          }
        }
      }
    }
    return grid;
  }

  // Squared distance from a point to one triangle, by the closest-point regions.
  function pointTriangleDistanceSquared(point, triangles, offset) {
    var ax = triangles[offset];
    var ay = triangles[offset + 1];
    var az = triangles[offset + 2];
    var bx = triangles[offset + 3];
    var by = triangles[offset + 4];
    var bz = triangles[offset + 5];
    var cx = triangles[offset + 6];
    var cy = triangles[offset + 7];
    var cz = triangles[offset + 8];
    var abx = bx - ax;
    var aby = by - ay;
    var abz = bz - az;
    var acx = cx - ax;
    var acy = cy - ay;
    var acz = cz - az;
    var apx = point.x - ax;
    var apy = point.y - ay;
    var apz = point.z - az;
    var d1 = abx * apx + aby * apy + abz * apz;
    var d2 = acx * apx + acy * apy + acz * apz;
    if (d1 <= 0 && d2 <= 0) return apx * apx + apy * apy + apz * apz;
    var bpx = point.x - bx;
    var bpy = point.y - by;
    var bpz = point.z - bz;
    var d3 = abx * bpx + aby * bpy + abz * bpz;
    var d4 = acx * bpx + acy * bpy + acz * bpz;
    if (d3 >= 0 && d4 <= d3) return bpx * bpx + bpy * bpy + bpz * bpz;
    var vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) {
      var v = d1 / (d1 - d3);
      var vx = apx - v * abx;
      var vy = apy - v * aby;
      var vz = apz - v * abz;
      return vx * vx + vy * vy + vz * vz;
    }
    var cpx = point.x - cx;
    var cpy = point.y - cy;
    var cpz = point.z - cz;
    var d5 = abx * cpx + aby * cpy + abz * cpz;
    var d6 = acx * cpx + acy * cpy + acz * cpz;
    if (d6 >= 0 && d5 <= d6) return cpx * cpx + cpy * cpy + cpz * cpz;
    var vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) {
      var w = d2 / (d2 - d6);
      var wx = apx - w * acx;
      var wy = apy - w * acy;
      var wz = apz - w * acz;
      return wx * wx + wy * wy + wz * wz;
    }
    var va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 >= d3 && d5 >= d6) {
      var edge = (d4 - d3) / (d4 - d3 + (d5 - d6));
      var ex = bpx - edge * (cx - bx);
      var ey = bpy - edge * (cy - by);
      var ez = bpz - edge * (cz - bz);
      return ex * ex + ey * ey + ez * ez;
    }
    var denominator = 1 / (va + vb + vc);
    var vv = vb * denominator;
    var ww = vc * denominator;
    var px = apx - vv * abx - ww * acx;
    var py = apy - vv * aby - ww * acy;
    var pz = apz - vv * abz - ww * acz;
    return px * px + py * py + pz * pz;
  }

  // The nearest neighbour triangle to a point, visiting each candidate once.
  function nearestTriangleDistance(point, grid, triangles, stamps, stamp) {
    var size = CONTACT_CELL_M;
    var baseX = Math.floor(point.x / size);
    var baseY = Math.floor(point.y / size);
    var baseZ = Math.floor(point.z / size);
    var best = Infinity;
    for (let x = -1; x <= 1; x += 1) {
      for (let y = -1; y <= 1; y += 1) {
        for (let z = -1; z <= 1; z += 1) {
          var bucket = grid.get(cellKey(baseX + x, baseY + y, baseZ + z));
          if (!bucket) continue;
          for (let offset of bucket) {
            var slot = offset / 9;
            if (stamps[slot] === stamp) continue;
            stamps[slot] = stamp;
            var distanceSq = pointTriangleDistanceSquared(point, triangles, offset);
            if (distanceSq < best) best = distanceSq;
          }
        }
      }
    }
    return Math.sqrt(best);
  }

  // The location-specific tints the tiled skin map cannot carry, multiplied
  // after occlusion and faded out over about 5 mm from each mark's centre.
  var LOCATION_TINTS = [
    { prefix: 'upper-lip', tint: [0.92, 0.42, 0.44] },
    { prefix: 'lower-lip', tint: [0.9, 0.38, 0.42] },
    { prefix: 'burn', tint: [0.82, 0.36, 0.26] },
    { prefix: 'knuckle-scar-', tint: [0.88, 0.5, 0.46] },
  ];

  function applyLocationTint(THREE, mesh) {
    var rule = null;
    for (let candidate of LOCATION_TINTS) {
      if ((mesh.name || '').indexOf(candidate.prefix) === 0) rule = candidate;
    }
    if (!rule) return;
    var geometry = mesh.geometry;
    var colour = geometry.getAttribute('color');
    var position = geometry.getAttribute('position');
    if (!colour || !position) return;
    geometry.computeBoundingSphere();
    var centre = geometry.boundingSphere.center;
    var point = new THREE.Vector3();
    for (let vertex = 0; vertex < position.count; vertex += 1) {
      point.fromBufferAttribute(position, vertex);
      var fade = 1 - Math.min(1, Math.max(0, (point.distanceTo(centre) - 0.002) / 0.005));
      fade = fade * fade * (3 - 2 * fade);
      colour.setXYZ(
        vertex,
        colour.getX(vertex) * (1 - fade + fade * rule.tint[0]),
        colour.getY(vertex) * (1 - fade + fade * rule.tint[1]),
        colour.getZ(vertex) * (1 - fade + fade * rule.tint[2]),
      );
    }
  }

  // One bake after assembly: fold valleys from the loft helper's signed depths,
  // contact darkening near each listed neighbour's triangles, then the location
  // tints. Every vertex-colour mesh gets the attribute, so none renders black.
  function bakeFigureOcclusion(THREE, root) {
    root.updateMatrixWorld(true);
    var meshes = [];
    root.traverse(function (object) {
      if (object.isMesh) meshes.push(object);
    });

    var darkening = new Map();
    for (let mesh of meshes) {
      var geometry = mesh.geometry;
      if (darkening.has(geometry)) continue;
      if (!mesh.material || !mesh.material.vertexColors) continue;
      whiteColourAttribute(THREE, geometry);
      darkening.set(geometry, new Float32Array(geometry.getAttribute('position').count));
    }

    for (let mesh of meshes) {
      var foldGeometry = mesh.geometry;
      var depths = foldGeometry.getAttribute('foldDepth');
      if (!depths) continue;
      var values = darkening.get(foldGeometry);
      if (values) {
        var maxDepth = foldGeometry.userData.foldMaxDepth;
        if (maxDepth === undefined) {
          maxDepth = 0;
          for (let vertex = 0; vertex < depths.count; vertex += 1) {
            maxDepth = Math.max(maxDepth, depths.getX(vertex));
          }
        }
        for (let vertex = 0; vertex < depths.count; vertex += 1) {
          values[vertex] = Math.max(values[vertex], foldOcclusion(depths.getX(vertex), maxDepth));
        }
      }
      foldGeometry.deleteAttribute('foldDepth');
    }

    for (let pair of CONTACT_ZONES) {
      var receivers = meshesForPart(root, pair[0]);
      var neighbours = contactNeighbours(receivers, meshesForPart(root, pair[1]));
      if (receivers.length === 0 || neighbours.length === 0) continue;
      var triangles = [];
      for (let neighbour of neighbours) {
        for (let value of triangleSoup(THREE, neighbour)) triangles.push(value);
      }
      if (triangles.length === 0) continue;
      var grid = buildTriangleGrid(triangles);
      var stamps = new Int32Array(triangles.length / 9);
      var stamp = 1;
      var point = new THREE.Vector3();
      for (let receiver of receivers) {
        var receiverGeometry = receiver.geometry;
        var receiverValues = darkening.get(receiverGeometry);
        if (!receiverValues) continue;
        receiver.updateWorldMatrix(true, false);
        var position = receiverGeometry.getAttribute('position');
        for (let vertex = 0; vertex < position.count; vertex += 1) {
          point.fromBufferAttribute(position, vertex).applyMatrix4(receiver.matrixWorld);
          var distance = nearestTriangleDistance(point, grid, triangles, stamps, stamp);
          stamp += 1;
          if (distance >= CONTACT_FADE_CM / 100) continue;
          receiverValues[vertex] = Math.max(
            receiverValues[vertex],
            combinedDarkening(0, 1, distance * 100),
          );
        }
      }
    }

    var applied = new Set();
    for (let mesh of meshes) {
      var appliedGeometry = mesh.geometry;
      if (!applied.has(appliedGeometry)) {
        applied.add(appliedGeometry);
        var baked = darkening.get(appliedGeometry);
        if (baked) {
          var colour = appliedGeometry.getAttribute('color');
          for (const [vertex, element] of baked.entries()) {
            var factor = 1 - element;
            colour.setXYZ(vertex, colour.getX(vertex) * factor, colour.getY(vertex) * factor, colour.getZ(vertex) * factor);
          }
        }
      }
      applyLocationTint(THREE, mesh);
    }
  }

  // A lining mesh shares the outer mesh's geometry, parent, and transform, so it
  // follows exactly; its BackSide material draws only the reverse faces.
  function addLining(THREE, materials, outer, parent, name) {
    var lining = new THREE.Mesh(outer.geometry, materials.lining);
    lining.name = name;
    lining.position.copy(outer.position);
    lining.quaternion.copy(outer.quaternion);
    lining.scale.copy(outer.scale);
    parent.add(lining);
    return lining;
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
    buildStaff(THREE, materials, staffPivot, maxAnisotropy);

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
        return 0.19 + 0.06 * t;
      },
      halfDepth: function (t) {
        return 0.1 + 0.035 * t;
      },
    });
    torso.name = 'torso';
    chestGroup.add(torso);

    // Kaftan bodice, closed over the chest, draping where the sash gathers it.
    var bodiceExponent = 2.2;
    var bodiceSpine = curveThrough(THREE, [
      [0, FIGURE_LANDMARKS.sashTop - 0.02 - chestY, 0],
      [0, FIGURE_LANDMARKS.sashTop + 0.1 - chestY, 0.014],
      [0, 1.06 - chestY, 0.022],
      [0, FIGURE_LANDMARKS.shoulder + 0.01 - chestY, 0.006],
    ]);
    var bodice = loftMesh(THREE, materials, 'wool-green', {
      spine: bodiceSpine,
      radialSegments: 32,
      exponent: bodiceExponent,
      halfWidth: function (t) {
        return 0.3 + 0.05 * t;
      },
      halfDepth: function (t) {
        return 0.115 + 0.03 * t;
      },
      fold: foldRidges({ ridges: 7, amplitude: 0.025, phase: 2, envelope: function (t) {
        return 1 - t;
      } }),
    });
    bodice.name = 'kaftanBodice';
    chestGroup.add(bodice);

    // The bodice's front surface at a parametric height and sideways offset,
    // used to seat the frogging cord and its buttons on the cloth.
    function bodiceFrontAt(t, x) {
      var point = bodiceSpine.getPointAt(t);
      var halfWidth = 0.165 + 0.05 * t;
      var halfDepth = 0.115 + 0.03 * t;
      var inside = Math.max(0, 1 - Math.pow(Math.abs(x) / halfWidth, bodiceExponent));
      return { y: point.y, z: point.z + halfDepth * Math.pow(inside, 1 / bodiceExponent) };
    }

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
    neck.name = 'neck';
    neckPivot.add(neck);

    // Head base between the chin and the adult head top, from the baked head rows.
    var createFringedCard = fringeCardFactory(THREE, materials, maxAnisotropy);
    buildHead(THREE, materials, headPivot, createFringedCard);
    var bork = buildBork(THREE, materials, headPivot);
    buildKasiklik(THREE, materials, bork);
    buildPlume(THREE, materials, bork, createFringedCard);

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

    // The skirt surface as a sampler, so trim can lie exactly on the cloth.
    var skirtPointAt = loftSurface({
      spine: skirtSpine,
      segments: skirtSegments,
      exponent: skirtExponent,
      halfWidth: function (t) {
        return profileAt('kaftanSkirt', skirtHeight(t)).halfWidth;
      },
      halfDepth: function (t) {
        return profileAt('kaftanSkirt', skirtHeight(t)).halfDepth;
      },
      fold: skirtFold,
    });

    // One point of the skirt's surface at parametric height t and sideways
    // offset x, from the same spine, profile, fold, and frames as the loft.
    var skirtFrames = skirtSpine.computeFrenetFrames(skirtSegments, false);
    function ringSurface(index, x, side) {
      side = side === undefined ? 1 : side;
      var t = index / skirtSegments;
      var point = skirtSpine.getPointAt(t);
      var halfWidth = profileAt('kaftanSkirt', skirtHeight(t)).halfWidth;
      var halfDepth = profileAt('kaftanSkirt', skirtHeight(t)).halfDepth;
      var normal = skirtFrames.normals[index];
      var binormal = skirtFrames.binormals[index];
      var shapeX = x / (normal.x * halfWidth);
      var cosine = Math.sign(shapeX) * Math.pow(Math.abs(shapeX), skirtExponent / 2);
      var sine = Math.sqrt(Math.max(0, 1 - cosine * cosine));
      var shapeZ = side * Math.pow(sine, 2 / skirtExponent);
      var ridge = skirtFold(t, Math.atan2(side * sine, cosine));
      return {
        y: point.y + normal.y * halfWidth * shapeX + binormal.y * halfDepth * shapeZ * ridge,
        z: point.z + normal.z * halfWidth * shapeX + binormal.z * halfDepth * shapeZ * ridge,
      };
    }
    function skirtSurface(t, x, side) {
      var scaled = Math.min(Math.max(t, 0), 1) * skirtSegments;
      var lower = Math.min(Math.floor(scaled), skirtSegments - 1);
      var mix = scaled - lower;
      var below = ringSurface(lower, x, side);
      var above = ringSurface(lower + 1, x, side);
      return { y: below.y + (above.y - below.y) * mix, z: below.z + (above.z - below.z) * mix };
    }
    // The front of the skirt at a height and sideways offset: walk the rings
    // from the waist until the front surface passes the height, then interpolate.
    function skirtFrontAt(y, x) {
      var above = ringSurface(0, x, -1);
      for (var frontRing = 1; frontRing <= skirtSegments; frontRing += 1) {
        var surface = ringSurface(frontRing, x, -1);
        if (surface.y <= y) {
          var frontMix = (above.y - y) / Math.max(above.y - surface.y, 1e-9);
          return above.z + (surface.z - above.z) * frontMix;
        }
        above = surface;
      }
      return above.z;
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
    var backSeam = trimMesh('darkInset', backTrim(0.01, 0.97, [[-0.007, 0.002], [0, 0.008], [0.007, 0.002]], true));
    backSeam.name = 'kaftanBackSeam';
    pelvisGroup.add(backSeam);

    // Vent: a dark inset slit opening at the hem, on the same back edge.
    var vent = trimMesh('darkInset', backTrim(0.65, 0.99, [[-0.0175, 0.003], [0.0175, 0.003]], false));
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
    buildSash(THREE, materials, pelvisGroup, {
      skirtFrontAt: skirtFrontAt,
    });

    // Şalvar legs and boot shafts, one loft each per side.
    for (var legSide of [-1, 1]) {
      var legX = LEG_STANCE_X * legSide;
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
          return Math.min(0.12, Math.max(0.06, profileAt('salvar', height).halfWidth * 0.6));
        },
        halfDepth: function (t) {
          var height = legTop + (legBottom - legTop) * t;
          return Math.min(0.1, Math.max(0.06, profileAt('salvar', height).halfDepth * 0.7));
        },
        fold: foldRidges({ ridges: 8, amplitude: 0.05, phase: 3, envelope: function (t) {
          return 0.3 + 0.7 * t;
        } }),
      });
      leg.name = 'salvarLeg-' + (legSide > 0 ? 'left' : 'right');
      pelvisGroup.add(leg);

      var bootTop = FIGURE_LANDMARKS.bootTop + 0.02;
      var shaft = loftMesh(THREE, materials, 'leather', {
        spine: curveThrough(THREE, [
          [legX, bootTop, 0],
          [legX, (bootTop + 0.05) / 2, 0.008],
          [legX, 0.05, 0.01],
        ]),
        radialSegments: 24,
        exponent: BOOT_SHAFT_EXPONENT,
        halfWidth: function (t) {
          var height = bootTop + (0.05 - bootTop) * t;
          return bootShaftSurface(height).halfWidth;
        },
        halfDepth: function (t) {
          var height = bootTop + (0.05 - bootTop) * t;
          return bootShaftSurface(height).halfDepth;
        },
        fold: foldRidges({ ridges: 7, amplitude: 0.04, phase: 1, envelope: function (t) {
          return t;
        } }),
      });
      shaft.name = 'bootShaft-' + (legSide > 0 ? 'left' : 'right');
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
          return 0.075 - 0.012 * t;
        },
        halfDepth: function (t) {
          return 0.042 - 0.016 * t;
        },
      });
      pelvisGroup.add(foot);

      var sole = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.022, 0.21), materials.leather);
      sole.name = 'bootSoleFoundation-' + (legSide > 0 ? 'left' : 'right');
      sole.position.set(legX, 0.011, 0.055);
      sole.castShadow = true;
      sole.receiveShadow = true;
      pelvisGroup.add(sole);
    }
    buildSalvarCuffs(THREE, materials, pelvisGroup);
    buildBoots(THREE, materials, pelvisGroup);
    buildAxe(THREE, materials, pelvisGroup);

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

    var kaftanDetails = buildKaftanDetails(THREE, materials, {
      chestGroup: chestGroup,
      pelvisGroup: pelvisGroup,
      elbowPivotLeft: arms.Left.elbowPivot,
      elbowPivotRight: arms.Right.elbowPivot,
      bodiceFrontAt: bodiceFrontAt,
      skirtPointAt: skirtPointAt,
    });

    // Lining on the folded cuffs: the ring is open around the forearm, so the
    // camera sees its darker inner wall there instead of a hole. Every other
    // lined surface is a closed solid whose back faces can never be seen, so
    // those linings are not built.
    for (let cuff of kaftanDetails.cuffs) addLining(THREE, materials, cuff, cuff.parent, cuff.name + 'Lining');

    bakeFigureOcclusion(THREE, root);

    // Every figure mesh casts and receives shadows; the studio floor and the
    // contact-shadow blob are staging and live outside this root.
    root.traverse(function (object) {
      if (!object.isMesh) return;
      object.castShadow = true;
      object.receiveShadow = true;
    });

    return {
      root: root,
      staffPivot: staffPivot,
      chestGroup: chestGroup,
      kaftanDetails: kaftanDetails,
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

  var CAMERA_AZIMUTH_DEG = 20;
  var CAMERA_FILL = 0.8;

  // The tone-mapping exposure, calibrated by the documented patch method: the
  // largest candidate at which no lit patch channel clips and the crimson and
  // green patches keep their anchor hue angles. The figure's anchors are
  // authored colours under Neutral, so unity is the starting point.
  var EXPOSURE = 1;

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
  // a warm shadow-casting key, a cool rim, and a low cool fill. The key light's
  // target and shadow extents are calibrated to the figure's own box, not the
  // camera's widened frame box, so the banner's sweep costs no shadow texels.
  function buildStudio(THREE, scene, figureBox) {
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
    floor.name = 'turntableFloor';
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
    shadowBlob.name = 'contactShadow';
    scene.add(shadowBlob);

    var centreY = (figureBox.min.y + figureBox.max.y) / 2;
    var key = new THREE.DirectionalLight(0xff_d8_b0, 3.1);
    key.position.set(2.4, 2.8, 2.2);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.radius = 3;
    key.shadow.bias = -0.0002;
    key.shadow.normalBias = 0.02;
    var radius = 0;
    for (var x of [figureBox.min.x, figureBox.max.x]) {
      for (var y of [figureBox.min.y, figureBox.max.y]) {
        for (var z of [figureBox.min.z, figureBox.max.z]) radius = Math.max(radius, Math.hypot(x, y - centreY, z));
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
    return key;
  }

  // Applies one idle pose to the figure's pivots. Every vector and quaternion is
  // reused, so a frame allocates nothing.
  function idleApplier(THREE, figure) {
    var up = new THREE.Vector3(0, -1, 0);
    var shoulder = new THREE.Vector3();
    var grip = new THREE.Vector3();
    var elbowSolve = [0, 0, 0];
    var elbow = new THREE.Vector3();
    var direction = new THREE.Vector3();
    var inverse = new THREE.Quaternion();
    var eyes = [figure.root.getObjectByName('eye-left'), figure.root.getObjectByName('eye-right')];
    var arms = [
      {
        pivot: figure.shoulderPivotLeft,
        elbowPivot: figure.elbowPivotLeft,
        shoulder: ARM_RIG.shoulderLeft,
        grip: ARM_RIG.gripLeft,
        pole: ARM_RIG.elbowPoleLeft,
        restAngle: ARM_RIG.elbowAngleLeft,
        offset: 'elbowOffsetLeft',
      },
      {
        pivot: figure.shoulderPivotRight,
        elbowPivot: figure.elbowPivotRight,
        shoulder: ARM_RIG.shoulderRight,
        grip: ARM_RIG.gripRight,
        pole: ARM_RIG.elbowPoleRight,
        restAngle: ARM_RIG.elbowAngleRight,
        offset: 'elbowOffsetRight',
      },
    ];
    function applyArm(arm, pose) {
      idleSolveArm(ARM_RIG, arm.shoulder, arm.grip, arm.pole, pose.lift, pose.staffTilt, elbowSolve, arm.restAngle + pose[arm.offset]);
      shoulder.fromArray(arm.shoulder);
      shoulder.y += pose.lift;
      grip.set(arm.grip[0], arm.grip[1] * Math.cos(pose.staffTilt), arm.grip[2] + arm.grip[1] * Math.sin(pose.staffTilt));
      elbow.fromArray(elbowSolve);
      direction.subVectors(elbow, shoulder).normalize();
      arm.pivot.position.y = shoulder.y;
      arm.pivot.quaternion.setFromUnitVectors(up, direction);
      direction.subVectors(grip, elbow);
      inverse.copy(arm.pivot.quaternion).invert();
      direction.applyQuaternion(inverse).normalize();
      arm.elbowPivot.quaternion.setFromUnitVectors(up, direction);
    }
    return function (pose) {
      figure.chestGroup.scale.set(pose.chestWidth, 1, pose.chestDepth);
      figure.neckPivot.position.y = FIGURE_LANDMARKS.shoulder + pose.lift;
      figure.neckPivot.rotation.y = pose.neckYaw;
      figure.headPivot.rotation.y = pose.headYaw;
      eyes[0].rotation.y = pose.eyeYaw;
      eyes[1].rotation.y = pose.eyeYaw;
      figure.staffPivot.rotation.x = pose.staffTilt;
      applyArm(arms[0], pose);
      applyArm(arms[1], pose);
    };
  }

  // The authoring swatch grid: one row per material zone, each a colour,
  // roughness, and normal canvas at the map's generated resolution, carrying the
  // zone, the map kind, and the real-world tile size for the compare script.
  // No visible text, and hidden from assistive technology.
  function buildSwatches() {
    var container = document.createElement('div');
    container.id = 'swatches';
    container.setAttribute('aria-hidden', 'true');
    for (var zone of Object.keys(MATERIAL_TEXTURES)) {
      var entry = MATERIAL_TEXTURES[zone];
      var row = document.createElement('div');
      row.className = 'swatch-row';
      row.dataset.material = zone;
      for (var mapName of ['color', 'roughness', 'normal']) {
        var source = entry[mapName];
        var canvas = document.createElement('canvas');
        canvas.className = 'swatch';
        canvas.width = source.width;
        canvas.height = source.height;
        canvas.getContext('2d').drawImage(source, 0, 0);
        canvas.dataset.material = zone;
        canvas.dataset.map = mapName;
        canvas.dataset.tileCm = String(entry.tileCm);
        row.append(canvas);
      }
      container.append(row);
    }
    return container;
  }

  function startViewer() {
    var viewer = document.querySelector('#viewer');
    var status = document.querySelector('#status');
    if (!viewer || !status) return;
    var search = location === undefined ? '' : location.search;
    var authoring = parseAuthoringView(new URLSearchParams(search));
    if (authoring.mode === 'swatches') {
      try {
        createMaterialTextures();
        document.body.append(buildSwatches());
        document.body.classList.add('view-mode', 'swatch-mode');
        status.dataset.state = 'ready';
        status.hidden = true;
      } catch (error) {
        console.error(error);
      }
      return;
    }
    if (typeof THREE === 'undefined') {
      showLoadFailure(status);
      return;
    }
    var still = authoring.mode === 'still';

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
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = EXPOSURE;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    try {
      var scene = new THREE.Scene();
      var maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
      var materials = createMaterialSet(THREE, maxAnisotropy);
      var figure = buildFigure(THREE, materials, Math.min(8, maxAnisotropy));
      scene.add(figure.root);
      var camera = still
        ? new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50)
        : new THREE.PerspectiveCamera(38, 1, 0.1, 50);
      var frameBoxes = computeFrameBoxes(THREE, figure.root);
      var keyLight = buildStudio(THREE, scene, frameBoxes.figure);

      // The room environment only fills reflections; its yaw follows the key
      // light's azimuth so highlights sit on the key-lit side. A renderer
      // without real WebGL (the structural test harness) keeps the flat scene.
      scene.environmentIntensity = 0.5;
      scene.environmentRotation.y = Math.atan2(keyLight.position.x, keyLight.position.z);
      try {
        var pmrem = new THREE.PMREMGenerator(renderer);
        scene.environment = pmrem.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
      } catch {
        scene.environment = null;
      }
    } catch {
      showWebGLFailure(status);
      return;
    }

    var pose = {
      chestWidth: 1,
      chestDepth: 1,
      lift: 0,
      neckYaw: 0,
      headYaw: 0,
      eyeYaw: 0,
      staffTilt: 0,
      shoulderOffsetLeft: 0,
      shoulderOffsetRight: 0,
      elbowOffsetLeft: 0,
      elbowOffsetRight: 0,
    };
    var applyIdle = idleApplier(THREE, figure);
    var banner = figure.root.getObjectByName('bannerCloth');
    var bannerPosition = banner.geometry.getAttribute('position');
    var bannerNormal = banner.geometry.getAttribute('normal');

    function draw() {
      renderer.render(scene, camera);
      if (status.dataset.state === 'loading') {
        status.dataset.state = 'ready';
        status.hidden = true;
      }
    }

    // The deterministic still moment: the view's turn, the rest pose at elapsed
    // time 0, and the banner's rest shape, written once before the single frame.
    function restFrame() {
      figure.root.rotation.y = (authoring.yaw * Math.PI) / 180;
      applyIdle(idlePose(0, pose));
      bannerShape(0, bannerPosition.array, bannerNormal.array);
      bannerPosition.needsUpdate = true;
      bannerNormal.needsUpdate = true;
    }

    var stillBox = new THREE.Box3();
    var stillCentre = new THREE.Vector3();

    // Level with the figure's mid-height, looking straight down +Z at the rest
    // figure's box, with the frustum half-height set so the box fills 82% of the
    // smaller viewport dimension: 9% margin on every side.
    function frameStill() {
      figure.root.updateMatrixWorld(true);
      stillBox.setFromObject(figure.root);
      stillBox.getCenter(stillCentre);
      var aspect = viewer.clientWidth / viewer.clientHeight;
      var halfWidth = Math.max(stillBox.max.x - stillCentre.x, stillCentre.x - stillBox.min.x);
      var halfHeight = Math.max(stillBox.max.y - stillCentre.y, stillCentre.y - stillBox.min.y);
      var half = Math.max(halfHeight, halfWidth / aspect) / 0.82;
      camera.left = -half * aspect;
      camera.right = half * aspect;
      camera.top = half;
      camera.bottom = -half;
      camera.position.set(stillCentre.x, stillCentre.y, stillBox.max.z + 1);
      camera.up.set(0, 1, 0);
      camera.lookAt(stillCentre.x, stillCentre.y, stillCentre.z);
      camera.near = 0.01;
      camera.far = stillBox.max.z - stillBox.min.z + 2.5;
      camera.updateProjectionMatrix();
    }

    function resize() {
      var width = viewer.clientWidth;
      var height = viewer.clientHeight;
      if (!width || !height) return;
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
      renderer.setSize(width, height, false);
      if (still) {
        frameStill();
      } else {
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        frameCamera(THREE, camera, frameBoxes.frame);
      }
      draw();
    }

    try {
      if (still) {
        restFrame();
        scene.getObjectByName('turntableFloor').visible = false;
        scene.getObjectByName('contactShadow').visible = false;
        document.body.classList.add('view-mode');
      }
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

    // A still renders its one frame above and on each resize; the loop never starts.
    if (still) return;

    // The demo's one animation loop: a clamped delta accumulates into elapsed,
    // which drives the turntable, the idle, and the banner breeze together.
    var timer = new THREE.Timer();
    timer.connect(document);
    var elapsed = 0;
    renderer.setAnimationLoop(function (timestamp) {
      timer.update(timestamp);
      elapsed += Math.min(timer.getDelta(), 0.1);
      figure.root.rotation.y = ((IDLE_TWO_PI * elapsed) / IDLE_LOOK_PERIOD) % IDLE_TWO_PI;
      applyIdle(idlePose(elapsed, pose));
      bannerShape(elapsed, bannerPosition.array, bannerNormal.array);
      bannerPosition.needsUpdate = true;
      bannerNormal.needsUpdate = true;
      draw();
    });
  }

  if (typeof document === 'undefined') return;
  startViewer();
})();
