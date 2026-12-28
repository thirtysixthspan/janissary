const VALID_HOLD = /^\[hold[ \t]+(\d+(?:\.\d+)?)s\]/;
const FENCE_MARKER = /^ {0,3}(`{3,}|~{3,})/;
const PASSAGE_MARKER = /^ {0,3}> ?/;
const PASSAGE_LINE = /^ {0,3}>/;
const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*))?$/;
const LABEL_LINE = /^ {0,3}(Voice|Model):(.*)$/;
const BLANK_LINE = /^\s*$/;
const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*:/;
const PUNCTUATION = new Set('!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~');

function collapseWhitespace(text) {
  return text.replaceAll(/\s+/g, ' ').trim();
}

function backtickRunEnd(text, start) {
  let end = start;
  while (text[end] === '`') end += 1;
  return end;
}

function codeSpanClose(text, contentStart, runLength) {
  let index = contentStart;
  while (index < text.length) {
    if (text[index] === '`') {
      const end = backtickRunEnd(text, index);
      if (end - index === runLength) return end;
      index = end;
    } else {
      index += 1;
    }
  }
  return -1;
}

function underscoreRun(text, start) {
  let end = start;
  while (text[end] === '_') end += 1;
  const before = start === 0 ? '' : text[start - 1];
  const after = end >= text.length ? '' : text[end];
  const wordCharacter = /[\p{L}\p{N}_]/u;
  const opens = !wordCharacter.test(before) && after !== '' && !/\s/.test(after);
  const closes = !wordCharacter.test(after) && before !== '' && !/\s/.test(before);
  return { end, isEmphasis: opens || closes };
}

function flattenInline(text) {
  let out = '';
  let index = 0;
  while (index < text.length) {
    const char = text[index];
    if (char === '\\' && PUNCTUATION.has(text[index + 1] ?? '')) {
      out += text[index + 1];
      index += 2;
      continue;
    }
    if (char === '`') {
      const runEnd = backtickRunEnd(text, index);
      const closeEnd = codeSpanClose(text, runEnd, runEnd - index);
      if (closeEnd === -1) {
        out += text.slice(index, runEnd);
        index = runEnd;
      } else {
        out += text.slice(runEnd, closeEnd - (runEnd - index));
        index = closeEnd;
      }
      continue;
    }
    if (char === '_') {
      const run = underscoreRun(text, index);
      if (!run.isEmphasis) out += text.slice(index, run.end);
      index = run.end;
      continue;
    }
    if (char === '*') {
      while (text[index] === '*') index += 1;
      continue;
    }
    if (char === '~' && text[index + 1] === '~') {
      index += 2;
      continue;
    }
    out += char;
    index += 1;
  }
  return out;
}

function linkTextClose(text, bracketIndex) {
  let depth = 0;
  let index = bracketIndex + 1;
  while (index < text.length) {
    const char = text[index];
    if (char === '\\' && PUNCTUATION.has(text[index + 1] ?? '')) {
      index += 2;
      continue;
    }
    if (char === '`') {
      const runEnd = backtickRunEnd(text, index);
      const closeEnd = codeSpanClose(text, runEnd, runEnd - index);
      index = closeEnd === -1 ? runEnd : closeEnd;
      continue;
    }
    if (char === '[') {
      depth += 1;
      index += 1;
      continue;
    }
    if (char === ']') {
      if (depth === 0) return index;
      depth -= 1;
    }
    index += 1;
  }
  return -1;
}

function resolveDestinationEscapes(text) {
  let out = '';
  let index = 0;
  while (index < text.length) {
    if (text[index] === '\\' && PUNCTUATION.has(text[index + 1] ?? '')) {
      out += text[index + 1];
      index += 2;
    } else {
      out += text[index];
      index += 1;
    }
  }
  return out;
}

function parseDestination(inside) {
  const trimmed = inside.trimStart();
  if (trimmed.startsWith('<')) {
    let index = 1;
    while (index < trimmed.length) {
      if (trimmed[index] === '\\' && PUNCTUATION.has(trimmed[index + 1] ?? '')) {
        index += 2;
        continue;
      }
      if (trimmed[index] === '>') return resolveDestinationEscapes(trimmed.slice(1, index));
      index += 1;
    }
  }
  const token = /^\S*/.exec(trimmed);
  return resolveDestinationEscapes(token === null ? '' : token[0]);
}

function parseLinkAt(text, start) {
  const bracketIndex = text[start] === '!' ? start + 1 : start;
  const closeBracket = linkTextClose(text, bracketIndex);
  if (closeBracket === -1 || text[closeBracket + 1] !== '(') return null;
  let destinationStart = closeBracket + 2;
  while (text[destinationStart] === ' ' || text[destinationStart] === '\t') destinationStart += 1;
  let inAngle = text[destinationStart] === '<' && text.includes('>', destinationStart + 1);
  let depth = 0;
  let closeParen = closeBracket + 2;
  while (closeParen < text.length) {
    const char = text[closeParen];
    if (char === '\\' && PUNCTUATION.has(text[closeParen + 1] ?? '')) {
      closeParen += 2;
      continue;
    }
    if (inAngle) {
      if (char === '>') inAngle = false;
    } else if (char === '(') {
      depth += 1;
    } else if (char === ')') {
      if (depth === 0) break;
      depth -= 1;
    }
    closeParen += 1;
  }
  if (closeParen >= text.length) return null;
  return {
    inner: text.slice(bracketIndex + 1, closeBracket),
    destination: parseDestination(text.slice(closeBracket + 2, closeParen)),
    end: closeParen + 1,
  };
}

