import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../config.js';
import { sandboxAvailable, sandboxSpawn } from './index.js';

const python = '/usr/bin/python3';
const blender = process.env.BLENDER ?? '/Applications/Blender.app/Contents/MacOS/Blender';

// Prints 1 when Metal hands back a default device and 0 when it returns nil, which is what every
// Metal client, Blender's GPU backend included, sees first.
const metalProbe = `
import ctypes
metal = ctypes.CDLL('/System/Library/Frameworks/Metal.framework/Metal')
metal.MTLCreateSystemDefaultDevice.restype = ctypes.c_void_p
print(1 if metal.MTLCreateSystemDefaultDevice() else 0)
`;

// The scenario that crashed Blender in a workspace before GPU access: an EEVEE render, which has no
// CPU fallback, of the factory scene, written to the path after "--". It compiles Metal shaders, so
// it fails both when no device is found and when the compiler service can't write its cache.
const eeveeRender = `
import bpy, sys
scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE'
scene.render.resolution_x = scene.render.resolution_y = 64
scene.render.filepath = sys.argv[-1]
bpy.ops.render.render(write_still=True)
`;

function hostHasMetal(): boolean {
  if (!sandboxAvailable()) return false;
  try {
    return execFileSync(python, ['-B', '-c', metalProbe], { encoding: 'utf8', stdio: 'pipe' }).trim() === '1';
  } catch {
    return false;
  }
}

function platformEntry(command: string, args: string[], env?: NodeJS.ProcessEnv): string {
  return execFileSync(command, args, { encoding: 'utf8', stdio: 'pipe', env });
}

function identifierValues(registry: string): string[] {
  return ['IOPlatformSerialNumber', 'IOPlatformUUID'].flatMap((key) => {
    const match = new RegExp(`"${key}" = "([^"]+)"`).exec(registry);
    return match ? [match[1]] : [];
  });
}

// Skips on a host with no Metal device outside the sandbox either, such as a virtual machine with no
// GPU, so a skip there says nothing about the profile.
describe.skipIf(!hostHasMetal())('GPU access in a workspace sandbox', () => {
  let root: string;
  let workspaceDir: string;

  beforeEach(() => {
    const temp = path.resolve('temp');
    mkdirSync(temp, { recursive: true });
    root = mkdtempSync(path.join(temp, 'gpu-sandbox-'));
    workspaceDir = path.join(root, 'workspace');
    mkdirSync(workspaceDir);
    mkdirSync(`${workspaceDir}.tmp`);
    loadConfig(root);
  });

  afterEach(() => { rmSync(root, { recursive: true, force: true }); });

  it.each([false, true])('gets a Metal device (offline=%s)', (offline) => {
    const spec = sandboxSpawn({ workspaceDir, offline }, python, ['-B', '-c', metalProbe]);
    const output = execFileSync(spec.command, spec.args, {
      cwd: workspaceDir, env: spec.env, encoding: 'utf8', stdio: 'pipe',
    });
    expect(output.trim()).toBe('1');
  });

  it.skipIf(!existsSync(blender))('renders an EEVEE frame with Blender instead of crashing', () => {
    const userDir = path.join(workspaceDir, 'blender-user');
    const env = {
      ...process.env,
      BLENDER_USER_CONFIG: path.join(userDir, 'config'),
      BLENDER_USER_SCRIPTS: path.join(userDir, 'scripts'),
      BLENDER_USER_DATAFILES: path.join(userDir, 'datafiles'),
      BLENDER_USER_EXTENSIONS: path.join(userDir, 'extensions'),
    };
    for (const dir of [env.BLENDER_USER_CONFIG, env.BLENDER_USER_SCRIPTS, env.BLENDER_USER_DATAFILES, env.BLENDER_USER_EXTENSIONS]) {
      mkdirSync(dir, { recursive: true });
    }
    const image = path.join(workspaceDir, 'eevee.png');
    const spec = sandboxSpawn(
      { workspaceDir },
      blender,
      ['--background', '--factory-startup', '--python-expr', eeveeRender, '--', image],
      env,
    );
    execFileSync(spec.command, spec.args, { cwd: workspaceDir, env: spec.env, stdio: 'pipe', timeout: 170_000 });
    expect(statSync(image).size).toBeGreaterThan(0);
  }, 180_000);

  it('reads the registry but not the hardware identifiers', () => {
    const ioregArgs = ['-rd1', '-c', 'IOPlatformExpertDevice'];
    const outside = platformEntry('/usr/sbin/ioreg', ioregArgs);
    const values = identifierValues(outside);
    expect(values).toHaveLength(2);

    const spec = sandboxSpawn({ workspaceDir }, '/usr/sbin/ioreg', ioregArgs);
    const inside = platformEntry(spec.command, spec.args, spec.env);
    expect(inside).toContain('"model"');
    for (const key of ['"IOPlatformSerialNumber"', '"IOPlatformUUID"', '"serial-number"']) {
      expect(inside).not.toContain(key);
    }
    for (const value of values) expect(inside).not.toContain(value);
  });
});
