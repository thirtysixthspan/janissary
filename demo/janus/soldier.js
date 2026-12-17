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

    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(40, 1, 0.1, 1000);
    camera.position.set(0, 0, 5);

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
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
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
