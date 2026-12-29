import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { LoadedPdf } from './pdf-document';
import { pageLines, type PdfLine } from './pdf-find-lines';

type PdfText = {
  lines: PdfLine[] | null;
  reading: boolean;
  start(source: LoadedPdf): void;
};

// Reads a document's text page by page, once per tab: only the first `start` reads, and a document
// that went away partway through is not read again. The generation is checked around every page so
// text still in flight from a closed document is dropped.
export function usePdfText(pdf: LoadedPdf | null): PdfText {
  const [lines, setLines] = useState<PdfLine[] | null>(null);
  const [reading, setReading] = useState(false);
  const started = useRef(false);
  const mounted = useRef(true);
  const readGeneration = useRef(0);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useLayoutEffect(() => {
    if (pdf !== null) return;
    readGeneration.current++;
    setLines(null);
    setReading(false);
  }, [pdf]);

  const read = useCallback(async (source: LoadedPdf, generation: number) => {
    for (let index = 0; index < source.pageSizes.length; index++) {
      if (!mounted.current || generation !== readGeneration.current) return;
      try {
        const items = await source.readPageText(index);
        if (!mounted.current || generation !== readGeneration.current) return;
        setLines((current) => [...(current ?? []), ...pageLines(index, items)]);
      } catch {
        if (!mounted.current || generation !== readGeneration.current) return;
      }
    }
    if (mounted.current && generation === readGeneration.current) setReading(false);
  }, []);

  const start = useCallback((source: LoadedPdf) => {
    if (started.current) return;
    started.current = true;
    const generation = ++readGeneration.current;
    setLines([]);
    setReading(source.pageSizes.length > 0);
    void read(source, generation);
  }, [read]);

  return { lines, reading, start };
}
