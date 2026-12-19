<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Handle WebGL context restoration so the Yusuf studio keeps its environment lighting.

Existing Issue: The Yusuf demo's studio assigns the scene environment from a PMREM render target generated once at startup, while the WebGL context-restored handler only restarts the animation loop, so a lost and restored context leaves the environment map's GPU texture unallocated and drops the studio image-based lighting from subsequent frames. Severity: 5/10

Existing Risk: 4/10 - A browser or GPU context reset recovers to a visibly flatter, darker rendering of Yusuf with the environment reflections gone until the page is reloaded.

Proposal Risk: 2/10 - Rebuilding the environment on restore returns the previous lighting, with a small risk of leaking or misbinding the replacement target if the old render target is not disposed or the scene environment is not reassigned.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "restore the studio environment lighting after WebGL context restoration". In demo/yusuf/studio.js, keep the current environment render target in createStudio's closure and return a refreshEnvironment function alongside dispose: refreshEnvironment clears scene.environment, disposes the previous target, calls createEnvironment(renderer, scene) to regenerate the RoomEnvironment PMREM, and stores the new target, while dispose keeps removing the floor, contact shadow, lights, and current environment as it does now. In demo/yusuf/scene.js, keep the returned studio handle and call refreshEnvironment from the webglcontextrestored listener before startLoop() so the restored canvas receives the environment map again without adding duplicate studio children; keep dispose() calling the studio disposal path. The old target must be disposed before replacement so repeated context restores do not leak GPU memory. Existing scripts/demo-yusuf.test.mjs covers the static delivery graph, vendor digests, model, page text, and status only, so it cannot exercise WebGL context restoration; verify manually by serving demo/yusuf over HTTP, taking WEBGL_lose_context on the canvas, losing and restoring the context, and confirming the restored frame keeps the studio environment reflections and that the scene still has one studio set of lights and floor, recording that no automated browser test exists for this path.
