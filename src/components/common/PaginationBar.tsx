import React, { useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export type PageSizeOption = 5 | 10 | 15;

export function usePagination<T>(items: T[], defaultPageSize: PageSizeOption = 5) {
  const [pageSize, setPageSize] = useState<PageSizeOption>(defaultPageSize);
  const [page, setPage] = useState<number>(1);

  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.min(Math.max(1, page), totalPages);

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);
  const paginatedItems = items.slice(startIndex, endIndex);

  const changePageSize = useCallback((nextSize: PageSizeOption) => {
    setPageSize(nextSize);
    setPage(1);
  }, []);

  const resetPage = useCallback(() => {
    setPage(1);
  }, []);

  return {
    pageSize,
    currentPage,
    totalItems,
    totalPages,
    startIndex,
    endIndex,
    paginatedItems,
    setPage,
    changePageSize,
    resetPage,
  };
}

interface PaginationBarProps {
  totalItems: number;
  startIndex: number;
  endIndex: number;
  currentPage: number;
  totalPages: number;
  pageSize: PageSizeOption;
  singularLabel: string;
  pluralLabel: string;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: PageSizeOption) => void;
  variant?: 'card-footer' | 'inline';
}

export const PaginationBar: React.FC<PaginationBarProps> = ({
  totalItems,
  startIndex,
  endIndex,
  currentPage,
  totalPages,
  pageSize,
  singularLabel,
  pluralLabel,
  onPageChange,
  onPageSizeChange,
  variant = 'card-footer',
}) => {
  if (totalItems === 0) return null;

  const containerClass =
    variant === 'inline'
      ? 'flex flex-wrap items-center justify-between gap-2.5 pt-1 text-xs'
      : 'px-4 py-3 border-t border-line bg-app-bg flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs';

  return (
    <div className={containerClass}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-ink-muted">
        <span>
          Exibindo{' '}
          <strong className="font-mono text-ink tabular-nums">
            {startIndex + 1}–{endIndex}
          </strong>{' '}
          de{' '}
          <strong className="font-mono text-ink tabular-nums">
            {totalItems}
          </strong>{' '}
          {totalItems === 1 ? singularLabel : pluralLabel}
        </span>
        <span className="text-line" aria-hidden="true">
          ·
        </span>
        <span className="font-medium">
          Página{' '}
          <strong className="font-mono text-ink tabular-nums">
            {currentPage}
          </strong>{' '}
          de{' '}
          <strong className="font-mono text-ink tabular-nums">
            {totalPages}
          </strong>
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex items-center gap-1.5 text-[11px] text-ink-muted">
          <span>Itens por página:</span>
          <select
            aria-label="Itens por página"
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value) as PageSizeOption)}
            className="px-2 py-1 text-[11px] font-medium text-ink bg-surface border border-line rounded-lg focus:outline-hidden focus:ring-2 focus:ring-brand-primary/25 focus:border-brand-primary"
          >
            <option value={5}>5</option>
            <option value={10}>10</option>
            <option value={15}>15</option>
          </select>
        </label>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            disabled={currentPage <= 1}
            aria-label="Página anterior"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-ink bg-surface border border-line rounded-lg hover:bg-app-bg disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Anterior</span>
          </button>

          <button
            type="button"
            onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
            disabled={currentPage >= totalPages}
            aria-label="Próxima página"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-ink bg-surface border border-line rounded-lg hover:bg-app-bg disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <span>Próxima</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
