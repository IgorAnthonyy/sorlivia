'use client';

import { ClinicGeneralFormCard } from '@/components/Admin/Settings/ClinicGeneralFormCard';
import { ClinicSettingsSkeleton } from '@/components/Admin/Settings/ClinicSettingsSkeleton';
import { GoogleCalendarIntegrationCard } from '@/components/Admin/Settings/GoogleCalendarIntegrationCard';
import { FeedbackBanner } from '@/components/FeedbackBanner';
import { useClinicSettingsAndGoogle } from '@/hooks/useClinicSettingsAndGoogle';
import type { ClinicItem } from '@/types/admin';

interface ClinicSettingsAndGoogleViewProps {
  clinic: ClinicItem | null;
  onClinicUpdated: () => Promise<void>;
}

export function ClinicSettingsAndGoogleView({
  clinic,
  onClinicUpdated
}: ClinicSettingsAndGoogleViewProps) {
  const {
    savingClinic,
    googleStatus,
    googleCalendars,
    selectedCalendarId,
    setSelectedCalendarId,
    loadingGoogleStatus,
    googleLoading,
    feedback,
    saveClinic,
    connectGoogle,
    selectGoogleCalendar,
    disconnectGoogle
  } = useClinicSettingsAndGoogle(clinic, onClinicUpdated);

  if (!clinic) {
    return <ClinicSettingsSkeleton />;
  }

  return (
    <div className="space-y-5">
      <FeedbackBanner feedback={feedback} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ClinicGeneralFormCard clinic={clinic} saving={savingClinic} onSave={saveClinic} />

        <GoogleCalendarIntegrationCard
          googleStatus={googleStatus}
          googleCalendars={googleCalendars}
          selectedCalendarId={selectedCalendarId}
          loadingStatus={loadingGoogleStatus}
          busy={googleLoading}
          onSelectCalendarId={setSelectedCalendarId}
          onConnect={connectGoogle}
          onSaveCalendar={selectGoogleCalendar}
          onDisconnect={disconnectGoogle}
        />
      </div>
    </div>
  );
}
