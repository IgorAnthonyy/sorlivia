'use client';

import { Skeleton } from '@/components/Skeleton';

interface TableSkeletonProps {
  columns: number;
  rows?: number;
  headers?: string[];
}

export function TableSkeleton({ columns, rows = 5, headers }: TableSkeletonProps) {
  const colIndices = Array.from({ length: columns }, (_, i) => i);
  const rowIndices = Array.from({ length: rows }, (_, i) => i);

  return (
    <div role="status" aria-busy="true" aria-label="Carregando registros">
      <span className="sr-only">Carregando registros...</span>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {colIndices.map((colIdx) => (
                <th
                  key={colIdx}
                  className={`py-2.5 ${
                    colIdx === 0
                      ? 'pr-4'
                      : colIdx === columns - 1
                        ? 'pl-3 text-right'
                        : 'px-3'
                  }`}
                >
                  {headers?.[colIdx] ?? <Skeleton className="h-3 w-20" />}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rowIndices.map((rowIdx) => (
              <tr key={rowIdx}>
                {colIndices.map((colIdx) => {
                  const isFirst = colIdx === 0;
                  const isLast = colIdx === columns - 1;
                  return (
                    <td
                      key={colIdx}
                      className={`py-3.5 align-middle ${
                        isFirst ? 'pr-4' : isLast ? 'pl-3 text-right' : 'px-3'
                      }`}
                    >
                      {isFirst ? (
                        <div className="space-y-1.5">
                          <Skeleton className="h-3.5 w-36" />
                          <Skeleton className="h-2.5 w-24" />
                        </div>
                      ) : isLast ? (
                        <div className="inline-flex justify-end">
                          <Skeleton className="h-7 w-7 rounded-lg" />
                        </div>
                      ) : (
                        <Skeleton
                          className={`h-3.5 ${colIdx % 2 === 0 ? 'w-16 rounded-full' : 'w-24'}`}
                        />
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
