const DEFAULT_TRACKS = ['minmax(0, 1.4fr)', 'minmax(0, 1.2fr)', '7em', '3.5em'] as const;
const FLEXIBLE_MINIMUMS = ['0px', '0px', '7em', '3.5em'] as const;

export function columnTemplate(widths: ReadonlyMap<number, number>): string {
  return DEFAULT_TRACKS
    .map((track, index) => {
      const width = widths.get(index);
      return width === undefined ? track : `${width}px`;
    })
    .join(' ');
}

export function columnMinimum(widths: ReadonlyMap<number, number>): string {
  const tracks = FLEXIBLE_MINIMUMS.map((minimum, index) => {
    const width = widths.get(index);
    return width === undefined ? minimum : `${width}px`;
  });
  return `calc(${tracks.join(' + ')})`;
}
