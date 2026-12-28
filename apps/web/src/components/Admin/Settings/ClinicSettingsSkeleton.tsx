'use client';

import { Skeleton } from '@/components/Skeleton';

export function ClinicSettingsSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Carregando configurações da clínica"
      className="grid grid-cols-1 lg:grid-cols-2 gap-5"
    >
      <span className="sr-only">Carregando configurações da clínica...</span>
      <div className="sorlivia-card p-6 space-y-4">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
          <Skeleton className="h-10 w-10 rounded-xl shrink-0" />
          <div className="space-y-1.5 flex-1">
            <Skeleton className="h-4 w-44" />
            <Skeleton className="h-3 w-64 max-w-full" />
          </div>
        </div>
        <Skeleton className="h-10 w-full rounded-xl" />
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-10 w-full rounded-xl" />
          <Skeleton className="h-10 w-full rounded-xl" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-10 w-full rounded-xl" />
          <Skeleton className="h-10 w-full rounded-xl" />
        </div>
        <Skeleton className="h-9 w-44 rounded-xl" />
      </div>
      <div className="sorlivia-card p-6 space-y-4 h-fit">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
          <Skeleton className="h-10 w-10 rounded-xl shrink-0" />
          <div className="space-y-1.5 flex-1">
            <Skeleton className="h-4 w-44" />
            <Skeleton className="h-3 w-64 max-w-full" />
          </div>
        </div>
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-9 w-48 rounded-xl" />
      </div>
    </div>
  );
}
