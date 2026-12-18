# Yusuf demo status announcements

### Announced status messages

The Yusuf demo's status slot is exposed to assistive technology as a polite, atomic status live region. When the slot's message changes, assistive technology announces the complete status sentence rather than only the changed text, covering the loading line, the WebGL-unavailable and drawing-context-loss message, and the load-failure message. The first successful draw still clears and hides the slot for the running state.

### Unchanged visual and focus behavior

The status slot keeps its visible placement, styling, wording, loading line, failure sentences, hiding and showing transitions, pointer behavior, and lack of focusability. The running transition still clears and hides the status, and the page adds no controls or focus changes.
