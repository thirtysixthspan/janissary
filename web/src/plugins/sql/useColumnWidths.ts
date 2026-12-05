import { useState } from 'react';
import type { SqlPayload } from '@shared/plugins/sql/shared';

export function useColumnWidths({ database, databasePath, object, grid }: SqlPayload) {
  const key = JSON.stringify([database, databasePath, object, grid?.keyless ? grid.sql : null, grid?.columns]);
  const [layout, setLayout] = useState(() => ({ key, widths: new Map<number, number>() }));
  if (layout.key !== key) setLayout({ key, widths: new Map() });

  function resize(index: number, width: number) {
    setLayout((current) => {
      if (current.key !== key || current.widths.get(index) === width) return current;
      return { key, widths: new Map(current.widths).set(index, width) };
    });
  }

  return { key, widths: layout.widths, resize };
}
