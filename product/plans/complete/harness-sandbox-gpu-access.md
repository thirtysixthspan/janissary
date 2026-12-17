# Allow GPU access from every workspace sandbox so Blender and other Metal tools can use the GPU

**Complexity: 3/10** — ~40 added lines in one new profile module, 5 requirements, 7 test scenarios (p=4.74)

## Goal

A process in a workspace sandbox can't use the GPU. On 2026-12-17, Blender 5.3.1 run headless in a workspaced harness tab printed "Could not initialize Metal: no default Metal device available", and its EEVEE and Workbench render engines crashed it in `DRW_gpu_context_create`. Only Cycles on the CPU worked. The harness Seatbelt profile starts from `(deny default)` and allows no IOKit operation, so Metal can't open the GPU's user client or read the registry properties it uses to find the GPU. This change lets every harness sandbox reach the GPU, for shell tabs, harness tabs, and ACP agents, online and offline. It keeps GPU access limited to GPU user clients and keeps the machine's hardware identifiers unreadable. The user asked to "expose all the harness sandboxes to allow access to the GPU for blender".

## Requirements

1. A process in a workspace sandbox, online or offline, gets a Metal device from `MTLCreateSystemDefaultDevice()` on a Mac with a GPU. Today it gets none. (User text: "expose all the harness sandboxes to allow access to the GPU for blender".)
2. Blender run headless in a workspace sandbox renders a frame with its EEVEE engine and exits normally, where today it crashes. (User text: "demostrate correctness of solution by running blender is previously cpu limited scenario as a test".)
3. The harness profile allows opening only GPU and IOSurface user clients, never an arbitrary IOKit service. (User text: "access to the GPU"; Architecture principles §9, local-first security as an enforced invariant.)
4. The machine's serial number and platform UUID stay unreadable from inside a workspace sandbox, as they are today. (Architecture principles §9; existing behavior, Assumption 1.)
5. The e2e browser's profile is unchanged. (User text names "the harness sandboxes"; Assumption 5.)

## Design decisions

- **One shared block in both harness profiles.** The GPU rules live in a new constant, `GPU_ACCESS` in `src/sandbox/gpu.ts`, interpolated into `buildProfile` (`src/sandbox/profile.ts:48`) after `(allow sysctl-read)`. That's the same pattern `BROWSER_PORT_BAND_DENY` follows. Every harness spawn, whether shell, harness PTY, or ACP agent, online or offline, is built from `buildProfile`, so one insertion covers all of them (Assumption 4). Keeping the block in its own module also keeps `profile.ts` under the line limit and gives the rationale a home.
- **IOKit user clients limited to the GPU.** `iokit-open` is allowed only for these:
  - `AGXDeviceUserClient`, the GPU user client on Apple Silicon, the denial both external reports name (Assumption 7).
  - `IOSurfaceRootUserClient` and `IOSurfaceSendRight`, the surfaces Metal allocates GPU buffers through.
  - Connections to `IOAccelerator` services and `IOAccelerationUserClient`, which Chromium's GPU sandbox uses for Intel and AMD GPUs (Assumption 8).

  A bare `(allow iokit-open)`, as the browser profile uses, would let every sandboxed agent open any IOKit service, including input devices. One external report tried the bare rule and rejected it as "far too broad for a security boundary" (Assumption 7).
- **Registry reads allowed, hardware identifiers denied back out.** Metal finds the GPU by reading registry properties such as `MetalPluginName` and `MetalPluginClassName` (Assumption 7), and nothing documents the full set it reads. So `iokit-get-properties` is allowed, as the browser profile already does. Then the `IOPlatformSerialNumber`, `IOPlatformUUID`, and `serial-number` properties are denied after it, since the last matching rule wins. A sandboxed process could not read them before this change, and GPU access doesn't need them.
- **No new mach-lookup rule.** Metal compiles shaders through `com.apple.MTLCompilerService`, and the harness profile already allows every mach lookup except the pasteboard (Assumption 2). Metal's shader cache lands in the per-user cache directory, which is already writable (Assumption 3).
- **The compiler service gets a narrow sandbox extension.** `MTLCompilerService` runs in its own sandbox and writes its module cache into the client's `<cache dir>/<bundle id>/com.apple.metalfe` and `com.apple.gpuarchiver` folders only through a read-write sandbox extension the client issues it. With `file-issue-extension` denied, every shader compile failed (Assumption 10). The profile allows issuing the `com.apple.app-sandbox.read-write` extension class only for paths inside the cache directory whose path contains one of those two folder names, and never through a symlink, as Chromium's and Firefox's Metal sandboxes do.
- **Proof needs an unconfined host.** macOS can't apply a sandbox inside a sandbox (Assumption 6), so the confinement tests that prove requirements 1, 2, and 4 run under `npm run test:sandbox` from a terminal outside any workspace. The server-project unit tests pin the profile text and run in `check-diff`.

## Preserved behavior

