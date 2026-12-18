import * as THREE from 'three';

// Fits the camera to a fixed cylinder round the turntable axis that holds the whole figure,
// the staff finial, and the banner at its widest sweep, so the framing never changes during
// a turn. The camera sits at a slight three-quarter azimuth and orbits only in elevation.

const AZIMUTH = THREE.MathUtils.degToRad(22);
const MARGIN = 0.07;
const KNEE_HEIGHT = 0.5;
const MAX_TILT = THREE.MathUtils.degToRad(40);
const SAMPLES = 24;

function samplePoints(bounds) {
  const points = [];
  for (let index = 0; index < SAMPLES; index += 1) {
    const angle = (index / SAMPLES) * Math.PI * 2;
    const x = Math.cos(angle) * bounds.radius;
    const z = Math.sin(angle) * bounds.radius;
    points.push(new THREE.Vector3(x, bounds.top, z), new THREE.Vector3(x, bounds.bottom, z));
  }
  return points;
}

export function createFraming(camera, bounds) {
  const points = samplePoints(bounds);
  const target = new THREE.Vector3(0, (bounds.top + bounds.bottom) / 2, 0);
  const projected = new THREE.Vector3();

  function place(distance, tilt) {
    const flat = Math.cos(tilt) * distance;
    camera.position.set(Math.sin(AZIMUTH) * flat, target.y + Math.sin(tilt) * distance, Math.cos(AZIMUTH) * flat);
    camera.lookAt(target);
    camera.updateMatrixWorld();
  }

  function fits(distance, tilt) {
    place(distance, tilt);
    const limit = 1 - MARGIN;
    return points.every((point) => {
      projected.copy(point).project(camera);
      return projected.z < 1 && Math.abs(projected.x) <= limit && Math.abs(projected.y) <= limit;
    });
  }

  function fitDistance(tilt) {
    let near = 1;
    let far = 4;
    while (!fits(far, tilt) && far < 200) far *= 1.5;
    for (let step = 0; step < 28; step += 1) {
      const middle = (near + far) / 2;
      if (fits(middle, tilt)) far = middle;
      else near = middle;
    }
    return far;
  }

  // The lowest tilt keeps the camera at about knee height for the distance that tilt needs.
  function clampTilt(tilt) {
    let low = -0.5;
    for (let pass = 0; pass < 3; pass += 1) {
      const distance = fitDistance(Math.max(low, tilt));
      low = Math.asin(THREE.MathUtils.clamp((KNEE_HEIGHT - target.y) / distance, -1, 1));
    }
    return THREE.MathUtils.clamp(tilt, low, MAX_TILT);
  }

  // Authoring close-up: move toward a point on the axis at the given height.
  function closeUp(zoom, focus) {
    const point = new THREE.Vector3(0, focus ?? target.y, 0);
    camera.position.lerp(point, 1 - 1 / zoom);
    camera.lookAt(point);
    camera.updateMatrixWorld();
  }

  let cache = { aspect: 0, tilt: NaN, distance: 0 };
  return {
    clampTilt,
    closeUp,
    apply(aspect, tilt) {
      if (cache.aspect !== aspect || cache.tilt !== tilt) {
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
        cache = { aspect, tilt, distance: fitDistance(tilt) };
      }
      place(cache.distance, tilt);
    },
  };
}
