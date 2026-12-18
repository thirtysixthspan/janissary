// Classic (non-module) bootstrap: it runs even where module scripts can't load, such as a
// file:// page, so every failure ends on a readable message instead of a blank page.
(function boot() {
  const MESSAGES = {
    load: 'This demo could not load its 3D viewer.',
    webgl: 'This demo requires WebGL, which is unavailable in this browser.',
  };
  const status = document.querySelector('#status');
  const canvas = document.querySelector('#stage');

  function fail(reason) {
    status.textContent = MESSAGES[reason];
    status.classList.add('is-error');
    status.hidden = false;
  }

  function hasWebGL2() {
    try {
      const probe = document.createElement('canvas');
      return Boolean(globalThis.WebGL2RenderingContext && probe.getContext('webgl2'));
    } catch {
      return false;
    }
  }

  async function load() {
    try {
      const app = await import('./main.js');
      await app.start({
        canvas,
        onReady() {
          status.hidden = true;
          canvas.classList.remove('is-waiting');
        },
        onWebGLFailure: () => fail('webgl'),
        onLoadFailure: () => fail('load'),
      });
    } catch {
      fail('load');
    }
  }

  canvas.classList.add('is-waiting');
  if (location.protocol === 'file:') fail('load');
  else if (hasWebGL2()) load();
  else fail('webgl');
})();