function isFileDestination(destination) {
  return !SCHEME.test(destination) && !destination.startsWith('//') && !destination.startsWith('#');
}

function scanLine(text, line) {
  const tokens = [];
  const links = [];
  const problems = [];
  let buffer = '';
  let index = 0;
  const flush = () => {
    if (buffer.length === 0) return;
    tokens.push({ kind: 'text', text: buffer, line });
    buffer = '';
  };
  while (index < text.length) {
    const char = text[index];
    if (char === '\\' && PUNCTUATION.has(text[index + 1] ?? '')) {
      buffer += text[index + 1];
      index += 2;
    } else if (char === '`') {
      const runEnd = backtickRunEnd(text, index);
      const closeEnd = codeSpanClose(text, runEnd, runEnd - index);
      if (closeEnd === -1) {
        buffer += text.slice(index, runEnd);
        index = runEnd;
      } else {
        buffer += text.slice(runEnd, closeEnd - (runEnd - index));
        index = closeEnd;
      }
    } else if (text.slice(index, index + 5).toLowerCase() === '[hold') {
      const valid = VALID_HOLD.exec(text.slice(index));
      const seconds = valid === null ? 0 : Number(valid[1]);
      if (valid !== null && seconds > 0) {
        flush();
        tokens.push({ kind: 'hold', seconds, line });
        index += valid[0].length;
      } else {
        problems.push({ line, message: valid === null ? 'malformed hold' : 'hold must be above zero' });
        const closeBracket = text.indexOf(']', index);
        if (closeBracket === -1) {
          buffer += text.slice(index);
          index = text.length;
        } else {
          buffer += text.slice(index, closeBracket + 1);
          index = closeBracket + 1;
        }
      }
    } else if (char === '[' || (char === '!' && text[index + 1] === '[')) {
      const parsed = parseLinkAt(text, index);
      if (parsed === null) {
        buffer += char;
        index += 1;
      } else {
        if (isFileDestination(parsed.destination)) {
          links.push({ destination: parsed.destination, line });
        }
        buffer += flattenInline(parsed.inner);
        index = parsed.end;
      }
    } else if (char === '_') {
      const run = underscoreRun(text, index);
      if (!run.isEmphasis) buffer += text.slice(index, run.end);
      index = run.end;
    } else if (char === '*') {
      while (text[index] === '*') index += 1;
    } else if (char === '~' && text[index + 1] === '~') {
      index += 2;
    } else {
      buffer += char;
      index += 1;
    }
  }
  flush();
  return { tokens, links, problems };
}

