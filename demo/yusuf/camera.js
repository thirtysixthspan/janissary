import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import {
  CAMERA_FOV,
  CAMERA_VIEW_OFFSET,
  MAX_TILT,
  createFraming,
  degreesToRadians,
  fitDistance,
  minTiltFor,
  targetFor,
} from './framing.js';

const UP = new Vector3(0, 1, 0);

export function createCameraRig({ model, canvas, headBone = null, onViewport = null }) {
  const framing = createFraming(model);
  const camera = new PerspectiveCamera(CAMERA_FOV, 1, 0.1, 100);
  let frame = framing.full;
  let tilt = 0;
  let distance = 1;
  let target = { x: 0, y: frame.localCenter.y, z: 0 };
  let headAngle = null;
  let headRest = null;
  let observer = null;

  if (headBone !== null) {
    if (typeof model.updateMatrixWorld === 'function') model.updateMatrixWorld(true);
    const figureWorld = new Quaternion();
    const headWorld = new Quaternion();
    model.getWorldQuaternion(figureWorld);
    headBone.getWorldQuaternion(headWorld);
    headRest = figureWorld.invert().multiply(headWorld);
  }

  function tiltBounds() {
    return { min: Math.max(-90, minTiltFor(target.y, distance)), max: MAX_TILT };
  }

  function applyPosition() {
    const elevation = degreesToRadians(tilt);
    const azimuth = degreesToRadians(-CAMERA_VIEW_OFFSET);
    const horizontal = distance * Math.cos(elevation);
    camera.position.set(
      target.x + Math.sin(azimuth) * horizontal,
      target.y + distance * Math.sin(elevation),
      target.z + Math.cos(azimuth) * horizontal,
    );
    camera.lookAt(target.x, target.y, target.z);
  }

  function reframe() {
    const width = canvas.clientWidth || window.innerWidth || 1;
    const height = canvas.clientHeight || window.innerHeight || 1;
    const aspect = width / height;
    distance = fitDistance(frame, aspect);
    target = targetFor(frame, model);
    const bounds = tiltBounds();
    tilt = Math.min(bounds.max, Math.max(bounds.min, tilt));
    camera.aspect = aspect;
    camera.near = Math.max(0.05, distance - frame.radius - 0.5);
    camera.far = distance + frame.radius + 0.5;
    camera.updateProjectionMatrix();
    applyPosition();
    if (onViewport !== null) onViewport(width, height);
  }

  function refreshTarget() {
    target = targetFor(frame, model);
    applyPosition();
  }

  function setArea(area) {
    frame = Object.hasOwn(framing.closeups, area) ? framing.closeups[area] : framing.full;
    reframe();
  }

  function setTilt(degrees) {
    if (!Number.isFinite(degrees)) return tilt;
    const bounds = tiltBounds();
    tilt = Math.min(bounds.max, Math.max(bounds.min, degrees));
    applyPosition();
    return tilt;
  }

  function getTilt() {
    return tilt;
  }

  function getTiltBounds() {
    return tiltBounds();
  }

  function setHeadAngle(degrees) {
    if (degrees === null || degrees === undefined) {
      headAngle = null;
      return;
    }
    if (headBone === null || headRest === null) {
      throw new Error('Yusuf model has no separately controllable head bone');
    }
    headAngle = degrees;
  }

  function applyHeadOverride() {
    if (headAngle === null || headBone === null) return;
    const parent = headBone.parent;
    const parentWorld = new Quaternion();
    if (parent !== null && parent !== undefined) {
      parent.updateWorldMatrix(true, false);
      parent.getWorldQuaternion(parentWorld);
    } else {
      headBone.updateWorldMatrix(true, false);
    }
    const figureWorld = new Quaternion();
    model.getWorldQuaternion(figureWorld);
    const yaw = new Quaternion().setFromAxisAngle(UP, degreesToRadians(headAngle));
    const desiredWorld = figureWorld.multiply(yaw).multiply(headRest);
    headBone.quaternion.copy(parentWorld.invert().multiply(desiredWorld));
  }

  function onResize() {
    reframe();
  }

  function dispose() {
    if (typeof window.removeEventListener === 'function') window.removeEventListener('resize', onResize);
    if (observer !== null) observer.disconnect();
    observer = null;
  }

  if (typeof window.addEventListener === 'function') window.addEventListener('resize', onResize);
  if (typeof ResizeObserver === 'function') {
    observer = new ResizeObserver(onResize);
    observer.observe(canvas);
  }
  reframe();

  return {
    camera,
    setArea,
    reframe,
    refreshTarget,
    setTilt,
    getTilt,
    getTiltBounds,
    setHeadAngle,
    applyHeadOverride,
    dispose,
  };
}