1. **Network policy per variant.** The default profile must still allow the network and the offline profile deny it. Regression to prevent: the inserted block shifting or duplicating the network clause. Test: `src/sandbox/index.test.ts` "the offline variant denies network, the default variant allows it".
2. **Rule ordering for secrets.** Secret denies must still come after their carve-ins, and the `$HOME` deny before the read carve-ins. Regression to prevent: the new block landing between them and reordering the file rules. Test: `src/sandbox/index.test.ts` "keeps secret denies after their carve-ins and the $HOME deny before the read carve-ins".
3. **Browser profile operations.** The e2e browser profile must keep its own IOKit and IPC allowances unchanged. Regression to prevent: the browser profile picking up or losing rules through a shared edit. Test: `src/sandbox/browser/profile.test.ts` "allows the operations Chromium needs before it will start".
4. **Filesystem confinement.** A sandboxed process must still be unable to write outside its workspace. Regression to prevent: a profile syntax or ordering error that loosens file rules. Test: `src/sandbox/live.sandbox.test.ts` "denies writing outside the workspace".

## Assumptions

1. The harness profile begins `(deny default)` (`src/sandbox/profile.ts:50`) and contains no `iokit-open` or `iokit-get-properties` rule, so both are denied today. Inside a workspace, `ioreg -c IOAccelerator` lists only `Root` (observed 2026-12-17).
2. The harness profile allows mach lookups broadly: `(allow mach-lookup)` then `(deny mach-lookup (global-name-regex #"^com\.apple\.pboard"))` (`src/sandbox/profile.ts:174-175`).
3. Writes to the per-user cache directory are allowed: `(subpath (param "DARWIN_USER_CACHE_DIR"))` (`src/sandbox/profile.ts:75`).
4. Both harness variants come from one builder: `export const SANDBOX_PROFILE = buildProfile('(allow network*)');` and `export const SANDBOX_PROFILE_OFFLINE = buildProfile('(deny network*)');` (`src/sandbox/profile.ts:203-204`), plus `sandboxProfile(offline, …)` (`src/sandbox/profile.ts:206`), which every confined spawn uses.
5. The e2e browser has its own profile with `(allow iokit-open)` and `(allow iokit-get-properties)` (`src/sandbox/browser/profile.ts:176-177`), selected before the harness path in `sandboxSpawn` (`src/sandbox/index.ts:77`, `if (options.browser) return browserSpawn(…)`).
6. A nested sandbox can't be applied inside a workspace: `sandbox-exec -p '(version 1)(allow default)' /usr/bin/true` fails with `sandbox_apply: Operation not permitted` (observed 2026-12-17, with and without the harness's own command sandbox).
7. Two independent reports reproduce the Metal failure with plain `sandbox-exec` and a `(deny default)` profile. One logged the kernel denial `deny(1) iokit-open-user-client AGXDeviceUserClient`, and rejected a bare `(allow iokit-open)` as "far too broad for a security boundary" (https://github.com/anthropics/sandbox-runtime/issues/560, read 2026-12-17). The other restored Metal with `AGXDeviceUserClient`, `IOSurfaceRootUserClient`, and `com.apple.MTLCompilerService` allowed. It names `iokit-get-properties` and the `MetalPluginName` and `MetalPluginClassName` properties, and it describes the same Blender startup crash in `MTLBackend::metal_is_supported` (https://github.com/openai/codex/issues/16931, read 2026-12-17).
8. Chromium's macOS GPU sandbox allows `(iokit-connection "IOAccelerator")`, `(iokit-user-client-class "IOAccelerationUserClient")`, `(iokit-user-client-class "IOSurfaceRootUserClient")`, and `(iokit-user-client-class "IOSurfaceSendRight")` for WebGL (https://chromium.googlesource.com/chromium/src/+/refs/tags/148.0.7778.97/sandbox/policy/mac/gpu.sb, read 2026-12-17).
9. Confinement tests run only in the opt-in `sandbox` project: `"test:sandbox": "vitest run --project sandbox"` (`package.json:25`), which includes `src/**/*.sandbox.test.{ts,tsx}` (`vitest.config.ts:46`). They skip when Seatbelt is unavailable through `describe.skipIf(!sandboxAvailable())` (`src/sandbox/codex-preferences.sandbox.test.ts:60`).
10. With only the IOKit rules in place, Blender in a workspace found the GPU but every shader compile failed: `unable to open output file '/var/folders/db/…/C/org.blenderfoundation.blender/com.apple.metalfe/…/monolithic_metal.pcm': 'Operation not permitted'`, then a segmentation fault (observed 2026-12-17). Metal issues a sandbox extension for that folder to `MTLCompilerService`, and Seatbelt's `(deny default)` blocks the issue: "sandbox_extension_issue_file failed for /var/folders/.../C//com.azul.zulu.java/com.apple.metalfe: 1 (Operation not permitted)" (https://github.com/modrinth/code/issues/8556, read 2026-12-17). Chromium's `common.sb` defines `allow-metal-shader-cache-extensions-in`, allowing `file-issue-extension` with `(extension-class "com.apple.app-sandbox.read-write")` for the `com.apple.metalfe` and `com.apple.gpuarchiver` subpaths (https://raw.githubusercontent.com/chromium/chromium/main/sandbox/policy/mac/common.sb, read 2026-12-17). Firefox's `SandboxPolicyHWInference.h` does the same with `(require-not (vnode-type SYMLINK))` (https://searchfox.org/firefox-main/source/security/sandbox/mac/SandboxPolicyHWInference.h, read 2026-12-17).

## Existing functionality

1. Constant interpolated into the profile: `BROWSER_PORT_BAND_DENY` (`src/sandbox/browser/ports.ts`, used at `src/sandbox/profile.ts:194`). `GPU_ACCESS` follows the same shape.
2. Confined spawn for tests: `sandboxSpawn(options, command, args, env)` (`src/sandbox/index.ts:65`) returns the `sandbox-exec` invocation the confinement tests run.
3. ctypes probes through `/usr/bin/python3` under the sandbox: `src/sandbox/codex-preferences.sandbox.test.ts:8-27`. The Metal probe reuses that approach.
4. Profile text helpers: `countOccurrences` (`src/sandbox/index.test.ts:44`) for the unit tests.

## Implementation steps

1. **Add the GPU rules.** Create `src/sandbox/gpu.ts` exporting `GPU_ACCESS`, the SBPL text from the design decisions, with comments giving the reason for each rule. Interpolate it in `buildProfile` directly after `(allow sysctl-read)`. Build: `$janissary/scripts/run.mjs check-diff`.
2. **Pin the profile text.** In `src/sandbox/index.test.ts`, add the unit tests below. Build: `$janissary/scripts/run.mjs check-diff`.
3. **Add the confinement test.** Create `src/sandbox/gpu.sandbox.test.ts` with the scenarios below. It can't run inside a workspace (Assumption 6), so check it with lint and type-checking here and run it as Verification describes. Build: `$janissary/scripts/run.mjs check-diff`.
4. **Update the spec and user documentation.** Add a GPU bullet to "IPC and system info" in `product/specs/sandbox.md`. Add a GPU bullet to the list of deliberate exceptions under "What else crosses the boundary" in `documentation/user-documentation/advanced-agents/workspacing.md`, since that list says it names every exception. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/sandbox/index.test.ts` (server project, runs in `check-diff`):
  - Both harness profiles contain `GPU_ACCESS` exactly once (requirement 1).
  - Neither harness profile contains a bare `(allow iokit-open)`, and every `iokit-open` clause names a GPU or IOSurface class or the `IOAccelerator` connection (requirement 3).
  - In both profiles, the identifier deny follows the `iokit-get-properties` allow and names `IOPlatformSerialNumber`, `IOPlatformUUID`, and `serial-number` (requirement 4).
  - Both profiles allow `file-issue-extension` exactly once, for the read-write extension class, refusing symlinks, inside the cache directory, and only for the `com.apple.metalfe` and `com.apple.gpuarchiver` folders (requirement 2, Assumption 10).
- `src/sandbox/gpu.sandbox.test.ts` (sandbox project, `npm run test:sandbox`, unconfined macOS host only):
  - Online and offline, a `/usr/bin/python3` ctypes probe calling `MTLCreateSystemDefaultDevice()` under `sandboxSpawn` gets a device. It skips when the same probe finds no device unsandboxed, as on a host with no GPU (requirement 1).
  - Blender, from `BLENDER` or `/Applications/Blender.app/Contents/MacOS/Blender`, renders a 64-pixel EEVEE frame of the factory scene under `sandboxSpawn`, exits 0, and writes the image. It skips when Blender isn't installed (requirement 2).
  - Under the sandbox, `ioreg -rd1 -c IOPlatformExpertDevice` output doesn't contain the serial number or platform UUID that the same command shows unsandboxed (requirement 4).
- The browser profile tests stay unchanged and passing (requirement 5, Preserved behavior 3).

## Out of scope

- Changing the e2e browser's profile, including narrowing its bare `(allow iokit-open)`.
- A setting to turn GPU access on or off per project or per tab. Every harness sandbox gets it.
- GPU access on non-macOS hosts, where workspaces aren't confined by Seatbelt.
- Other IOKit families, such as the Apple Neural Engine, USB, HID, or audio devices.
- Editing the Three.js Janissary demo plan, which still records the GPU as unavailable in a workspace.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` and confirm lint, type-checking, and the server tests pass, including the new profile tests in `src/sandbox/index.test.ts`.
- From a terminal outside any Janissary workspace, on a Mac with a GPU and Blender installed, run `npm run test:sandbox -- src/sandbox/gpu.sandbox.test.ts src/sandbox/live.sandbox.test.ts` in a checkout of this change. Every test passes, and none of the GPU tests reports a skip. A null Metal device, a Blender crash or nonzero exit, or the serial number appearing in the sandboxed `ioreg` output is a failure.
- Restart Janissary from the updated checkout, open a new workspaced harness or shell tab, and run Blender headless with an EEVEE render of the factory scene, using the command in the Three.js demo plan's "Running Blender" section with `scene.render.engine = 'BLENDER_EEVEE'`. It writes the image without the "Could not initialize Metal" warning. Tabs opened before the restart keep the old profile.
