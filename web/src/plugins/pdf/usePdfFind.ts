import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { RefObject } from 'react';
import { isTextEntryElement, useLineFind } from '../api';
import type { LoadedPdf } from './pdf-document';
import type { PdfLine } from './pdf-find-lines';
import { usePdfFindAnnouncement } from './usePdfFindAnnouncement';
import { usePdfText } from './usePdfText';

export type PdfFindOptions = {
  active: boolean;
  pdf: LoadedPdf | null;
  revealLine(page: number, top: number): void;
  inputRef: RefObject<HTMLInputElement | null>;
};

export type PdfFindCurrent = {
  page: number;
  line: number;
  start: number;
};

export type PdfFindApi = Omit<ReturnType<typeof useLineFind>, 'open' | 'close'> & {
  open(): void;
  close(): void;
  select(index: number): void;
  lines: PdfLine[] | null;
  reading: boolean;
  announcement: string;
  current: PdfFindCurrent | null;
};

export function usePdfFind({ active, pdf, revealLine, inputRef }: PdfFindOptions): PdfFindApi {
  const { lines, reading, start: startReading } = usePdfText(pdf);
  const returnTo = useRef<HTMLElement | null>(null);

  const lineTexts = useMemo(() => lines?.map((line) => line.text) ?? null, [lines]);
  const find = useLineFind(lineTexts, active);
  const {
    findOpen, query, results, selected, open: openFind, close: closeFind, setSelected,
  } = find;

  const announcement = usePdfFindAnnouncement({
    findOpen, query, reading, resultCount: results.length,
  });

  const open = useCallback(() => {
    if (findOpen) {
      inputRef.current?.focus();
      inputRef.current?.select();
      return;
    }
    if (pdf === null) return;
    const focused = document.activeElement;
    returnTo.current = focused instanceof HTMLElement ? focused : null;
    openFind('');
    startReading(pdf);
  }, [findOpen, inputRef, openFind, pdf, startReading]);

  const select = useCallback((index: number) => {
    if (index < 0) return;
    setSelected(index);
    const result = results[index];
    const line = result === undefined ? undefined : lines?.[result.index];
    if (result !== undefined && line !== undefined) revealLine(line.page, line.top);
  }, [lines, results, revealLine, setSelected]);

  const close = useCallback(() => {
    closeFind();
    const origin = returnTo.current;
    if (!origin?.isConnected) return;
    const focused = document.activeElement;
    if (focused !== inputRef.current && isTextEntryElement(focused)) return;
    origin.focus({ preventScroll: true });
  }, [closeFind, inputRef]);

  useEffect(() => {
    if (pdf === null && findOpen) closeFind();
  }, [closeFind, findOpen, pdf]);

  const result = results[selected];
  const line = result === undefined ? undefined : lines?.[result.index];
  const page = line?.page;
  const lineIndex = line?.index;
  const start = result?.ranges[0]?.[0];
  const current = useMemo(
    () => (page === undefined || lineIndex === undefined || start === undefined
      ? null
      : { page, line: lineIndex, start }),
    [page, lineIndex, start],
  );

  return { ...find, open, select, close, lines, reading, announcement, current };
}
