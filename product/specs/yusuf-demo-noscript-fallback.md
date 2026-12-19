# Yusuf demo no-script fallback

### Load-failure fallback without JavaScript

When scripting is disabled or blocked, the Yusuf demo hides the initial loading status slot and shows the exact sentence "This demo could not load its 3D viewer." in a centered status paragraph with the same placement, muted color, readable maximum width, padding, line height, and centering as the scripted status slot. The failure sentence is the only visible status text, and the fallback adds no controls, links, focusable elements, or focus changes. A browser with styles disabled may show both the fallback sentence and the loading line.

### Scripted states unchanged

When scripting is enabled, the fallback does not appear. The loading line, WebGL-unavailable and drawing-context-loss message, load-failure sentence, polite atomic status announcements, hidden and showing transitions, running state, and input behavior remain unchanged, as do the canvas accessible name and description and the page's same-origin static delivery.
