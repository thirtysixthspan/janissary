function collapseWhitespace(text) {
  return String(text ?? '').replaceAll(/\s+/g, ' ').trim();
}

function splitSentences(text) {
  const sentences = [];
  let start = 0;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char !== '.' && char !== '!' && char !== '?') continue;
    const next = text[index + 1];
    if (char === '.' && /\d/.test(text[index - 1] ?? '') && /\d/.test(next ?? '')) continue;
    if (next !== undefined && !/\s/.test(next)) continue;
    const sentence = collapseWhitespace(text.slice(start, index + 1));
    if (sentence !== '') sentences.push(sentence);
    start = index + 1;
    while (start < text.length && /\s/.test(text[start])) start += 1;
    index = start - 1;
  }
  const fragment = collapseWhitespace(text.slice(start));
  if (fragment !== '') sentences.push(fragment);
  return sentences;
}

function formatTimestamp(milliseconds) {
  const total = Math.max(0, Math.round(milliseconds));
  const hours = Math.floor(total / 3_600_000);
  const minutes = Math.floor((total % 3_600_000) / 60_000);
  const seconds = Math.floor((total % 60_000) / 1000);
  const remainder = total % 1000;
  const pad = (value, length) => String(value).padStart(length, '0');
  return `${pad(hours, 2)}:${pad(minutes, 2)}:${pad(seconds, 2)}.${pad(remainder, 3)}`;
}

export function buildCaptions(clips) {
  const lines = ['WEBVTT', ''];
  const allClips = clips ?? [];
  for (const clip of allClips) {
    const durationMs = clip?.durationMs;
    if (typeof durationMs !== 'number' || !Number.isFinite(durationMs) || durationMs <= 0) continue;
    const startMs = Math.max(0, clip?.startMs ?? 0);
    const sentences = splitSentences(collapseWhitespace(clip?.text));
    const totalLength = sentences.reduce((sum, sentence) => sum + sentence.length, 0);
    if (totalLength === 0) continue;
    let cumulative = 0;
    for (const [index, sentence] of sentences.entries()) {
      const cueStart = index === 0 ? startMs : startMs + (durationMs * cumulative) / totalLength;
      cumulative += sentence.length;
      const cueEnd = startMs + (index === sentences.length - 1 ? durationMs : (durationMs * cumulative) / totalLength);
      lines.push(`${formatTimestamp(cueStart)} --> ${formatTimestamp(cueEnd)}`, sentence, '');
    }
  }
  return lines.join('\n');
}
