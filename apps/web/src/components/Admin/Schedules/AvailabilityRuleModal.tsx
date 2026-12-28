'use client';

import { useState, type FormEvent } from 'react';
import { Modal } from '@/components/Modal';
import type { CreateRuleInput } from '@/hooks/useSchedulesAndBlocks';
import { WEEKDAYS } from '@/lib/formatters';

interface AvailabilityRuleModalProps {
  open: boolean;
  professionalName: string;
  busy: boolean;
  onClose: () => void;
  onSubmit: (input: CreateRuleInput) => Promise<void>;
}

export function AvailabilityRuleModal({
  open,
  professionalName,
  busy,
  onClose,
  onSubmit
}: AvailabilityRuleModalProps) {
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [startTimeLocal, setStartTimeLocal] = useState('09:00');
  const [endTimeLocal, setEndTimeLocal] = useState('12:00');
  const [formError, setFormError] = useState<string | null>(null);

  const handleClose = () => {
    if (busy) return;
    setFormError(null);
    onClose();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      await onSubmit({ dayOfWeek, startTimeLocal, endTimeLocal });
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao adicionar turno.');
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Novo turno semanal"
      subtitle={`Adicionar horário recorrente para ${professionalName}.`}
      size="sm"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {formError ? (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {formError}
          </div>
        ) : null}

        <label className="block">
          <span className="font-semibold text-slate-700">Dia da semana *</span>
          <select
            value={dayOfWeek}
            onChange={(e) => setDayOfWeek(Number(e.target.value))}
            className="sorlivia-input mt-1"
          >
            {WEEKDAYS.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="font-semibold text-slate-700">Início *</span>
            <input
              required
              type="time"
              value={startTimeLocal}
              onChange={(e) => setStartTimeLocal(e.target.value)}
              className="sorlivia-input mt-1"
            />
          </label>
          <label className="block">
            <span className="font-semibold text-slate-700">Término *</span>
            <input
              required
              type="time"
              value={endTimeLocal}
              onChange={(e) => setEndTimeLocal(e.target.value)}
              className="sorlivia-input mt-1"
            />
          </label>
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={handleClose}
            disabled={busy}
            className="sorlivia-btn-secondary"
          >
            Cancelar
          </button>
          <button type="submit" disabled={busy} className="sorlivia-btn-primary">
            {busy ? 'Salvando...' : 'Adicionar turno'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
