<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Add behavioral tests for the page status controller, model loader error paths, and startup failure handling.

Existing Issue: The page text tests only inspect source strings and the studio lifecycle tests use a fake status object, so the status controller transitions and input gating, the model loader's success and failure rejection including LoadingManager.onError, the startup failure path, and the classic pre-module watchdog have no behavioral tests. Severity: 4/10

Existing Risk: 4/10 - A broken status message or hide transition, stuck input gate, or lost load rejection would pass the suite because only manual browser checks exercise these paths.

Proposal Risk: 2/10 - Node tests with DOM and loader stubs pin each transition and error path; production code is likely correct by inspection.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "add status controller, model loader, and startup failure tests". Add Node-level tests to scripts/demo-yusuf.test.mjs using the existing DOM-stub and scratch-module patterns. For demo/yusuf/status.js, create a slot object with initial loading text and both failure data attributes and assert createStatusController restores and keeps the slot visible with loading text, showWebglUnavailable, showLoadFailure, and showContextLost write the exact dataset sentence, unhide the slot, disable input, and notify listeners once on state changes, showRunning hides and clears the slot and enables input, repeated same-state calls do not re-notify, and unsubscribe stops notifications. For demo/yusuf/viewer.js, load a scratch copy against a stub three module and stub GLTFLoader to assert loadModel resolves on success, rejects on loader error, rejects when LoadingManager.onError fires for an embedded texture or missing item, and settles once. For the startup path, exercise demo/yusuf/main.js and the index.html classic watchdog with stubbed document, window, location, and module stubs to assert file:// and pre-boot errors display the load-failure sentence, the boot event disarms the watchdog, and synchronous post-boot capture, scene, or model failures reach the load-failure state with input disabled. Keep existing success-path behavior unchanged.
