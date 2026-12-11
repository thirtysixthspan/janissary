import { mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createController } from '../../controller.js';
import { messageBus } from '../../bus.js';
import { makeTab } from '../../tab/index.js';
import { seedRootTab } from '../../tab/root-tab-test-fixture.js';
import { SystemScheduleStore } from './store.js';
import * as firing from './firing.js';
import { notifySystemShellStartFailure } from './notices.js';
import { runTopicAction } from '../../plugins/topics.js';

const sinks = { emitState: () => {}, sendPty: () => {}, sendPtyExit: () => {} };
const schedule = (id: string, key: string) => ({
  id, key, command: 'script build', script: 'build', spec: 'at 9am', nextRun: Date.now() + 60_000, recurring: false,
});

describe('SystemScheduleManager mutations', () => {
  it('persists distinct keys for repeated names and cancels all name matches or one key', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'system-schedule-owner-'));
    const controller = createController(sinks, root);
    const owner = controller.managers.systemSchedule;
    const first = owner.add(schedule('same', 'ignored')).entry!;
    const second = owner.add(schedule('same', 'ignored')).entry!;
    expect(first.key).not.toBe(second.key);
    expect(owner.cancelByKey(first.key).ok).toBe(true);
    expect(owner.list().map((entry) => entry.key)).toEqual([second.key]);
    expect(owner.cancelByName('same').ok).toBe(true);
    expect(owner.list()).toEqual([]);
    expect(new SystemScheduleStore(root).load()).toEqual({ ok: true, snapshot: { version: 2, entries: [] } });
    void controller.shutdown();
  });

  it('leaves memory and emits nothing when the atomic save cannot write', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'system-schedule-failure-'));
    writeFileSync(path.join(root, '.janissary'), 'not a directory');
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const controller = createController(sinks, root);
    const changed = vi.fn();
    const unsubscribe = messageBus.on('schedules', 'changed', changed);
    expect(controller.managers.systemSchedule.add(schedule('one', 'ignored')).ok).toBe(false);
    expect(controller.managers.systemSchedule.list()).toEqual([]);
    expect(changed).not.toHaveBeenCalled();
    expect(stderr).toHaveBeenCalledWith(expect.stringContaining('System schedules could not save: Unsafe system schedule directory:'));
    unsubscribe.unsubscribe();
    stderr.mockRestore();
    void controller.shutdown();
  });

  it('propagates clear persistence failure before changing either owner and keeps scripts on success', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'system-schedule-aggregate-clear-'));
    const scriptDir = path.join(root, '.janissary', 'scripts');
    mkdirSync(scriptDir, { recursive: true });
    const scriptFile = path.join(scriptDir, 'build.rs');
    writeFileSync(scriptFile, 'npm run build\n');
    const controller = createController(sinks, root);
    const system = controller.managers.systemSchedule;
    const added = system.add(schedule('build', 'unused'));
    if (!added.ok || !added.entry) throw new Error('system schedule was not added');
    seedRootTab(controller.managers.tab);
    controller.managers.schedule.set('janus', [{
      id: 'timer', command: 'help', spec: 'at 9am', nextRun: Date.now() + 60_000, recurring: false,
    }]);
    const save = vi.spyOn(SystemScheduleStore.prototype, 'save')
      .mockReturnValue({ ok: false, kind: 'io', error: new Error('disk full') });

    expect(runTopicAction(controller.managers, { topic: 'schedules', action: 'clear', owner: 'system' }))
      .toBe('could not save system schedules');
    expect(system.list()).toEqual([added.entry]);
    expect(controller.managers.schedule.get('janus')).toHaveLength(1);

    save.mockRestore();
    expect(runTopicAction(controller.managers, { topic: 'schedules', action: 'clear', owner: 'system' })).toBeUndefined();
    expect(system.list()).toEqual([]);
    expect(controller.managers.schedule.get('janus')).toHaveLength(1);
    expect(runTopicAction(controller.managers, { topic: 'schedules', action: 'clear', owner: 'tab' })).toBeUndefined();
    expect(controller.managers.schedule.get('janus')).toEqual([]);
    expect(readFileSync(scriptFile, 'utf8')).toBe('npm run build\n');
    void controller.shutdown();
  });

  it('saves a due firing before appending its contiguous script batch', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'system-schedule-fire-'));
    mkdirSync(path.join(root, '.janissary', 'scripts'), { recursive: true });
    writeFileSync(path.join(root, '.janissary', 'scripts', 'build.rs'), 'first\nsecond\n');
    const controller = createController(sinks, root);
    const system = { ...makeTab('system'), systemShell: true, runtime: { busy: false, context: [], queue: [] } };
    controller.managers.tab.tabs.push(system);
    vi.spyOn(controller.managers.systemShell, 'ensure').mockResolvedValue({ status: 'ok', tab: system });
    const due = { ...schedule('build-now', 'key'), nextRun: 0 };
    const added = controller.managers.systemSchedule.add(due);
    expect(added.ok).toBe(true);

    await controller.managers.systemSchedule.tick(1);

    expect(controller.managers.systemSchedule.list()).toEqual([]);
    expect(system.runtime?.queue).toEqual([
      { line: 'first', origin: { kind: 'system-schedule', scheduleKey: added.ok ? added.entry!.key : '' } },
      { line: 'second', origin: { kind: 'system-schedule', scheduleKey: added.ok ? added.entry!.key : '' } },
    ]);
    expect(new SystemScheduleStore(root).load()).toEqual({ ok: true, snapshot: { version: 2, entries: [] } });
    await controller.shutdown();
  });

  it('advances empty one-shot and recurring runscripts without queue rows or firing notices', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'system-schedule-empty-'));
    const scripts = path.join(root, '.janissary', 'scripts');
    mkdirSync(scripts, { recursive: true });
    writeFileSync(path.join(scripts, 'empty.rs'), '\n# no commands\n');
    const controller = createController(sinks, root);
    const system = { ...makeTab('system'), systemShell: true, runtime: { busy: false, context: [], queue: [] } };
    controller.managers.tab.tabs.push(system);
    vi.spyOn(controller.managers.systemShell, 'ensure').mockResolvedValue({ status: 'ok', tab: system });
    const oneShot = controller.managers.systemSchedule.add({
      ...schedule('once', 'ignored'), command: 'script empty', script: 'empty', nextRun: 0,
    });
    const recurring = controller.managers.systemSchedule.add({
      ...schedule('often', 'ignored'), command: 'script empty', script: 'empty', spec: 'every 1m', nextRun: 0,
      recurring: true, intervalMs: 60_000,
    });
    if (!oneShot.ok || !oneShot.entry || !recurring.ok || !recurring.entry) {
      throw new Error('empty schedules were not added');
    }
    const toast = vi.fn();
    const subscription = messageBus.on('notifications', 'toast', toast);

    await controller.managers.systemSchedule.tick(1);

    expect(controller.managers.systemSchedule.list()).toEqual([{ ...recurring.entry, nextRun: 60_001 }]);
    expect(system.runtime?.queue).toEqual([]);
    expect(toast).not.toHaveBeenCalled();
    subscription.unsubscribe();
    await controller.shutdown();
  });

  it('queues nonempty runscript lines and posts a firing notice', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'system-schedule-nonempty-'));
    mkdirSync(path.join(root, '.janissary', 'scripts'), { recursive: true });
    writeFileSync(path.join(root, '.janissary', 'scripts', 'build.rs'), 'first\nsecond\n');
    const controller = createController(sinks, root);
    const system = { ...makeTab('system'), systemShell: true, runtime: { busy: false, context: [], queue: [] } };
    controller.managers.tab.tabs.push(system);
    vi.spyOn(controller.managers.systemShell, 'ensure').mockResolvedValue({ status: 'ok', tab: system });
    const added = controller.managers.systemSchedule.add({ ...schedule('build', 'ignored'), nextRun: 0 });
    if (!added.ok || !added.entry) throw new Error('schedule was not added');
    const toast = vi.fn();
    const subscription = messageBus.on('notifications', 'toast', toast);

    await controller.managers.systemSchedule.tick(1);

    expect(system.runtime?.queue).toEqual([
      { line: 'first', origin: { kind: 'system-schedule', scheduleKey: added.entry.key } },
      { line: 'second', origin: { kind: 'system-schedule', scheduleKey: added.entry.key } },
    ]);
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({
      message: expect.stringContaining('System schedule build ran'),
    }));
    subscription.unsubscribe();
    await controller.shutdown();
  });

  it('fires same-named due entries independently by key and persists each outcome', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'system-schedule-duplicate-name-fire-'));
    const scripts = path.join(root, '.janissary', 'scripts');
    mkdirSync(scripts, { recursive: true });
    writeFileSync(path.join(scripts, 'recurring.rs'), 'recurring first\nrecurring second\n');
    writeFileSync(path.join(scripts, 'one-shot.rs'), 'one-shot first\none-shot second\n');
    const controller = createController(sinks, root);
    const system = { ...makeTab('system'), systemShell: true, runtime: { busy: false, context: [], queue: [] } };
    controller.managers.tab.tabs.push(system);
    vi.spyOn(controller.managers.systemShell, 'ensure').mockResolvedValue({ status: 'ok', tab: system });
    const recurring = controller.managers.systemSchedule.add({
      ...schedule('same', 'ignored'), script: 'recurring', command: 'script recurring', nextRun: 0,
      recurring: true, intervalMs: 60_000,
    });
    const oneShot = controller.managers.systemSchedule.add({
      ...schedule('same', 'ignored'), script: 'one-shot', command: 'script one-shot', nextRun: 0,
    });
    if (!recurring.ok || !recurring.entry || !oneShot.ok || !oneShot.entry) {
      throw new Error('same-named schedules were not added');
    }
    expect(recurring.entry.key).not.toBe(oneShot.entry.key);

    await controller.managers.systemSchedule.tick(1);

    expect(system.runtime?.queue).toEqual([
      { line: 'recurring first', origin: { kind: 'system-schedule', scheduleKey: recurring.entry.key } },
      { line: 'recurring second', origin: { kind: 'system-schedule', scheduleKey: recurring.entry.key } },
      { line: 'one-shot first', origin: { kind: 'system-schedule', scheduleKey: oneShot.entry.key } },
      { line: 'one-shot second', origin: { kind: 'system-schedule', scheduleKey: oneShot.entry.key } },
    ]);
    const persisted = { ...recurring.entry, nextRun: 60_001 };
    expect(controller.managers.systemSchedule.list()).toEqual([persisted]);
    expect(new SystemScheduleStore(root).load()).toEqual({ ok: true, snapshot: { version: 2, entries: [persisted] } });
    await controller.shutdown();
  });

  it('keeps due entries and the persisted snapshot when boot recovery cannot save', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'system-schedule-boot-save-'));
    const store = new SystemScheduleStore(root);
    const due = { ...schedule('missed', 'due-key'), nextRun: 0 };
    expect(store.save({ version: 1, entries: [due] }).ok).toBe(true);
    const controller = createController(sinks, root);
    const toast = vi.fn();
    const subscription = messageBus.on('notifications', 'toast', toast);
    vi.spyOn(SystemScheduleStore.prototype, 'save').mockReturnValue({ ok: false, kind: 'io', error: new Error('disk full') });

    controller.managers.systemSchedule.load(1);
    await controller.managers.systemSchedule.tick(2);

    expect(controller.managers.systemSchedule.list()).toEqual([due]);
    expect(store.load()).toEqual({ ok: true, snapshot: { version: 1, entries: [due] } });
    expect(toast).not.toHaveBeenCalled();
    subscription.unsubscribe();
    vi.restoreAllMocks();
    await controller.shutdown();
  });

  it.each([
    ['invalid data', { version: 1, entries: [{ key: 'bad' }] }],
    ['unsupported version', { version: 3, entries: [] }],
  ])('ignores %s without rewriting it or accepting new schedules', (_label, snapshot) => {
    const root = mkdtempSync(path.join(tmpdir(), 'system-schedule-load-error-'));
    const directory = path.join(root, '.janissary');
    mkdirSync(directory);
    const file = path.join(directory, 'system-schedules.json');
    writeFileSync(file, JSON.stringify(snapshot));
    const controller = createController(sinks, root);
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const original = readFileSync(file, 'utf8');

    controller.managers.systemSchedule.load(1);

    expect(controller.managers.systemSchedule.list()).toEqual([]);
    expect(readFileSync(file, 'utf8')).toBe(original);
    if (snapshot.version === 3) {
      expect(controller.managers.systemSchedule.add(schedule('new', 'ignored')).ok).toBe(false);
      expect(readFileSync(file, 'utf8')).toBe(original);
      expect(stderr).toHaveBeenCalledTimes(2);
    } else {
      expect(controller.managers.systemSchedule.add(schedule('new', 'ignored')).ok).toBe(true);
      expect(new SystemScheduleStore(root).load().ok).toBe(true);
      expect(stderr).toHaveBeenCalledOnce();
    }
    stderr.mockRestore();
    void controller.shutdown();
  });

  it('leaves unreadable scripts due and independently fires another due key', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'system-schedule-independent-'));
    const scripts = path.join(root, '.janissary', 'scripts');
    mkdirSync(scripts, { recursive: true });
    writeFileSync(path.join(scripts, 'good.rs'), 'run good\n');
    writeFileSync(path.join(scripts, 'source.rs'), 'must not run\n');
    symlinkSync(path.join(scripts, 'source.rs'), path.join(scripts, 'unsafe.rs'));
    const controller = createController(sinks, root);
    const system = { ...makeTab('system'), systemShell: true, runtime: { busy: false, context: [], queue: [] } };
    controller.managers.tab.tabs.push(system);
    vi.spyOn(controller.managers.systemShell, 'ensure').mockResolvedValue({ status: 'ok', tab: system });
    const unreadableInput = { ...schedule('unsafe', 'unused'), script: 'unsafe', command: 'script unsafe', nextRun: 0 };
    const readableInput = { ...schedule('good', 'unused'), script: 'good', command: 'script good', nextRun: 0 };
    const unreadable = controller.managers.systemSchedule.add(unreadableInput);
    const readable = controller.managers.systemSchedule.add(readableInput);
    const toast = vi.fn();
    const subscription = messageBus.on('notifications', 'toast', toast);

    await controller.managers.systemSchedule.tick(1);

    expect(unreadable.ok && readable.ok).toBe(true);
    const unreadableEntry = controller.managers.systemSchedule.list()[0];
    expect(controller.managers.systemSchedule.list()).toEqual([unreadableEntry]);
    expect(new SystemScheduleStore(root).load()).toEqual({ ok: true, snapshot: { version: 2, entries: [unreadableEntry] } });
    expect(system.runtime?.queue).toEqual([{ line: 'run good', origin: { kind: 'system-schedule', scheduleKey: readable.ok ? readable.entry!.key : '' } }]);
    expect(toast).toHaveBeenCalledOnce();
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining('System schedule good ran') }));
    subscription.unsubscribe();
    await controller.shutdown();
  });

  it('removes a missing one-shot only after saving and posts its notice', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'system-schedule-missing-'));
    const controller = createController(sinks, root);
    controller.managers.tab.tabs.push({
      ...makeTab('system'), systemShell: true, runtime: { busy: false, context: [], queue: [] },
    });
    const entry = controller.managers.systemSchedule.add({ ...schedule('missing', 'unused'), nextRun: 0 });
    if (!entry.ok || !entry.entry) throw new Error('schedule was not added');
    const toast = vi.fn();
    const snapshotsAtNotice: ReturnType<SystemScheduleStore['load']>[] = [];
    const subscription = messageBus.on('notifications', 'toast', (event) => {
      toast(event);
      snapshotsAtNotice.push(new SystemScheduleStore(root).load());
    });

    await controller.managers.systemSchedule.tick(1);

    expect(controller.managers.systemSchedule.list()).toEqual([]);
    expect(new SystemScheduleStore(root).load()).toEqual({ ok: true, snapshot: { version: 2, entries: [] } });
    expect(snapshotsAtNotice).toEqual([{ ok: true, snapshot: { version: 2, entries: [] } }]);
    expect(controller.managers.tab.byLabel('system')?.runtime?.queue).toEqual([]);
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({
      message: expect.stringContaining('System schedule missing could not run: script ".janissary/scripts/build.rs" is missing.'),
    }));
    subscription.unsubscribe();
    await controller.shutdown();
  });

  it('retries a due key after shell preparation fails and cancellation wins deferred preparation', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'system-schedule-retry-'));
    mkdirSync(path.join(root, '.janissary', 'scripts'), { recursive: true });
    writeFileSync(path.join(root, '.janissary', 'scripts', 'build.rs'), 'first\n');
    const controller = createController(sinks, root);
    const system = { ...makeTab('system'), systemShell: true, runtime: { busy: false, context: [], queue: [] } };
    controller.managers.tab.tabs.push(system);
    const toast = vi.fn();
    const subscription = messageBus.on('notifications', 'toast', toast);
    const ensure = vi.spyOn(controller.managers.systemShell, 'ensure')
      .mockImplementationOnce(async () => {
        const reason = new Error('not ready');
        notifySystemShellStartFailure(controller.managers, reason);
        return { status: 'failed', reason };
      })
      .mockResolvedValue({ status: 'ok', tab: system });
    const added = controller.managers.systemSchedule.add({ ...schedule('build', 'unused'), nextRun: 0 });
    if (!added.ok || !added.entry) throw new Error('schedule was not added');
    const due = added.entry;

    await controller.managers.systemSchedule.tick(1);
    expect(controller.managers.systemSchedule.list()).toEqual([due]);
    expect(system.runtime?.queue).toEqual([]);
    expect(new SystemScheduleStore(root).load()).toEqual({ ok: true, snapshot: { version: 2, entries: [due] } });
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ message: 'System shell could not start: not ready.' }));
    await controller.managers.systemSchedule.tick(2);
    expect(controller.managers.systemSchedule.list()).toEqual([]);
    expect(system.runtime?.queue).toEqual([{ line: 'first', origin: { kind: 'system-schedule', scheduleKey: due.key } }]);

    const gate = Promise.withResolvers<{ lines: string[]; entry: undefined; missing: false }>();
    vi.spyOn(firing, 'fireSystemBatch').mockReturnValueOnce(gate.promise);
    const secondResult = controller.managers.systemSchedule.add({ ...schedule('second', 'unused'), nextRun: 0 });
    if (!secondResult.ok || !secondResult.entry) throw new Error('schedule was not added');
    const second = secondResult.entry;
    const firingTick = controller.managers.systemSchedule.tick(3);
    await Promise.resolve();
    expect(controller.managers.systemSchedule.cancelByKey(second.key).ok).toBe(true);
    gate.resolve({ lines: ['stale'], entry: undefined, missing: false });
    await firingTick;
    expect(controller.managers.systemSchedule.list()).toEqual([]);
    expect(system.runtime?.queue).toHaveLength(1);
    expect(new SystemScheduleStore(root).load()).toEqual({ ok: true, snapshot: { version: 2, entries: [] } });
    expect(ensure).toHaveBeenCalledTimes(2);
    subscription.unsubscribe();
    vi.restoreAllMocks();
    await controller.shutdown();
  });

  it('does not enqueue after disposal during deferred shell preparation', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'system-schedule-dispose-'));
    mkdirSync(path.join(root, '.janissary', 'scripts'), { recursive: true });
    writeFileSync(path.join(root, '.janissary', 'scripts', 'build.rs'), 'stale\n');
    const controller = createController(sinks, root);
    const system = { ...makeTab('system'), systemShell: true, runtime: { busy: false, context: [], queue: [] } };
    controller.managers.tab.tabs.push(system);
    const gate = Promise.withResolvers<{ status: 'ok'; tab: typeof system }>();
    vi.spyOn(controller.managers.systemShell, 'ensure').mockReturnValue(gate.promise);
    const result = controller.managers.systemSchedule.add({ ...schedule('build', 'unused'), nextRun: 0 });
    if (!result.ok || !result.entry) throw new Error('schedule was not added');
    const due = result.entry;
    const ticking = controller.managers.systemSchedule.tick(1);
    await Promise.resolve();
    const disposing = controller.managers.systemSchedule.dispose();
    gate.resolve({ status: 'ok', tab: system });
    await Promise.all([ticking, disposing]);

    expect(system.runtime?.queue).toEqual([]);
    expect(controller.managers.systemSchedule.list()).toEqual([due]);
    expect(new SystemScheduleStore(root).load()).toEqual({ ok: true, snapshot: { version: 2, entries: [due] } });
    await controller.shutdown();
  });

  it('refuses a scheduled line disabled after it was queued', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'system-schedule-disabled-'));
    mkdirSync(path.join(root, '.janissary', 'scripts'), { recursive: true });
    writeFileSync(path.join(root, '.janissary', 'scripts', 'clear.rs'), 'clear\n');
    const controller = createController(sinks, root);
    const system = { ...makeTab('system'), systemShell: true, runtime: { busy: false, context: [], queue: [] } };
    controller.managers.tab.tabs.push(system);
    vi.spyOn(controller.managers.systemShell, 'ensure').mockResolvedValue({ status: 'ok', tab: system });
    const added = controller.managers.systemSchedule.add({
      ...schedule('clear', 'ignored'), command: 'script clear', script: 'clear', nextRun: 0,
    });
    if (!added.ok || !added.entry) throw new Error('schedule was not added');

    await controller.managers.systemSchedule.tick(1);
    expect(system.runtime?.queue).toHaveLength(1);
    writeFileSync(path.join(root, '.janissary', 'commands.json'), '{"clear":{"enabled":false}}');
    controller.managers.nativeCommandSettings.refresh();
    controller.managers.tab.append('system', { input: '', output: 'kept' });

    await expect(controller.managers.command.dispatchQueuedLine('system', 'clear')).resolves.toEqual({
      dispatched: true, output: 'Command is disabled: clear.',
    });
    expect(system.log).toEqual([
      { input: '', output: 'kept' },
      { input: 'clear', output: 'Command is disabled: clear.' },
    ]);
    await controller.shutdown();
  });

  it('pauseByKey flags a recurring entry without changing its other fields and saves version 2', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'system-schedule-pause-fields-'));
    const controller = createController(sinks, root);
    const system = controller.managers.systemSchedule;
    const added = system.add({
      ...schedule('morning', 'ignored'), command: 'script morning', script: 'morning',
      spec: 'every 1m', recurring: true, intervalMs: 60_000, nextRun: 1_800_000_000_000,
    });
    if (!added.ok || !added.entry) throw new Error('schedule was not added');
    const original = added.entry;

    expect(system.pauseByKey(original.key)).toEqual({ ok: true });

    const paused = { ...original, paused: true };
    expect(system.list()).toEqual([paused]);
    expect(new SystemScheduleStore(root).load()).toEqual({ ok: true, snapshot: { version: 2, entries: [paused] } });
    void controller.shutdown();
  });

  it('pauseByName pauses every same-id recurring entry and leaves other ids untouched', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'system-schedule-pause-name-'));
    const controller = createController(sinks, root);
    const system = controller.managers.systemSchedule;
    const first = system.add({
      ...schedule('morning', 'ignored'), command: 'script first', script: 'first', spec: 'every 1m',
      recurring: true, intervalMs: 60_000, nextRun: 1_800_000_000_000,
    });
    const second = system.add({
      ...schedule('morning', 'ignored'), command: 'script second', script: 'second', spec: 'every 1m',
      recurring: true, intervalMs: 60_000, nextRun: 1_800_000_006_000,
    });
    const other = system.add({
      ...schedule('evening', 'ignored'), command: 'script other', script: 'other', nextRun: 1_800_000_012_000,
    });
    if (!first.ok || !first.entry || !second.ok || !second.entry || !other.ok || !other.entry) {
      throw new Error('schedules were not added');
    }

    expect(system.pauseByName('morning')).toEqual({ ok: true });

    const expected = [
      { ...first.entry, paused: true },
      { ...second.entry, paused: true },
      other.entry,
    ];
    expect(system.list()).toEqual(expected);
    expect(new SystemScheduleStore(root).load()).toEqual({ ok: true, snapshot: { version: 2, entries: expected } });
    void controller.shutdown();
  });

  it('does not fire a paused due entry on tick', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'system-schedule-pause-tick-'));
    const scripts = path.join(root, '.janissary', 'scripts');
    mkdirSync(scripts, { recursive: true });
    writeFileSync(path.join(scripts, 'build.rs'), 'run\n');
    const controller = createController(sinks, root);
    const system = { ...makeTab('system'), systemShell: true, runtime: { busy: false, context: [], queue: [] } };
    controller.managers.tab.tabs.push(system);
    const ensure = vi.spyOn(controller.managers.systemShell, 'ensure').mockResolvedValue({ status: 'ok', tab: system });
    const added = controller.managers.systemSchedule.add({
      ...schedule('build', 'ignored'), spec: 'every 1m', recurring: true, intervalMs: 60_000, nextRun: 0,
    });
    if (!added.ok || !added.entry) throw new Error('schedule was not added');
    expect(controller.managers.systemSchedule.pauseByKey(added.entry.key).ok).toBe(true);
    const paused = { ...added.entry, paused: true };

    await controller.managers.systemSchedule.tick(1);

    expect(controller.managers.systemSchedule.list()).toEqual([paused]);
    expect(system.runtime?.queue).toEqual([]);
    expect(ensure).not.toHaveBeenCalled();
    expect(new SystemScheduleStore(root).load()).toEqual({ ok: true, snapshot: { version: 2, entries: [paused] } });
    await controller.shutdown();
  });

  it('stops a deferred firing and appends nothing when a pause is committed during shell preparation', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'system-schedule-pause-deferred-'));
    const scripts = path.join(root, '.janissary', 'scripts');
    mkdirSync(scripts, { recursive: true });
    writeFileSync(path.join(scripts, 'build.rs'), 'stale\n');
    const controller = createController(sinks, root);
    const system = { ...makeTab('system'), systemShell: true, runtime: { busy: false, context: [], queue: [] } };
    controller.managers.tab.tabs.push(system);
    const toast = vi.fn();
    const subscription = messageBus.on('notifications', 'toast', toast);
    const gate = Promise.withResolvers<{ lines: string[]; entry: undefined; missing: false }>();
    vi.spyOn(firing, 'fireSystemBatch').mockReturnValueOnce(gate.promise);
    const added = controller.managers.systemSchedule.add({
      ...schedule('build', 'ignored'), spec: 'every 1m', recurring: true, intervalMs: 60_000, nextRun: 0,
    });
    if (!added.ok || !added.entry) throw new Error('schedule was not added');
    const due = added.entry;
    const ticking = controller.managers.systemSchedule.tick(1);
    await Promise.resolve();
    expect(controller.managers.systemSchedule.pauseByKey(due.key).ok).toBe(true);
    gate.resolve({ lines: ['stale'], entry: undefined, missing: false });
    await ticking;

    const paused = { ...due, paused: true };
    expect(controller.managers.systemSchedule.list()).toEqual([paused]);
    expect(system.runtime?.queue).toEqual([]);
    expect(toast).not.toHaveBeenCalled();
    expect(new SystemScheduleStore(root).load()).toEqual({ ok: true, snapshot: { version: 2, entries: [paused] } });
    subscription.unsubscribe();
    vi.restoreAllMocks();
    await controller.shutdown();
  });

  it('keeps the resumed occurrence when the old shell preparation finishes', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'system-schedule-resume-deferred-'));
    const scripts = path.join(root, '.janissary', 'scripts');
    mkdirSync(scripts, { recursive: true });
    writeFileSync(path.join(scripts, 'build.rs'), 'stale\n');
    const controller = createController(sinks, root);
    const owner = controller.managers.systemSchedule;
    const system = { ...makeTab('system'), systemShell: true, runtime: { busy: false, context: [], queue: [] } };
    controller.managers.tab.tabs.push(system);
    const gate = Promise.withResolvers<{ status: 'ok'; tab: typeof system }>();
    const ensure = vi.spyOn(controller.managers.systemShell, 'ensure').mockReturnValueOnce(gate.promise);
    const added = owner.add({
      ...schedule('build', 'unused'), spec: 'every 1m', recurring: true, intervalMs: 60_000, nextRun: 0,
    });
    if (!added.ok || !added.entry) throw new Error('schedule was not added');
    const toast = vi.fn();
    const subscription = messageBus.on('notifications', 'toast', toast);

    const ticking = owner.tick(1);
    await Promise.resolve();
    try {
      expect(ensure).toHaveBeenCalledOnce();
      expect(owner.pauseByKey(added.entry.key).ok).toBe(true);
      expect(owner.resumeByKey(added.entry.key).ok).toBe(true);
      const resumed = owner.list()[0];
      expect(resumed.nextRun).toBeGreaterThan(60_001);

      gate.resolve({ status: 'ok', tab: system });
      await ticking;

      expect(owner.list()).toEqual([resumed]);
      expect(new SystemScheduleStore(root).load()).toEqual({ ok: true, snapshot: { version: 2, entries: [resumed] } });
      expect(system.runtime.queue).toEqual([]);
      expect(toast).not.toHaveBeenCalled();
    } finally {
      gate.resolve({ status: 'ok', tab: system });
      subscription.unsubscribe();
      await controller.shutdown();
    }
  });

  it('skips preparation of a superseded occurrence while an unrelated due batch still fires', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'system-schedule-resume-waiting-'));
    const scripts = path.join(root, '.janissary', 'scripts');
    mkdirSync(scripts, { recursive: true });
    writeFileSync(path.join(scripts, 'build.rs'), 'run\n');
    const controller = createController(sinks, root);
    const owner = controller.managers.systemSchedule;
    const system = { ...makeTab('system'), systemShell: true, runtime: { busy: false, context: [], queue: [] } };
    controller.managers.tab.tabs.push(system);
    const gate = Promise.withResolvers<{ status: 'ok'; tab: typeof system }>();
    const ensure = vi.spyOn(controller.managers.systemShell, 'ensure')
      .mockReturnValueOnce(gate.promise)
      .mockResolvedValue({ status: 'ok', tab: system });
    const first = owner.add({ ...schedule('first', 'unused'), nextRun: 0 });
    const second = owner.add({
      ...schedule('second', 'unused'), spec: 'every 1m', recurring: true, intervalMs: 60_000, nextRun: 0,
    });
    if (!first.ok || !first.entry || !second.ok || !second.entry) throw new Error('schedules were not added');

    const ticking = owner.tick(1);
    await Promise.resolve();
    try {
      expect(ensure).toHaveBeenCalledOnce();
      expect(owner.pauseByKey(second.entry.key).ok).toBe(true);
      expect(owner.resumeByKey(second.entry.key).ok).toBe(true);
      const resumed = owner.list()[1];

      gate.resolve({ status: 'ok', tab: system });
      await ticking;

      expect(ensure).toHaveBeenCalledOnce();
      expect(owner.list()).toEqual([resumed]);
      expect(system.runtime.queue).toEqual([{ line: 'run', origin: { kind: 'system-schedule', scheduleKey: first.entry.key } }]);
    } finally {
      gate.resolve({ status: 'ok', tab: system });
      await controller.shutdown();
    }
  });

  it('resumeByKey clears the flag, sets a future nextRun, and does not replay the paused gap', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'system-schedule-resume-'));
    const scripts = path.join(root, '.janissary', 'scripts');
    mkdirSync(scripts, { recursive: true });
    writeFileSync(path.join(scripts, 'build.rs'), 'run\n');
    const controller = createController(sinks, root);
    const system = { ...makeTab('system'), systemShell: true, runtime: { busy: false, context: [], queue: [] } };
    controller.managers.tab.tabs.push(system);
    vi.spyOn(controller.managers.systemShell, 'ensure').mockResolvedValue({ status: 'ok', tab: system });
    const added = controller.managers.systemSchedule.add({
      ...schedule('build', 'ignored'), command: 'script build', script: 'build',
      spec: 'every 1m', recurring: true, intervalMs: 60_000, nextRun: 0,
    });
    if (!added.ok || !added.entry) throw new Error('schedule was not added');
    expect(controller.managers.systemSchedule.pauseByKey(added.entry.key).ok).toBe(true);
    const before = Date.now();
    expect(controller.managers.systemSchedule.resumeByKey(added.entry.key)).toEqual({ ok: true });
    const resumed = controller.managers.systemSchedule.list()[0];
    expect(resumed.paused).toBeUndefined();
    expect(resumed.nextRun).toBeGreaterThan(before);
    expect(resumed.nextRun).toBeLessThanOrEqual(Date.now() + 60_000);

    await controller.managers.systemSchedule.tick(Date.now());

    expect(controller.managers.systemSchedule.list()).toEqual([resumed]);
    expect(system.runtime?.queue).toEqual([]);
    expect(new SystemScheduleStore(root).load()).toEqual({ ok: true, snapshot: { version: 2, entries: [resumed] } });
    await controller.shutdown();
  });

  it('resumeByName clears the paused flag, sets a future nextRun, and saves the resumed entry', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'system-schedule-resume-name-'));
    const controller = createController(sinks, root);
    const system = controller.managers.systemSchedule;
    const added = system.add({
      ...schedule('morning', 'ignored'), command: 'script morning', script: 'morning', spec: 'every 1m',
      recurring: true, intervalMs: 60_000, nextRun: 0,
    });
    if (!added.ok || !added.entry) throw new Error('schedule was not added');
    expect(system.pauseByName('morning')).toEqual({ ok: true });

    const before = Date.now();
    expect(system.resumeByName('morning')).toEqual({ ok: true });
    const resumed = system.list()[0];
    expect(resumed.paused).toBeUndefined();
    expect(resumed.nextRun).toBeGreaterThan(before);
    expect(resumed.nextRun).toBeLessThanOrEqual(Date.now() + 60_000);

    expect(new SystemScheduleStore(root).load()).toEqual({ ok: true, snapshot: { version: 2, entries: [resumed] } });
    void controller.shutdown();
  });

  it('does not call save when pausing an already-paused or resuming an active entry', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'system-schedule-pause-nosave-'));
    const controller = createController(sinks, root);
    const system = controller.managers.systemSchedule;
    const added = system.add({
      ...schedule('morning', 'ignored'), spec: 'every 1m', recurring: true, intervalMs: 60_000,
      nextRun: 1_800_000_000_000,
    });
    if (!added.ok || !added.entry) throw new Error('schedule was not added');
    expect(system.pauseByKey(added.entry.key).ok).toBe(true);
    const save = vi.spyOn(SystemScheduleStore.prototype, 'save');
    save.mockClear();

    expect(system.pauseByKey(added.entry.key)).toEqual({ ok: true });
    expect(system.pauseByName('morning')).toEqual({ ok: true });
    expect(save).not.toHaveBeenCalled();
    expect(system.resumeByKey('missing')).toEqual({ ok: true });
    expect(save).not.toHaveBeenCalled();

    expect(system.resumeByKey(added.entry.key).ok).toBe(true);
    expect(save).toHaveBeenCalledOnce();
    save.mockClear();
    expect(system.resumeByName('morning')).toEqual({ ok: true });
    expect(save).not.toHaveBeenCalled();
    save.mockRestore();
    void controller.shutdown();
  });

  it('leaves memory and the store unchanged when a pause cannot be saved', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'system-schedule-pause-failsave-'));
    const controller = createController(sinks, root);
    const system = controller.managers.systemSchedule;
    const added = system.add({
      ...schedule('morning', 'ignored'), spec: 'every 1m', recurring: true, intervalMs: 60_000,
      nextRun: 1_800_000_000_000,
    });
    if (!added.ok || !added.entry) throw new Error('schedule was not added');
    const active = system.list();
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    vi.spyOn(SystemScheduleStore.prototype, 'save').mockReturnValue({ ok: false, kind: 'io', error: new Error('disk full') });

    expect(system.pauseByKey(added.entry.key)).toEqual({ ok: false, error: 'could not save system schedules' });

    expect(system.list()).toEqual(active);
    expect(new SystemScheduleStore(root).load()).toEqual({ ok: true, snapshot: { version: 2, entries: active } });
    expect(stderr).toHaveBeenCalledWith(expect.stringContaining('System schedules could not save:'));
    vi.restoreAllMocks();
    void controller.shutdown();
  });

  it('does not pause a one-shot schedule', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'system-schedule-pause-oneshot-'));
    const controller = createController(sinks, root);
    const system = controller.managers.systemSchedule;
    const added = system.add({ ...schedule('once', 'ignored'), nextRun: 1_800_000_000_000 });
    if (!added.ok || !added.entry) throw new Error('schedule was not added');
    const save = vi.spyOn(SystemScheduleStore.prototype, 'save');
    save.mockClear();

    expect(system.pauseByKey(added.entry.key)).toEqual({ ok: true });
    expect(system.pauseByName('once')).toEqual({ ok: true });
    expect(save).not.toHaveBeenCalled();
    expect(system.list()).toEqual([added.entry]);

    save.mockRestore();
    void controller.shutdown();
  });

  it('keeps a paused entry and all its fields when reloaded from the same store', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'system-schedule-pause-reload-'));
    const first = createController(sinks, root);
    const added = first.managers.systemSchedule.add({
      ...schedule('morning', 'ignored'), command: 'script morning', script: 'morning',
      spec: 'every 1m', recurring: true, intervalMs: 60_000, nextRun: 0,
    });
    if (!added.ok || !added.entry) throw new Error('schedule was not added');
    expect(first.managers.systemSchedule.pauseByKey(added.entry.key).ok).toBe(true);
    const paused = { ...added.entry, paused: true };
    void first.shutdown();

    const reloaded = createController(sinks, root);
    reloaded.managers.systemSchedule.load();
    expect(reloaded.managers.systemSchedule.list()).toEqual([paused]);
    expect(reloaded.managers.systemSchedule.pauseByKey(added.entry.key)).toEqual({ ok: true });
    expect(new SystemScheduleStore(root).load()).toEqual({ ok: true, snapshot: { version: 2, entries: [paused] } });
    void reloaded.shutdown();
  });
});
