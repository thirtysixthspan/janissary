const TITLE_LIMIT = 100;
const DESCRIPTION_LIMIT = 5000;
const CHAPTER_MINIMUM_SECONDS = 10;
const CHAPTER_MINIMUM_COUNT = 3;
const LENGTH_TOLERANCE_SECONDS = 2;
const CHAPTER = /^(?:(\d+):)?(\d{1,2}):(\d{2})\s+\S/;
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

// youtube.md is `# <title>`, then the description.
export function parseYoutubeText(text) {
  const [first, ...rest] = text.replaceAll('\r\n', '\n').split('\n');
  return { title: first.startsWith('# ') ? first.slice(2).trim() : '', description: rest.join('\n').trim() };
}

export function youtubeTextProblems(text, videoSeconds) {
  const { title, description } = parseYoutubeText(text);
  const problems = [];
  if (title === '') problems.push('the first line must be "# " and the title');
  if (title.length > TITLE_LIMIT) problems.push(`the title is ${title.length} characters, and YouTube allows ${TITLE_LIMIT}`);
  if (description === '') problems.push('there is no description under the title');
  const size = Buffer.byteLength(description);
  if (size > DESCRIPTION_LIMIT) problems.push(`the description is ${size} bytes, and YouTube allows ${DESCRIPTION_LIMIT}`);
  if (/[<>]/.test(title + description)) problems.push('YouTube refuses < and >');
  const chapters = [];
  for (const line of description.split('\n')) {
    const match = CHAPTER.exec(line);
    if (match) chapters.push({ line, start: Number(match[1] ?? 0) * 3600 + Number(match[2]) * 60 + Number(match[3]) });
  }
  if (chapters.length === 0) return problems;
  if (chapters[0].start !== 0) problems.push('the first chapter must start at 0:00');
  if (chapters.length < CHAPTER_MINIMUM_COUNT) problems.push(`there are ${chapters.length} chapters, and YouTube needs at least ${CHAPTER_MINIMUM_COUNT}`);
  for (const [index, chapter] of chapters.entries()) {
    const end = chapters[index + 1]?.start ?? videoSeconds;
    if (end - chapter.start < CHAPTER_MINIMUM_SECONDS) problems.push(`"${chapter.line}" is shorter than ${CHAPTER_MINIMUM_SECONDS} seconds`);
  }
  return problems;
}

export function youtubeId(link) {
  if (VIDEO_ID.test(link)) return link;
  let url;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(?:www|m)\./, '');
  let id = null;
  if (host === 'youtu.be') id = url.pathname.slice(1);
  else if (host === 'youtube.com') id = url.pathname === '/watch' ? url.searchParams.get('v') : /^\/(?:embed|shorts|live)\/([^/]+)/.exec(url.pathname)?.[1];
  return VIDEO_ID.test(id ?? '') ? id : null;
}

export async function checkUpload({ link, title, videoSeconds, fetchImpl = fetch }) {
  const id = youtubeId(link);
  if (id === null) throw new Error(`${link}: not a YouTube video link`);
  const watchUrl = `https://www.youtube.com/watch?v=${id}`;
  const response = await fetchImpl(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl)}`);
  if (response.status === 401 || response.status === 403) throw new Error(`${id}: the video is private, or embedding isn't allowed`);
  if (response.status === 400 || response.status === 404) throw new Error(`${id}: YouTube has no such video`);
  if (!response.ok) throw new Error(`${id}: YouTube answered ${response.status}`);
  const uploaded = await response.json();
  // The watch page isn't a documented interface, so a value it stops giving is reported as unknown.
  const watchPage = await fetchImpl(watchUrl);
  const page = watchPage.ok ? await watchPage.text() : '';
  const lengthText = /"lengthSeconds":"(\d+)"/.exec(page)?.[1];
  const unlisted = /"isUnlisted":(true|false)/.exec(page)?.[1];
  const embeddable = /"playableInEmbed":(true|false)/.exec(page)?.[1];
  const problems = [];
  if (uploaded.title !== title) problems.push(`the title on YouTube is "${uploaded.title}", not "${title}"`);
  if (lengthText !== undefined && Math.abs(Number(lengthText) - videoSeconds) > LENGTH_TOLERANCE_SECONDS) {
    problems.push(`the video on YouTube is ${lengthText} seconds long, and the released one is ${videoSeconds.toFixed(1)}`);
  }
  if (embeddable === 'false') problems.push('embedding isn\'t allowed');
  const visibility = { true: 'unlisted', false: 'public' }[unlisted] ?? 'unknown';
  return { id, title: uploaded.title, length: lengthText === undefined ? 'unknown' : `${lengthText} seconds`, visibility, problems };
}
