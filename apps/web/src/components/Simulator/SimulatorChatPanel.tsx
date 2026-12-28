'use client';

import {
  Bot,
  FileAudio,
  ImagePlus,
  Mic,
  RotateCcw,
  Send,
  Square,
  UserCheck
} from 'lucide-react';
import { useEffect, useRef, type ChangeEvent } from 'react';
import { Skeleton } from '@/components/Skeleton';
import type { SimulatorSnapshot } from '@/hooks/useSimulatorChat';
import { formatTimePtBr } from '@/lib/formatters';

const QUICK_SCENARIOS = [
  { label: 'Quero avaliação grátis', text: 'Olá, vocês fazem avaliação grátis?' },
  {
    label: 'Dor forte e inchaço (P0)',
    text: 'Estou com dor forte e inchaço no rosto desde ontem'
  },
  {
    label: 'Agendar implante Dr. Carlos',
    text: 'Quero agendar avaliação de implante com o Dr. Carlos'
  },
  { label: 'PARAR (Opt-out)', text: 'PARAR' }
];

interface SimulatorChatPanelProps {
  phone: string;
  patientName: string;
  text: string;
  snapshot: SimulatorSnapshot | null;
  initialLoading: boolean;
  sending: boolean;
  recording: boolean;
  error: string | null;
  lastTranscript: string | null;
  onPhoneChange: (value: string) => void;
  onPatientNameChange: (value: string) => void;
  onTextChange: (value: string) => void;
  onSendText: (overrideText?: string) => void;
  onReset: () => void;
  onUploadMedia: (file: File, kind: 'audio' | 'image') => void;
  onToggleRecording: () => void;
}

export function SimulatorChatPanel({
  phone,
  patientName,
  text,
  snapshot,
  initialLoading,
  sending,
  recording,
  error,
  lastTranscript,
  onPhoneChange,
  onPatientNameChange,
  onTextChange,
  onSendText,
  onReset,
  onUploadMedia,
  onToggleRecording
}: SimulatorChatPanelProps) {
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [snapshot?.messages.length]);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>, kind: 'audio' | 'image') => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    onUploadMedia(file, kind);
  };

  return (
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
          onClick={onReset}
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
          onChange={(e) => onPhoneChange(e.target.value)}
          placeholder="Telefone de teste"
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono w-40 focus:border-brand-600 focus:outline-none"
        />
        <input
          type="text"
          value={patientName}
          onChange={(e) => onPatientNameChange(e.target.value)}
          placeholder="Nome do paciente"
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs w-40 focus:border-brand-600 focus:outline-none"
        />
        <span className="ml-auto text-xs text-slate-600">
          Estado:{' '}
          <strong className="font-mono text-slate-900">{snapshot?.state ?? 'NOVA_CONVERSA'}</strong>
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
            onClick={() => onSendText(sc.text)}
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
                  • {formatTimePtBr(msg.createdAt)}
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
          onSendText();
        }}
        className="border-t border-slate-200 bg-white p-3.5 flex flex-wrap items-center gap-2"
      >
        <input
          type="text"
          value={text}
          onChange={(e) => onTextChange(e.target.value)}
          placeholder="Digite como paciente..."
          className="sorlivia-input flex-1 min-w-[200px]"
        />

        <button
          type="button"
          disabled={sending}
          onClick={onToggleRecording}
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
            onChange={(e) => handleFileChange(e, 'audio')}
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
            onChange={(e) => handleFileChange(e, 'image')}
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
  );
}
