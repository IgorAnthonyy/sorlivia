'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '@/lib/apiClient';
import { blobToBase64 } from '@/lib/formatters';

export interface SimulatorSnapshot {
  phone: string;
  patientName: string | null;
  conversationId: string | null;
  state: string;
  aiPaused: boolean;
  handoffPriority: string | null;
  handoffReason: string | null;
  summary: string | null;
  messages: Array<{
    id: string;
    direction: string;
    author: string;
    type: string;
    contentText: string | null;
    mediaStorageKey: string | null;
    createdAt: string;
  }>;
  appointments: Array<{
    id: string;
    professionalName: string;
    specialty: string;
    startsAt: string;
    endsAt: string;
    status: string;
  }>;
}

export function useSimulatorChat(clinicId?: string) {
  const [phone, setPhone] = useState('5511999990001');
  const [patientName, setPatientName] = useState('João Teste');
  const [text, setText] = useState('');
  const [snapshot, setSnapshot] = useState<SimulatorSnapshot | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastTranscript, setLastTranscript] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const fetchConversation = useCallback(async () => {
    try {
      const qs = clinicId ? `?clinicId=${encodeURIComponent(clinicId)}` : '';
      const data = await apiRequest<SimulatorSnapshot>(
        `/api/simulator/conversations/${encodeURIComponent(phone)}${qs}`
      );
      setSnapshot(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao conectar na API.');
    } finally {
      setInitialLoading(false);
    }
  }, [phone, clinicId]);

  useEffect(() => {
    setInitialLoading(true);
    fetchConversation();
    const timer = setInterval(fetchConversation, 2500);
    return () => clearInterval(timer);
  }, [fetchConversation]);

  const sendPayload = useCallback(
    async (payload: {
      kind: 'text' | 'audio' | 'image';
      text?: string;
      mediaBase64?: string;
      mimeType?: string;
    }) => {
      setSending(true);
      setError(null);
      setLastTranscript(null);
      try {
        const res = await apiRequest<{
          snapshot: SimulatorSnapshot;
          transcript?: string;
        }>('/api/simulator/messages', {
          method: 'POST',
          body: JSON.stringify({
            clinicId: clinicId || undefined,
            phone,
            patientName: patientName.trim() || undefined,
            ...payload
          })
        });
        setSnapshot(res.snapshot);
        if (res.transcript) {
          setLastTranscript(res.transcript);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao enviar mensagem.');
      } finally {
        setSending(false);
      }
    },
    [clinicId, phone, patientName]
  );

  const sendText = useCallback(
    async (overrideText?: string) => {
      const content = (overrideText ?? text).trim();
      if (!content || sending) return;
      if (!overrideText) setText('');
      await sendPayload({ kind: 'text', text: content });
    },
    [text, sending, sendPayload]
  );

  const resetConversation = useCallback(async () => {
    setSending(true);
    setError(null);
    setLastTranscript(null);
    try {
      await apiRequest('/api/simulator/reset', {
        method: 'POST',
        body: JSON.stringify({ clinicId: clinicId || undefined, phone })
      });
      await fetchConversation();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao reiniciar conversa.');
    } finally {
      setSending(false);
    }
  }, [clinicId, phone, fetchConversation]);

  const uploadMediaFile = useCallback(
    async (file: File, kind: 'audio' | 'image') => {
      const base64 = await blobToBase64(file);
      await sendPayload({
        kind,
        mediaBase64: base64,
        mimeType: file.type || (kind === 'audio' ? 'audio/webm' : 'image/jpeg')
      });
    },
    [sendPayload]
  );

  const toggleRecording = useCallback(async () => {
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const base64 = await blobToBase64(blob);
        await sendPayload({
          kind: 'audio',
          mediaBase64: base64,
          mimeType: blob.type || 'audio/webm'
        });
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError('Não foi possível acessar o microfone. Você também pode enviar um arquivo de áudio.');
    }
  }, [recording, sendPayload]);

  return {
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
  };
}
