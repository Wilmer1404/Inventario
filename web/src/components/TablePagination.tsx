import React from 'react';

export interface TablePaginationProps {
  currentPage: number;
  lastPage: number;
  total: number;
  perPage?: number;
  from?: number;
  to?: number;
  onPageChange: (page: number) => void;
  itemLabel?: string;
}

export const TablePagination: React.FC<TablePaginationProps> = ({
  currentPage,
  lastPage,
  total,
  perPage = 10,
  from,
  to,
  onPageChange,
  itemLabel = 'registros',
}) => {
  const safeLastPage = Math.max(1, lastPage);
  const displayFrom = total === 0 ? 0 : from !== undefined && from !== null ? from : (currentPage - 1) * perPage + 1;
  const displayTo =
    total === 0 ? 0 : to !== undefined && to !== null ? to : Math.min(currentPage * perPage, total);

  const getPageItems = (): (number | 'ellipsis')[] => {
    if (safeLastPage <= 1) return [1];
    if (safeLastPage <= 7) {
      return Array.from({ length: safeLastPage }, (_, i) => i + 1);
    }

    if (currentPage <= 4) {
      return [1, 2, 3, 4, 5, 'ellipsis', safeLastPage];
    }

    if (currentPage >= safeLastPage - 3) {
      return [1, 'ellipsis', safeLastPage - 4, safeLastPage - 3, safeLastPage - 2, safeLastPage - 1, safeLastPage];
    }

    return [1, 'ellipsis', currentPage - 1, currentPage, currentPage + 1, 'ellipsis', safeLastPage];
  };

  const pageItems = getPageItems();

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-6 py-3.5 border-t border-slate-200 bg-slate-50 text-xs text-slate-600">
      <span className="font-medium text-slate-600">
        Mostrando {displayFrom} - {displayTo} de {total} {itemLabel}
      </span>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          disabled={currentPage <= 1}
          className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors font-medium shadow-2xs"
        >
          Anterior
        </button>

        {pageItems.map((item, idx) => {
          if (item === 'ellipsis') {
            return (
              <span key={`ellipsis-${idx}`} className="px-1.5 text-slate-400 select-none">
                ...
              </span>
            );
          }

          const isActive = item === currentPage;
          return (
            <button
              type="button"
              key={item}
              onClick={() => onPageChange(item)}
              className={`w-7 h-7 rounded-lg text-xs font-bold transition-colors ${
                isActive
                  ? 'bg-[#1E3A8A] text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 shadow-2xs'
              }`}
            >
              {item}
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => onPageChange(Math.min(safeLastPage, currentPage + 1))}
          disabled={currentPage >= safeLastPage || total === 0}
          className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors font-medium shadow-2xs"
        >
          Siguiente
        </button>
      </div>
    </div>
  );
};

export default TablePagination;
