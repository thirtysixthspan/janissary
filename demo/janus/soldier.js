(function () {
  function showStatus(message) {
    document.querySelector('#janus-status').textContent = message;
  }

  function webglAvailable() {
    try {
      const trialCanvas = document.createElement('canvas');
      return Boolean(trialCanvas.getContext('webgl2') || trialCanvas.getContext('webgl'));
    } catch {
      return false;
    }
  }

  function completeFirstFrame(statusSlot) {
    window.janusFirstFrameRendered = true;
    statusSlot.style.display = 'none';
  }

  if (typeof THREE === 'undefined') {
    showStatus('This demo could not load its 3D viewer.');
    return;
  }

  const webglUnavailableMessage = 'This demo requires WebGL, which is unavailable in this browser.';

  if (!webglAvailable()) {
    showStatus(webglUnavailableMessage);
    return;
  }

  const statusSlot = document.querySelector('#janus-status');

  try {
    const canvas = document.querySelector('#janus-canvas');
    const renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
    camera.position.set(0, 0, 5);
    renderer.render(scene, camera);
  } catch {
    showStatus(webglUnavailableMessage);
    return;
  }

  completeFirstFrame(statusSlot);
})();
