<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Add visitor-control tests for all four arrow keys, held-key movement, modifiers, repeats, and cancellation paths.

Existing Issue: The visitor-controls tests exercise pointer drags thoroughly but cover keyboard input only with a single ArrowRight press and release; no test checks ArrowLeft, ArrowUp, and ArrowDown signs, held-key movement at 90 and 45 degrees per second with minimum steps, modified arrow rejection, ignored keys, repeat keydown filtering, blur, visibility, or gate cancellation of a held key, or fresh keydown resumption. Severity: 4/10

Existing Risk: 4/10 - A sign inversion, wrong rate, modifier or repeat leak, or cancellation bug in keyboard control state can go unnoticed until manual browser testing.

Proposal Risk: 1/10 - Deterministic fake-dependency tests cover each documented keyboard rule without touching production code.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "add keyboard visitor-control behavior tests". Extend the Yusuf demo visitor controls tests in scripts/demo-yusuf.test.mjs using createControlsTestEnvironment, createControlsCanvasDouble, and the fake motion, camera, and status doubles. Cover each arrow key: ArrowRight and ArrowLeft turn with opposite signs, ArrowUp and ArrowDown tilt with opposite signs, a single quick press applies the 4-degree turn and 2-degree tilt minimums on keyup, and held keys advance from motion.getElapsed over multiple update calls at 90 and 45 degrees per second. Cover ignored input: letters, Space, Tab, and modified arrows return without preventDefault, movement, or takeover; repeat keydown events do not add movement or reset state; other keyup events do nothing. Cover cancellation: blur, a hidden visibilitychange, and a disabled input gate clear held keys without adding a final step, end takeover once, and require a fresh non-repeat keydown before movement resumes; disposal removes every window and document listener. Keep existing pointer tests and production files unchanged unless a test exposes a defect.


* Add behavioral tests for the page status controller, model loader error paths, and startup failure handling.

Existing Issue: The page text tests only inspect source strings and the studio lifecycle tests use a fake status object, so the status controller transitions and input gating, the model loader's success and failure rejection including LoadingManager.onError, the startup failure path, and the classic pre-module watchdog have no behavioral tests. Severity: 4/10

Existing Risk: 4/10 - A broken status message or hide transition, stuck input gate, or lost load rejection would pass the suite because only manual browser checks exercise these paths.

Proposal Risk: 2/10 - Node tests with DOM and loader stubs pin each transition and error path; production code is likely correct by inspection.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "add status controller, model loader, and startup failure tests". Add Node-level tests to scripts/demo-yusuf.test.mjs using the existing DOM-stub and scratch-module patterns. For demo/yusuf/status.js, create a slot object with initial loading text and both failure data attributes and assert createStatusController restores and keeps the slot visible with loading text, showWebglUnavailable, showLoadFailure, and showContextLost write the exact dataset sentence, unhide the slot, disable input, and notify listeners once on state changes, showRunning hides and clears the slot and enables input, repeated same-state calls do not re-notify, and unsubscribe stops notifications. For demo/yusuf/viewer.js, load a scratch copy against a stub three module and stub GLTFLoader to assert loadModel resolves on success, rejects on loader error, rejects when LoadingManager.onError fires for an embedded texture or missing item, and settles once. For the startup path, exercise demo/yusuf/main.js and the index.html classic watchdog with stubbed document, window, location, and module stubs to assert file:// and pre-boot errors display the load-failure sentence, the boot event disarms the watchdog, and synchronous post-boot capture, scene, or model failures reach the load-failure state with input disabled. Keep existing success-path behavior unchanged.
