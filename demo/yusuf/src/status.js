export const LOADING_MESSAGE = 'Loading 3D viewer…';
export const WEBGL_MESSAGE = 'This demo requires WebGL, which is unavailable in this browser.';
export const LOAD_FAILURE_MESSAGE = 'This demo could not load its 3D viewer.';

let element = null;

function slot() {
  if (!element) {
    element = document.querySelector('#status');
  }
  return element;
}

export function showMessage(message) {
  const el = slot();
  if (!el) {
    return;
  }
  el.textContent = message;
  el.hidden = false;
}

export function showLoading() {
  showMessage(LOADING_MESSAGE);
}

export function showWebglFailure() {
  showMessage(WEBGL_MESSAGE);
}

export function showLoadFailure() {
  showMessage(LOAD_FAILURE_MESSAGE);
}

export function hideStatus() {
  const el = slot();
  if (el) {
    el.hidden = true;
  }
}
