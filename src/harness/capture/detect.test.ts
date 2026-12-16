import { describe, expect, it, vi } from 'vitest';
import { detectCapture } from './detect.js';
import type { HarnessAutoApprover } from '../auto-approve.js';
import type { HarnessAutoResumer } from '../auto-resume.js';
import type { ScreenCapture } from '../screen.js';

const GATE = ' Do you want to proceed?\n ❯ 1. Yes\n   2. No';

function capture(text: string, settled?: true): ScreenCapture {
  return { text, capturedAt: 0, ...(settled && { settled }) };
}

function fakeApprover(gate: boolean, isStuck = false) {
  return { onCapture: vi.fn(() => gate), isStuck };
}

function fakeResumer(isParked = false) {
  return { onCapture: vi.fn(), isParked };
}

const asApprover = (fake: ReturnType<typeof fakeApprover>) => fake as unknown as HarnessAutoApprover;
const asResumer = (fake: ReturnType<typeof fakeResumer>) => fake as unknown as HarnessAutoResumer;

describe('detectCapture', () => {
  it('feeds a fresh capture to the approver, then the resumer', () => {
    const order: string[] = [];
    const approver = fakeApprover(false);
    const resumer = fakeResumer();
    approver.onCapture.mockImplementation(() => { order.push('approver'); return false; });
    resumer.onCapture.mockImplementation(() => { order.push('resumer'); });
    const frame = capture('screen');

    detectCapture(frame, 'claude', asApprover(approver), asResumer(resumer));

    expect(order).toEqual(['approver', 'resumer']);
    expect(approver.onCapture).toHaveBeenCalledExactlyOnceWith(frame);
    expect(resumer.onCapture).toHaveBeenCalledExactlyOnceWith(frame);
  });

  // The approver's answer wins over the screen: a gate it saw on this frame is a gate, and one it did not
  // is not, whatever the screen-based detector would say.
  it.each([
    { answer: true, text: 'no prompt here' },
    { answer: false, text: GATE },
  ])('takes a fresh capture’s gate from the approver ($answer)', ({ answer, text }) => {
    const observation = detectCapture(capture(text), 'claude', asApprover(fakeApprover(answer)), undefined);
    expect(observation.gate).toBe(answer);
  });

  it('feeds a settled re-read to neither consumer and reads its gate from the screen', () => {
    const approver = fakeApprover(false);
    const resumer = fakeResumer();

    const observation = detectCapture(capture(GATE, true), 'claude', asApprover(approver), asResumer(resumer));

    expect(approver.onCapture).not.toHaveBeenCalled();
    expect(resumer.onCapture).not.toHaveBeenCalled();
    expect(observation.gate).toBe(true);
  });

  it('reads the gate from the screen and counts it stuck when there is no approver', () => {
    expect(detectCapture(capture(GATE), 'claude', undefined, undefined)).toEqual({ gate: true, stuck: true, parked: false });
    expect(detectCapture(capture('no prompt here'), 'claude', undefined, undefined).gate).toBe(false);
  });

  it.each([true, false])('takes stuck from the approver’s state (%s)', (isStuck) => {
    const observation = detectCapture(capture(GATE), 'claude', asApprover(fakeApprover(true, isStuck)), undefined);
    expect(observation.stuck).toBe(isStuck);
  });

  // Read after the resumer has seen the capture, so a limit recognized on this very frame already counts.
  it('takes parked from the resumer as of this capture', () => {
    const resumer = fakeResumer();
    resumer.onCapture.mockImplementation(() => { resumer.isParked = true; });

    expect(detectCapture(capture('limit'), 'codex', undefined, asResumer(resumer)).parked).toBe(true);
  });

  it('is never parked without a resumer', () => {
    expect(detectCapture(capture('limit'), 'codex', undefined, undefined).parked).toBe(false);
  });
});