function headingLevelAndText(raw) {
  const match = HEADING.exec(raw);
  if (match === null) return null;
  const text = (match[2] ?? '').trim().replace(/[ \t]+#+$/, '').trim();
  return { level: match[1].length, text };
}

function cleanupLines(classified) {
  const lines = new Set();
  let cleanupLevel = null;
  for (const entry of classified) {
    const heading = entry.kind === 'direction' ? headingLevelAndText(entry.raw) : null;
    if (heading !== null) {
      if (cleanupLevel !== null && heading.level <= cleanupLevel) cleanupLevel = null;
      if (cleanupLevel === null && heading.text.toLowerCase() === 'cleanup') cleanupLevel = heading.level;
    }
    if (cleanupLevel !== null) lines.add(entry.line);
  }
  return lines;
}

export function parseScript(text) {
  const source = (typeof text === 'string' ? text : '').replace(/^\u{FEFF}/u, '');
  const lines = source.split('\n').map((line) => (line.endsWith('\r') ? line.slice(0, -1) : line));
  const problems = [];
  const links = [];
  const classified = [];
  let fenceCharacter = null;
  let fenceLength = 0;
  let fenceLine = 0;

  for (const [offset, raw] of lines.entries()) {
    const line = offset + 1;
    if (fenceCharacter !== null) {
      const marker = FENCE_MARKER.exec(raw);
      if (
        marker !== null &&
        marker[1][0] === fenceCharacter &&
        marker[1].length >= fenceLength &&
        /^[ \t]*$/.test(raw.slice(marker[0].length))
      ) {
        fenceCharacter = null;
      }
      classified.push({ line, raw, kind: 'fence' });
    } else if (FENCE_MARKER.test(raw) && !PASSAGE_LINE.test(raw)) {
      const marker = FENCE_MARKER.exec(raw)[1];
      fenceCharacter = marker[0];
      fenceLength = marker.length;
      fenceLine = line;
      classified.push({ line, raw, kind: 'fence' });
    } else if (BLANK_LINE.test(raw)) {
      classified.push({ line, raw, kind: 'blank' });
    } else if (PASSAGE_LINE.test(raw)) {
      const content = raw.slice(PASSAGE_MARKER.exec(raw)[0].length);
      classified.push({ line, raw, kind: 'passage', content });
    } else {
      classified.push({ line, raw, kind: 'direction' });
    }
  }

  for (const [index, entry] of classified.entries()) {
    const previous = classified[index - 1];
    if (previous?.kind === 'passage' && entry.kind !== 'passage' && entry.kind !== 'blank') {
      problems.push({ line: entry.line, message: 'unmarked line directly under a passage' });
    }
  }

  let setupLevel = null;
  const seenLabels = new Set();
  let voice;
  let model;
  for (const entry of classified) {
    if (entry.kind !== 'direction') continue;
    const heading = headingLevelAndText(entry.raw);
    if (heading !== null) {
      if (setupLevel !== null && heading.level <= setupLevel) setupLevel = null;
      if (heading.text.toLowerCase() === 'setup') setupLevel = heading.level;
      continue;
    }
    const labelMatch = LABEL_LINE.exec(entry.raw);
    if (labelMatch === null) continue;
    const label = labelMatch[1];
    const value = labelMatch[2].trim();
    if (setupLevel === null) {
      problems.push({ line: entry.line, message: `${label}: line outside Setup` });
    } else if (seenLabels.has(label)) {
      problems.push({ line: entry.line, message: `duplicate ${label}: line in Setup` });
    } else {
      seenLabels.add(label);
      if (value === '') {
        problems.push({ line: entry.line, message: `empty ${label}: value in Setup` });
      } else if (label === 'Voice') {
        voice = value;
      } else {
        model = value;
      }
    }
  }

  const directionHolds = [];
  const runs = [];
  let currentRun = null;
  for (const entry of classified) {
    if (entry.kind === 'passage') {
      if (currentRun === null) {
        currentRun = { firstLine: entry.line, tokens: [] };
        runs.push(currentRun);
      } else {
        currentRun.tokens.push({ kind: 'text', text: ' ', line: entry.line });
      }
      const scanned = scanLine(entry.content, entry.line);
      currentRun.tokens.push(...scanned.tokens);
      links.push(...scanned.links);
      problems.push(...scanned.problems);
    } else {
      currentRun = null;
      if (entry.kind === 'direction') {
        const scanned = scanLine(entry.raw, entry.line);
        links.push(...scanned.links);
        problems.push(...scanned.problems);
        for (const token of scanned.tokens) {
          if (token.kind === 'hold') directionHolds.push({ seconds: token.seconds, line: token.line });
        }
      }
    }
  }

  const passages = [];
  const orphanHolds = [];
  for (const run of runs) {
    const clips = [];
    let segment = { parts: [], firstLine: null, precedingHold: 0 };
    const segmentText = () => collapseWhitespace(segment.parts.join(''));
    for (const token of run.tokens) {
      if (token.kind === 'text') {
        segment.parts.push(token.text);
        if (segment.firstLine === null && token.text.trim() !== '') segment.firstLine = token.line;
      } else if (segmentText() === '') {
        segment.precedingHold += token.seconds;
      } else {
        clips.push({ text: segmentText(), line: segment.firstLine, precedingHold: segment.precedingHold });
        segment = { parts: [], firstLine: null, precedingHold: token.seconds };
      }
    }
    let trailingHold = 0;
    if (segmentText() === '') {
      trailingHold = segment.precedingHold;
    } else {
      clips.push({ text: segmentText(), line: segment.firstLine, precedingHold: segment.precedingHold });
    }
    if (clips.length === 0) {
      for (const token of run.tokens) {
        if (token.kind === 'hold') orphanHolds.push({ seconds: token.seconds, line: token.line });
      }
    } else {
      passages.push({ number: passages.length + 1, line: run.firstLine, clips, trailingHold });
    }
  }

  const beforePassageFor = (line) => {
    const next = passages.find((passage) => passage.line > line);
    return next === undefined ? passages.length + 1 : next.number;
  };
  const standaloneHolds = [
    ...directionHolds.map((hold) => ({ seconds: hold.seconds, line: hold.line, beforePassage: beforePassageFor(hold.line) })),
    ...orphanHolds.map((hold) => ({ seconds: hold.seconds, line: hold.line, beforePassage: beforePassageFor(hold.line) })),
  ].toSorted((a, b) => a.line - b.line);

  // Cleanup runs after the recording, so nothing in it can be spoken or held in the video.
  const cleanup = cleanupLines(classified);
  for (const passage of passages) {
    if (cleanup.has(passage.line)) problems.push({ line: passage.line, message: 'spoken passage in Cleanup' });
  }
  for (const hold of standaloneHolds) {
    if (cleanup.has(hold.line)) problems.push({ line: hold.line, message: 'hold in Cleanup' });
  }

  if (fenceCharacter !== null) {
    problems.push({ line: fenceLine, message: 'unclosed code fence' });
  }

  return {
    passages,
    standaloneHolds,
    voice,
    model,
    links,
    problems: problems.toSorted((a, b) => a.line - b.line),
  };
}
