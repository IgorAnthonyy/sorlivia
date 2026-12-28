'use client';

import { ScheduleHeaderAndStats } from '@/components/Schedule/ScheduleHeaderAndStats';
import { ScheduleProfessionalsGrid } from '@/components/Schedule/ScheduleProfessionalsGrid';
import { ScheduleSkeleton } from '@/components/Schedule/ScheduleSkeleton';
import { ScheduleTimeline } from '@/components/Schedule/ScheduleTimeline';
import { useScheduleTimeline } from '@/hooks/useScheduleTimeline';

interface ScheduleViewProps {
  clinicId?: string;
  onOpenGoogleSettings?: () => void;
}

export function ScheduleView({ clinicId, onOpenGoogleSettings }: ScheduleViewProps) {
  const {
    professionals,
    activeAppointments,
    googleStatus,
    externalGoogleEventsCount,
    timezone,
    seeded,
    initialLoading,
    syncing,
    syncNotice,
    dismissSyncNotice,
    showCancelled,
    toggleShowCancelled,
    cancelledCount,
    confirmedCount,
    holdCount,
    timelineByDay,
    error,
    triggerManualSync
  } = useScheduleTimeline(clinicId);

  if (initialLoading) {
    return <ScheduleSkeleton />;
  }

  if (!seeded) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        <strong>Banco ainda sem profissionais cadastrados.</strong> Cadastre doutores na aba{' '}
        <strong>Doutores</strong> ou execute <code className="font-mono">npm run db:seed</code>.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <ScheduleHeaderAndStats
        timezone={timezone}
        googleStatus={googleStatus}
        syncing={syncing}
        confirmedCount={confirmedCount}
        holdCount={holdCount}
        externalGoogleEventsCount={externalGoogleEventsCount}
        onManualSync={triggerManualSync}
        onOpenGoogleSettings={onOpenGoogleSettings}
      />

      {syncNotice ? (
        <div className="rounded-xl bg-sky-50 border border-sky-200 px-4 py-2.5 text-xs font-medium text-sky-900 flex items-center justify-between gap-3">
          <span>{syncNotice}</span>
          <button
            type="button"
            onClick={dismissSyncNotice}
            className="cursor-pointer text-sky-700 hover:underline font-semibold"
          >
            Fechar
          </button>
        </div>
      ) : null}

      {error ? (
        <p className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
          {error}
        </p>
      ) : null}

      <ScheduleTimeline
        timelineByDay={timelineByDay}
        timezone={timezone}
        cancelledCount={cancelledCount}
        showCancelled={showCancelled}
        onToggleShowCancelled={toggleShowCancelled}
      />

      <ScheduleProfessionalsGrid
        professionals={professionals}
        activeAppointments={activeAppointments}
      />
    </div>
  );
}
