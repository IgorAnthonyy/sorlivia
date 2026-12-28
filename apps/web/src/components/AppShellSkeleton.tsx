'use client';

import { Skeleton } from '@/components/Skeleton';

export function AppShellSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Verificando acesso"
      className="min-h-screen flex flex-col lg:flex-row lg:h-screen lg:overflow-hidden bg-[#f4fafb]"
    >
      <span className="sr-only">Verificando acesso...</span>
      <aside className="w-full lg:w-72 lg:h-screen shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200/80 bg-white px-4 py-5 flex flex-col justify-between">
        <div className="space-y-6">
          <div className="flex items-center gap-3 px-1">
            <Skeleton className="h-10 w-10 rounded-xl shrink-0" />
            <div className="space-y-1.5 flex-1">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-3 w-32" />
            </div>
          </div>

          <div className="hidden lg:block space-y-2">
            <Skeleton className="h-3 w-20 ml-3" />
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
          </div>
        </div>

        <div className="hidden lg:block pt-4 border-t border-slate-100">
          <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2.5">
            <Skeleton className="h-8 w-8 rounded-full shrink-0" />
            <div className="space-y-1.5 flex-1">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-2.5 w-20" />
            </div>
          </div>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col lg:h-screen lg:overflow-hidden">
        <div className="shrink-0 px-4 pt-4 lg:px-6 lg:pt-5">
          <div className="sorlivia-card px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Skeleton className="h-8 w-32 rounded-xl" />
              <Skeleton className="h-8 w-44 rounded-xl hidden sm:block" />
            </div>
            <div className="flex items-center gap-3">
              <Skeleton className="h-8 w-24 rounded-xl hidden sm:block" />
              <Skeleton className="h-8 w-16 rounded-xl" />
            </div>
          </div>
        </div>

        <div className="flex-1 min-h-0 flex flex-col px-4 py-4 lg:px-6 lg:pt-4 lg:pb-6">
          <div className="flex-1 min-h-0 rounded-2xl border border-slate-200/80 bg-white/80 shadow-sm p-5 lg:p-6 space-y-5">
            <div className="sorlivia-card p-5 flex items-center gap-3">
              <Skeleton className="h-11 w-11 rounded-2xl shrink-0" />
              <div className="space-y-2 flex-1">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-3 w-80 max-w-full" />
              </div>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <Skeleton className="h-28 w-full rounded-2xl" />
              <Skeleton className="h-28 w-full rounded-2xl" />
              <Skeleton className="h-28 w-full rounded-2xl" />
            </div>
            <Skeleton className="h-64 w-full rounded-2xl" />
          </div>
        </div>
      </div>
    </div>
  );
}
