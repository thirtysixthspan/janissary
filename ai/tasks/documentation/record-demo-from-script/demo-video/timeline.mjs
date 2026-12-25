const realClock = {
  now: () => Date.now(),
  wait: (ms) => new Promise((resolve) => {
    setTimeout(resolve, ms);
  }),
};

function holdMilliseconds(value, label) {
  if (value === undefined) return 0;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(`${label} must be a finite number of seconds above zero`);
  }
  return value * 1000;
}

export function createTimeline(passages, clipDurationsMs, clock) {
  if (
    clock !== undefined
    && (clock === null || typeof clock.now !== 'function' || typeof clock.wait !== 'function')
  ) {
    throw new Error('createTimeline needs a clock with now() and wait(ms)');
  }
  if (!Array.isArray(passages) || passages.length === 0) {
    throw new Error('createTimeline needs at least one passage');
  }
  const activeClock = clock ?? realClock;

  let durationIndex = 0;
  const normalized = passages.map((passage, passageIndex) => {
    const clips = passage?.clips;
    if (!Array.isArray(clips) || clips.length === 0) {
      throw new Error(`passage ${passageIndex + 1} has no clips`);
    }
    return {
      clips: clips.map((clip) => {
        durationIndex += 1;
        return {
          precedingHoldMs: holdMilliseconds(
            clip?.precedingHold,
            `passage ${passageIndex + 1} clip hold`,
          ),
          durationIndex: durationIndex - 1,
        };
      }),
      trailingHoldMs: holdMilliseconds(
        passage?.trailingHold,
        `passage ${passageIndex + 1} trailing hold`,
      ),
    };
  });
  const clipCount = durationIndex;

  if (!Array.isArray(clipDurationsMs) || clipDurationsMs.length !== clipCount) {
    const got = Array.isArray(clipDurationsMs) ? clipDurationsMs.length : 'no';
    throw new Error(`createTimeline needs ${clipCount} clip durations, got ${got}`);
  }
  const durations = clipDurationsMs.map((duration, index) => {
    if (typeof duration !== 'number' || !Number.isFinite(duration) || duration <= 0) {
      throw new Error(`clip duration ${index + 1} must be a positive finite number of milliseconds`);
    }
    return duration;
  });

  let startEpoch = null;
  let scheduledEnd = null;
  let expectedPassage = 1;
  let finished = false;
  let finishResult = null;
  let finishFailure = null;
  const clipOffsets = [];

  const anchorAt = (reading) => (startEpoch === null ? reading : Math.max(reading, scheduledEnd));

  async function say(passageNumber) {
    if (finished) throw new Error('cannot say after finish');
    if (!Number.isSafeInteger(passageNumber)) {
      throw new TypeError(`passage number must be an integer, got ${String(passageNumber)}`);
    }
    if (passageNumber !== expectedPassage) {
      throw new Error(`expected passage ${expectedPassage}, got ${passageNumber}`);
    }
    if (passageNumber > normalized.length) {
      throw new Error(`passage ${passageNumber} is out of range`);
    }
    const passage = normalized[passageNumber - 1];
    const reading = activeClock.now();
    const startCandidate = startEpoch ?? reading;
    let cursor = anchorAt(reading);
    const offsets = [];
    let firstClipStart = null;
    for (const clip of passage.clips) {
      cursor += clip.precedingHoldMs;
      if (firstClipStart === null) firstClipStart = cursor;
      offsets.push(cursor - startCandidate);
      cursor += durations[clip.durationIndex];
    }
    cursor += passage.trailingHoldMs;
    await activeClock.wait(Math.max(0, firstClipStart - reading));
    startEpoch = startCandidate;
    scheduledEnd = cursor;
    clipOffsets.push(...offsets);
    expectedPassage += 1;
  }

  async function hold(seconds) {
    if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) {
      throw new Error('hold needs a positive finite number of seconds');
    }
    if (finished) throw new Error('cannot hold after finish');
    const reading = activeClock.now();
    const startCandidate = startEpoch ?? reading;
    const holdEnd = anchorAt(reading) + seconds * 1000;
    await activeClock.wait(Math.max(0, holdEnd - reading));
    startEpoch = startCandidate;
    scheduledEnd = holdEnd;
  }

  function finish() {
    if (finishResult !== null) {
      return { start: finishResult.start, endOffset: finishResult.endOffset, clips: [...finishResult.clips] };
    }
    if (finishFailure !== null) throw new Error(finishFailure);
    finished = true;
    try {
      if (startEpoch === null) {
        throw new Error('finish needs a say or hold call to set time zero first');
      }
      if (expectedPassage <= normalized.length) {
        throw new Error(`passage ${expectedPassage} is unspoken`);
      }
      finishResult = {
        start: startEpoch,
        endOffset: Math.max(scheduledEnd, activeClock.now()) - startEpoch,
        clips: [...clipOffsets],
      };
    } catch (error) {
      finishFailure = error instanceof Error ? error.message : String(error);
      throw error;
    }
    return { start: finishResult.start, endOffset: finishResult.endOffset, clips: [...finishResult.clips] };
  }

  function snapshot() {
    return { start: startEpoch, clips: [...clipOffsets] };
  }

  return { say, hold, finish, snapshot };
}
