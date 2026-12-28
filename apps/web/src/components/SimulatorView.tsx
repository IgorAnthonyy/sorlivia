'use client';

import {
  Activity,
  Bot,
  CalendarCheck2,
  FileAudio,
  ImagePlus,
  Mic,
  RotateCcw,
  Send,
  Square,
  UserCheck
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Skeleton } from '@/components/Skeleton';
import { apiRequest } from '@/lib/apiClient';

interface SimulatorSnapshot {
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

const QUICK_SCENARIOS = [
  { label: 'Quero avaliação grátis', text: 'Olá, vocês fazem avaliação grátis?' },
  { label: 'Dor forte e inchaço (P0)', text: 'Estou com dor forte e inchaço no rosto desde ontem' },
  {
    label: 'Agendar implante Dr. Carlos',
    text: 'Quero agendar avaliação de implante com o Dr. Carlos'
  },
  { label: 'PARAR (Opt-out)', text: 'PARAR' }
];

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result ?? '');
      const commaIndex = result.indexOf(',');
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(new Error('Falha ao ler arquivo de mídia.'));
    reader.readAsDataURL(blob);
  });
}

export function SimulatorView({ clinicId }: { clinicId?: string }) {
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
  const chatEndRef = useRef<HTMLDivElement | null>(null);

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

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [snapshot?.messages.length]);

  const sendPayload = async (payload: {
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
  };

  const handleSendText = async (overrideText?: string) => {
    const content = (overrideText ?? text).trim();
    if (!content || sending) return;
    if (!overrideText) setText('');
    await sendPayload({ kind: 'text', text: content });
  };

  const handleReset = async () => {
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
  };

  const handleFileUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
    kind: 'audio' | 'image'
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const base64 = await blobToBase64(file);
    await sendPayload({
      kind,
      mediaBase64: base64,
      mimeType: file.type || (kind === 'audio' ? 'audio/webm' : 'image/jpeg')
    });
  };

  const toggleRecording = async () => {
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
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <section className="lg:col-span-8 sorlivia-card flex flex-col overflow-hidden">
        <header className="bg-gradient-to-r from-brand-800 to-brand-700 text-white px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold">Simulador WhatsApp — Sorlivia</h2>
            <p className="text-xs text-cyan-100/90 mt-0.5">
              Valide texto, áudio (STT), foto clínica (P1), travas CFO, agenda real e resposta humana
            </p>
          </div>
          <button
            type="button"
            onClick={handleReset}
            disabled={sending}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 px-3.5 py-2 text-xs font-semibold transition disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reiniciar conversa
          </button>
        </header>

        <div className="border-b border-slate-200 bg-slate-50/80 px-4 py-3 flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Telefone de teste"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono w-40 focus:border-brand-600 focus:outline-none"
          />
          <input
            type="text"
            value={patientName}
            onChange={(e) => setPatientName(e.target.value)}
            placeholder="Nome do paciente"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs w-40 focus:border-brand-600 focus:outline-none"
          />
          <span className="ml-auto text-xs text-slate-600">
            Estado: <strong className="font-mono text-slate-900">{snapshot?.state ?? 'NOVA_CONVERSA'}</strong>
          </span>
          {snapshot?.aiPaused ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5 text-xs font-bold">
              <UserCheck className="h-3.5 w-3.5" />
              IA Pausada
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-health-100 text-health-700 px-2.5 py-0.5 text-xs font-bold">
              <Bot className="h-3.5 w-3.5" />
              IA Ativa
            </span>
          )}
        </div>

        <div className="border-b border-slate-100 px-4 py-2.5 flex flex-wrap gap-2 bg-white">
          {QUICK_SCENARIOS.map((sc) => (
            <button
              key={sc.label}
              type="button"
              disabled={sending}
              onClick={() => handleSendText(sc.text)}
              className="cursor-pointer rounded-full border border-slate-200 bg-slate-50 hover:bg-brand-50 hover:border-brand-300 hover:text-brand-800 px-3 py-1 text-xs font-medium text-slate-700 transition"
            >
              {sc.label}
            </button>
          ))}
        </div>

        {error ? (
          <div className="mx-4 mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            {error}
          </div>
        ) : null}

        {lastTranscript ? (
          <div className="mx-4 mt-3 rounded-xl border border-brand-200 bg-brand-50 px-3.5 py-2.5 text-xs text-brand-900">
            <strong>Transcrição STT:</strong> {lastTranscript}
          </div>
        ) : null}

        <div className="flex-1 min-h-[360px] max-h-[500px] overflow-y-auto p-5 space-y-3 bg-[#eef4f6]">
          {initialLoading ? (
            <div
              role="status"
              aria-busy="true"
              aria-label="Carregando conversa do simulador"
              className="space-y-3"
            >
              <span className="sr-only">Carregando conversa...</span>
              <Skeleton className="ml-auto h-12 w-2/3 rounded-2xl bg-white/80" />
              <Skeleton className="h-16 w-3/4 rounded-2xl bg-white/80" />
              <Skeleton className="ml-auto h-10 w-1/2 rounded-2xl bg-white/80" />
            </div>
          ) : !snapshot || snapshot.messages.length === 0 ? (
            <div className="text-center text-xs text-slate-600 bg-white/90 border border-slate-200/80 rounded-2xl p-5 max-w-md mx-auto shadow-soft">
              Nenhuma mensagem ainda para <strong className="font-mono">{phone}</strong>. Escolha um
              atalho acima ou digite abaixo para iniciar o atendimento.
            </div>
          ) : (
            snapshot.messages.map((msg) => {
              const isPatient = msg.author === 'PATIENT';
              const isHuman = msg.author === 'HUMAN';
              return (
                <div
                  key={msg.id}
                  className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                    isPatient
                      ? 'ml-auto bg-[#d7f5e8] text-slate-900 rounded-tr-sm border border-emerald-200/70'
                      : isHuman
                        ? 'bg-amber-50 border border-amber-200 text-slate-900 rounded-tl-sm'
                        : 'bg-white border border-slate-200/70 text-slate-900 rounded-tl-sm'
                  }`}
                >
                  <p className="whitespace-pre-wrap leading-relaxed">{msg.contentText}</p>
                  {msg.mediaStorageKey ? (
                    <p className="mt-1.5 text-[11px] font-mono text-brand-700">
                      Cofre S3: {msg.mediaStorageKey}
                    </p>
                  ) : null}
                  <span className="mt-1 block text-[10px] text-slate-500">
                    {isPatient
                      ? 'Paciente'
                      : isHuman
                        ? 'Recepção Humana'
                        : msg.author === 'SYSTEM'
                          ? 'Orquestrador (Guardrail)'
                          : 'IA Sorlivia'}{' '}
                    •{' '}
                    {new Date(msg.createdAt).toLocaleTimeString('pt-BR', {
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </span>
                </div>
              );
            })
          )}
          <div ref={chatEndRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendText();
          }}
          className="border-t border-slate-200 bg-white p-3.5 flex flex-wrap items-center gap-2"
        >
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Digite como paciente..."
            className="sorlivia-input flex-1 min-w-[200px]"
          />

          <button
            type="button"
            disabled={sending}
            onClick={toggleRecording}
            className={
              recording
                ? 'inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white animate-pulse'
                : 'sorlivia-btn-secondary py-2'
            }
          >
            {recording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
            {recording ? 'Parar' : 'Áudio'}
          </button>

          <label className="sorlivia-btn-secondary py-2">
            <FileAudio className="h-3.5 w-3.5" />
            Arquivo
            <input
              type="file"
              accept="audio/*"
              className="hidden"
              disabled={sending}
              onChange={(e) => handleFileUpload(e, 'audio')}
            />
          </label>

          <label className="sorlivia-btn-secondary py-2">
            <ImagePlus className="h-3.5 w-3.5" />
            Foto (P1)
            <input
              type="file"
              accept="image/*"
              className="hidden"
              disabled={sending}
              onChange={(e) => handleFileUpload(e, 'image')}
            />
          </label>

          <button
            type="submit"
            disabled={sending || !text.trim()}
            className="sorlivia-btn-accent px-4 py-2"
          >
            <Send className="h-3.5 w-3.5" />
            {sending ? 'Enviando...' : 'Enviar'}
          </button>
        </form>
      </section>

      <aside className="lg:col-span-4 space-y-5">
        <div className="sorlivia-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-brand-600" />
            <h3 className="font-display text-sm font-bold text-slate-900">
              Contexto em Tempo Real
            </h3>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 text-xs space-y-1">
            <p className="text-slate-600">
              Prioridade:{' '}
              <strong className="text-slate-900">
                {snapshot?.handoffPriority ? snapshot.handoffPriority : 'Fluxo IA'}
              </strong>
            </p>
            <p className="text-slate-600">
              Paciente:{' '}
              <strong className="text-slate-900">{snapshot?.patientName ?? patientName}</strong>
            </p>
          </div>
          {snapshot?.handoffReason ? (
            <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3">
              {snapshot.handoffReason}
            </p>
          ) : null}
          <p className="text-xs leading-relaxed text-slate-500">
            Envie &ldquo;Dor forte e inchaço&rdquo; ou uma foto clínica aqui e abra a aba{' '}
            <strong className="text-slate-700">Inbox</strong> para responder como recepção humana.
          </p>
        </div>

        <div className="sorlivia-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <CalendarCheck2 className="h-4 w-4 text-health-600" />
            <h3 className="font-display text-sm font-bold text-slate-900">
              Agendamentos deste Paciente
            </h3>
          </div>
          {initialLoading ? (
            <div role="status" aria-busy="true" className="space-y-2.5">
              <span className="sr-only">Carregando agendamentos...</span>
              <div className="rounded-xl border border-slate-200/80 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Skeleton className="h-3.5 w-28" />
                  <Skeleton className="h-4 w-20 rounded-full" />
                </div>
                <Skeleton className="h-3 w-36" />
                <Skeleton className="h-3 w-24" />
              </div>
            </div>
          ) : !snapshot || snapshot.appointments.length === 0 ? (
            <p className="text-xs text-slate-500">Nenhum agendamento criado nesta conversa.</p>
          ) : (
            <ul className="space-y-2.5">
              {snapshot.appointments.map((appt) => (
                <li
                  key={appt.id}
                  className="rounded-xl border border-slate-200/90 bg-slate-50/60 p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{appt.specialty}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        appt.status === 'CONFIRMADO'
                          ? 'bg-health-100 text-health-700'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {appt.status}
                    </span>
                  </div>
                  <p className="text-slate-600">{appt.professionalName}</p>
                  <p className="text-slate-500">
                    {new Date(appt.startsAt).toLocaleString('pt-BR', {
                      dateStyle: 'short',
                      timeStyle: 'short'
                    })}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}
