// Group `git log --format="%as %an"` lines by author. Each line is a commit's date, a space, and its
// author's name.

export function summarizeAuthors(lines) {
  const authors = new Map();
  for (const line of lines) {
    const last = line.slice(0, 10);
    const name = line.slice(11);
    const author = authors.get(name) ?? { name, commits: 0, last };
    author.commits += 1;
    if (last > author.last) author.last = last;
    authors.set(name, author);
  }
  return [...authors.values()].toSorted((a, b) => a.name.localeCompare(b.name));
}
