import { Box3, Vector3 } from 'three';

export const CAMERA_FOV = 35;
export const CAMERA_VIEW_OFFSET = 25;
export const MAX_TILT = 40;
export const MIN_EYE_HEIGHT = 0.5;
const FIT_FRACTION = 0.96;
const MOTION_MARGIN = 0.05;
const CLOSEUP_NODES = {
  'closeup-face': 'Yusuf_CloseupFace',
  'closeup-hand': 'Yusuf_CloseupHand',
  'closeup-banner': 'Yusuf_CloseupBanner',
};

export function degreesToRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

export function createFraming(model) {
  if (typeof model.updateMatrixWorld === 'function') model.updateMatrixWorld(true);
  const fullBox = measureBox(model);
  if (fullBox.isEmpty()) throw new Error('Yusuf model has no rest-pose geometry');
  const closeups = {};
  for (const [area, nodeName] of Object.entries(CLOSEUP_NODES)) {
    const node = findUniqueNode(model, nodeName);
    const box = measureBox(node);
    if (box.isEmpty()) throw new Error(`${nodeName} has no rest-pose geometry`);
    closeups[area] = area === 'closeup-face' ? createFaceFrame(box) : createBoxFrame(box);
  }
  return { full: createFullFrame(fullBox), closeups };
}

function findUniqueNode(model, name) {
  const matches = [];
  model.traverse((object) => {
    if (object.name === name) matches.push(object);
  });
  if (matches.length !== 1) throw new Error(`Yusuf model must contain one ${name} node`);
  return matches[0];
}

function measureBox(root) {
  const box = new Box3();
  root.traverse((object) => {
    if (!object.isMesh || object.geometry === undefined) return;
    const geometry = object.geometry;
    if (geometry.boundingBox === null || geometry.boundingBox === undefined) {
      geometry.computeBoundingBox();
    }
    const part = new Box3().copy(geometry.boundingBox);
    if (object.matrixWorld !== undefined) part.applyMatrix4(object.matrixWorld);
    box.union(part);
  });
  return box;
}

function createFullFrame(box) {
  const x = Math.max(Math.abs(box.min.x), Math.abs(box.max.x));
  const z = Math.max(Math.abs(box.min.z), Math.abs(box.max.z));
  const horizontal = Math.hypot(x, z) + MOTION_MARGIN;
  const centerY = (box.min.y + box.max.y) / 2;
  const halfHeight = (box.max.y - box.min.y) / 2 + MOTION_MARGIN;
  return {
    kind: 'sphere',
    localCenter: { x: 0, y: centerY, z: 0 },
    radius: Math.hypot(horizontal, halfHeight),
  };
}

function createFaceFrame(box) {
  const x = Math.max(Math.abs(box.min.x), Math.abs(box.max.x));
  const z = Math.max(Math.abs(box.min.z), Math.abs(box.max.z));
  const radius = Math.hypot(x, z) + MOTION_MARGIN;
  const centerY = (box.min.y + box.max.y) / 2;
  const halfY = (box.max.y - box.min.y) / 2 + MOTION_MARGIN;
  return {
    kind: 'box',
    localCenter: { x: 0, y: centerY, z: 0 },
    half: { x: radius, y: halfY, z: radius },
    radius: Math.hypot(radius, halfY, radius),
  };
}

function createBoxFrame(box) {
  const center = {
    x: (box.min.x + box.max.x) / 2,
    y: (box.min.y + box.max.y) / 2,
    z: (box.min.z + box.max.z) / 2,
  };
  const half = {
    x: (box.max.x - box.min.x) / 2 + MOTION_MARGIN,
    y: (box.max.y - box.min.y) / 2 + MOTION_MARGIN,
    z: (box.max.z - box.min.z) / 2 + MOTION_MARGIN,
  };
  return {
    kind: 'box',
    localCenter: center,
    half,
    radius: Math.hypot(half.x, half.y, half.z),
  };
}

export function fitDistance(frame, aspect) {
  const tanV = Math.tan(degreesToRadians(CAMERA_FOV) / 2);
  if (frame.kind === 'sphere') {
    const tanLimit = FIT_FRACTION * tanV * Math.min(1, aspect);
    return (frame.radius * Math.sqrt(1 + tanLimit * tanLimit)) / tanLimit;
  }
  const tanX = tanV * aspect;
  return frame.half.z + Math.max(frame.half.x / (FIT_FRACTION * tanX), frame.half.y / (FIT_FRACTION * tanV));
}

export function minTiltFor(targetY, distance) {
  const ratio = (MIN_EYE_HEIGHT - targetY) / distance;
  const clamped = Math.min(1, Math.max(-1, ratio));
  return (Math.asin(clamped) * 180) / Math.PI;
}

export function targetFor(frame, model) {
  const local = frame.localCenter;
  if (frame.kind === 'sphere') return { x: local.x, y: local.y, z: local.z };
  if (typeof model.updateWorldMatrix === 'function') model.updateWorldMatrix(true, false);
  const target = new Vector3(local.x, local.y, local.z);
  if (model.matrixWorld !== undefined) target.applyMatrix4(model.matrixWorld);
  return { x: target.x, y: target.y, z: target.z };
}
