# Yusuf turntable demo

### Studio

A standalone page shows Yusuf, a late-17th-century Janissary standard-bearer, on a dark circular platform. The lighting stays fixed as the figure turns to the viewer’s right once every 20 seconds. His chest rises five times per turn. His eyes lead his glances, his hands rock the staff twice around its planted foot, and small ripples move through the folds of the crimson banner. The motions repeat together.

The opening view looks across the figure at waist-to-chest height. Resizing keeps the boots, staff tip and banner in frame throughout a turn, including at either tilt limit. The viewer loads its model, textures and renderer locally when served over HTTP.

### Controls

Drag right or press the right arrow to turn Yusuf toward the viewer’s right. A downward drag or the up arrow raises the camera. The camera can travel from around knee height to 40 degrees above horizontal. The four arrow keys work as soon as the page has focus.

Holding a pointer or arrow pauses the automatic turn. About three seconds after release, the turn eases back in from the selected angle. The idle continues during input and the camera keeps its tilt. Timing follows elapsed foreground time, including at slower frame rates. Returning to the tab resumes the view from its visible phase.

### Loading and recovery

The document title is **Janissary**. The canvas exposes the accessible name **Rotating 3D rendering of a Janissary soldier** and describes the drag and arrow controls. The centered status reads **Loading 3D viewer…** until the first frame. Input becomes available when the scene appears.

If WebGL fails to start or the drawing context is lost, the page shows **This demo requires WebGL, which is unavailable in this browser.** Context loss releases active input. After restoration, the first successful draw clears the message and enables input again.

Opening the page from disk, or failing to load the application, renderer module, model or embedded texture, shows **This demo could not load its 3D viewer.**
