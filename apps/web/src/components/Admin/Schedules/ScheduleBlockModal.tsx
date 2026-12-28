'use client';

import { useState, type FormEvent } from 'react';
import { Modal } from '@/components/Modal';
import type { CreateBlockInput } from '@/hooks/useSchedulesAndBlocks';
import type { ProfessionalAdminItem } from '@/types/admin';

interface ScheduleBlockModalProps {
  open: boolean;
  professionals: ProfessionalAdminItem[];
  busy: boolean;
  onClose: () => void;
  onSubmit: (input: CreateBlockInput) => Promise<void>;
}

export function ScheduleBlockModal({
  open,
  professionals,
  busy,
  onClose,
  onSubmit
}: ScheduleBlockModalProps) {
  const [blockTarget, setBlockTarget] = useState('ALL');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const resetAndClose = () => {
    if (busy) return;
    setFormError(null);
    onClose();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      await onSubmit({ blockTarget, startsAt, endsAt, reason });
      setReason('');
      setStartsAt('');
      setEndsAt('');
      setBlockTarget('ALL');
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao criar bloqueio.');
    }
  };

  return (
    <Modal
      open={open}
      onClose={resetAndClose}
      title="Novo bloqueio de agenda"
      subtitle="Impede agendamentos da IA durante feriados, férias ou compromissos."
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {formError ? (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {formError}
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="font-semibold text-slate-700">Aplicar para</span>
            <select
              value={blockTarget}
              onChange={(e) => setBlockTarget(e.target.value)}
              className="sorlivia-input mt-1 text-xs"
            >
              <option value="ALL">Toda a clínica (todos os doutores ativos)</option>
              {professionals.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="font-semibold text-slate-700">Motivo *</span>
            <input
              required
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ex: Feriado, Férias, Congresso"
              className="sorlivia-input mt-1 text-xs"
            />
          </label>

          <label className="block">
            <span className="font-semibold text-slate-700">Início *</span>
            <input
              required
              type="datetime-local"
              value={startsAt}
              onChange={(e) => setStartsAt(e.target.value)}
              className="sorlivia-input mt-1 text-xs"
            />
          </label>

          <label className="block">
            <span className="font-semibold text-slate-700">Término *</span>
            <input
              required
              type="datetime-local"
              value={endsAt}
              onChange={(e) => setEndsAt(e.target.value)}
              className="sorlivia-input mt-1 text-xs"
            />
          </label>
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={resetAndClose}
            disabled={busy}
            className="sorlivia-btn-secondary"
          >
            Cancelar
          </button>
          <button type="submit" disabled={busy} className="sorlivia-btn-primary">
            {busy ? 'Salvando...' : 'Cadastrar bloqueio'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
