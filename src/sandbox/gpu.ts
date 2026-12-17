// The profile clauses that let a confined workspaced spawn use the GPU through Metal, so tools such
// as Blender's EEVEE and Workbench renderers work inside a workspace instead of finding no device.
//
// Without them the harness profile's `(deny default)` refuses every IOKit operation. Metal then can
// neither read the registry properties it locates the GPU by (`MetalPluginName`,
// `MetalPluginClassName`) nor open the GPU's user client, so `MTLCreateSystemDefaultDevice()` returns
// nil and Blender crashes during GPU startup. Metal's other needs are already met: its shader compiler
// is an XPC service reached through the profile's broad `mach-lookup` allow, and its shader cache
// lands in the per-user cache directory the profile already makes writable.
//
// `iokit-open` names only GPU and IOSurface user clients rather than allowing IOKit wholesale, as the
// e2e browser's profile does: a bare allow would let every confined agent open any IOKit service,
// input devices included. `AGXDeviceUserClient` is the Apple Silicon GPU, the class the kernel names
// in the denial (anthropics/sandbox-runtime#560, openai/codex#16931). The `IOAccelerator` connection
// and `IOAccelerationUserClient` cover Intel and AMD GPUs, as Chromium's GPU sandbox allows them, and
// the two IOSurface classes carry the buffers Metal allocates.
//
// Registry reads are allowed in full because Metal's set of properties is undocumented, then the
// machine's hardware identifiers are denied back out after them, last match winning. A confined
// process could not read them before GPU access existed, and nothing it needs depends on them.

export const GPU_ACCESS = `; GPU: Metal device discovery and use. See src/sandbox/gpu.ts for why each rule is here.
(allow iokit-get-properties)
(deny iokit-get-properties
  (iokit-property "IOPlatformSerialNumber")
  (iokit-property "IOPlatformUUID")
  (iokit-property "serial-number"))
(allow iokit-open
  (iokit-user-client-class "AGXDeviceUserClient")
  (iokit-connection "IOAccelerator")
  (iokit-user-client-class "IOAccelerationUserClient")
  (iokit-user-client-class "IOSurfaceRootUserClient")
  (iokit-user-client-class "IOSurfaceSendRight"))`;
