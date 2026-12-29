import { useEffect, useRef, useState } from 'react';

type PdfFindAnnouncementOptions = {
  findOpen: boolean;
  query: string;
  reading: boolean;
  resultCount: number;
};

function finalAnnouncement(query: string, count: number): string {
  if (!query.trim()) return 'Document text is ready to search.';
  if (count === 0) return 'No matching lines.';
  if (count === 10) return '10 or more matching lines found.';
  return `${count} matching ${count === 1 ? 'line' : 'lines'} found.`;
}

// What a screen reader hears while the search is open. During a read it hears that reading started
// and, once, that results are available, never one message per page. The final count waits for
// `reading` to end, so `reading` and `resultCount` must come from the same render.
export function usePdfFindAnnouncement({
  findOpen, query, reading, resultCount,
}: PdfFindAnnouncementOptions): string {
  const [announcement, setAnnouncement] = useState('');
  const announcedReading = useRef(false);
  const announcedResults = useRef(false);

  useEffect(() => {
    if (!findOpen) {
      announcedReading.current = false;
      announcedResults.current = false;
      setAnnouncement('');
      return;
    }
    if (reading && !announcedReading.current) {
      announcedReading.current = true;
      setAnnouncement('Reading document text.');
    }
    if (reading && query.trim() && resultCount > 0 && !announcedResults.current) {
      announcedResults.current = true;
      setAnnouncement('Matching results are available.');
    }
    if (!reading && announcedReading.current) {
      announcedReading.current = false;
      setAnnouncement(finalAnnouncement(query, resultCount));
    } else if (!reading && query.trim()) {
      setAnnouncement(finalAnnouncement(query, resultCount));
    }
  }, [findOpen, query, reading, resultCount]);

  return announcement;
}
