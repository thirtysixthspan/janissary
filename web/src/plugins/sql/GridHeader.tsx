import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faSort, faSortUp, faSortDown, faFilter } from '@fortawesome/free-solid-svg-icons';
import type { SqlOrder } from '@shared/plugins/sql/shared';
import { ColumnResizeHandle } from './ColumnResizeHandle';
import type { useColumnWidths } from './useColumnWidths';

export function GridHeader({ shown, ordered, layout, onOrder, onFilter }: {
  shown: readonly { name: string; index: number }[];
  ordered: SqlOrder | undefined;
  layout: ReturnType<typeof useColumnWidths>;
  onOrder(column: string): void;
  onFilter(column: string): void;
}) {
  return (
    <tr>
      <th className="sql-gutter" />
      <th className="sql-gutter sql-row-head" />
      {shown.map(({ name: column, index }) => {
        const width = layout.widths.get(index);
        const sorted = ordered?.column === column;
        return (
          <th key={index} className="sql-column-head" scope="col" style={{ width, minWidth: width }}>
            <span className="sql-head">
              <button
                type="button"
                className="sql-head-name"
                title={`Order by ${column}`}
                onClick={() => onOrder(column)}
              >
                {column}
                <FontAwesomeIcon
                  icon={sorted ? (ordered.desc ? faSortDown : faSortUp) : faSort}
                  className={sorted ? 'sql-sort active' : 'sql-sort'}
                />
              </button>
              <button
                type="button"
                className="sql-head-filter"
                title={`Filter ${column}`}
                aria-label={`Filter ${column}`}
                onClick={() => onFilter(column)}
              >
                <FontAwesomeIcon icon={faFilter} />
              </button>
            </span>
            <ColumnResizeHandle key={layout.key} onResize={(next) => layout.resize(index, next)} />
          </th>
        );
      })}
    </tr>
  );
}
