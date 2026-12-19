export function createStatusController(slot) {
  const loadingMessage = slot.textContent;
  const webglMessage = slot.dataset.webglFailure;
  const loadMessage = slot.dataset.loadFailure;
  const listeners = new Set();
  let state = 'loading';
  let inputEnabled = false;

  function setInputEnabled(enabled) {
    if (inputEnabled === enabled) return;
    inputEnabled = enabled;
    for (const listener of listeners) listener(inputEnabled);
  }

  function show(nextState, message) {
    state = nextState;
    slot.hidden = false;
    slot.textContent = message;
    setInputEnabled(false);
  }

  slot.hidden = false;
  slot.textContent = loadingMessage;

  return {
    getState() {
      return state;
    },
    isInputEnabled() {
      return inputEnabled;
    },
    onInputEnabledChange(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    showWebglUnavailable() {
      show('webgl-unavailable', webglMessage);
    },
    showLoadFailure() {
      show('load-failed', loadMessage);
    },
    showContextLost() {
      show('context-lost', webglMessage);
    },
    showRunning() {
      state = 'running';
      slot.hidden = true;
      slot.textContent = '';
      setInputEnabled(true);
    },
  };
}
