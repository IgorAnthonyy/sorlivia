'use client';

import { SimulatorChatPanel } from '@/components/Simulator/SimulatorChatPanel';
import { SimulatorContextSidebar } from '@/components/Simulator/SimulatorContextSidebar';
import { useSimulatorChat } from '@/hooks/useSimulatorChat';

export function SimulatorView({ clinicId }: { clinicId?: string }) {
  const {
    phone,
    setPhone,
    patientName,
    setPatientName,
    text,
    setText,
    snapshot,
    initialLoading,
    sending,
    recording,
    error,
    lastTranscript,
    sendText,
    resetConversation,
    uploadMediaFile,
    toggleRecording
  } = useSimulatorChat(clinicId);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <SimulatorChatPanel
        phone={phone}
        patientName={patientName}
        text={text}
        snapshot={snapshot}
        initialLoading={initialLoading}
        sending={sending}
        recording={recording}
        error={error}
        lastTranscript={lastTranscript}
        onPhoneChange={setPhone}
        onPatientNameChange={setPatientName}
        onTextChange={setText}
        onSendText={sendText}
        onReset={resetConversation}
        onUploadMedia={uploadMediaFile}
        onToggleRecording={toggleRecording}
      />

      <SimulatorContextSidebar
        snapshot={snapshot}
        fallbackPatientName={patientName}
        initialLoading={initialLoading}
      />
    </div>
  );
}
