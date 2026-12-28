'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '@/components/Modal';
import type { SaveProfessionalInput } from '@/hooks/useProfessionalsAdmin';
import type { ProfessionalAdminItem } from '@/types/admin';

const SPECIALTY_SUGGESTIONS = [
  'Implantes',
  'Estética',
  'Lentes de Contato Dental',
  'Ortodontia',
  'Endodontia',
  'Reabilitação Oral',
  'Clareamento',
  'Avaliação Geral'
];

interface ProfessionalFormModalProps {
  open: boolean;
  editingProf: ProfessionalAdminItem | null;
  busy: boolean;
  onClose: () => void;
  onSubmit: (input: SaveProfessionalInput) => Promise<void>;
}

export function ProfessionalFormModal({
  open,
  editingProf,
  busy,
  onClose,
  onSubmit
}: ProfessionalFormModalProps) {
  const [name, setName] = useState('');
  const [cro, setCro] = useState('');
  const [specialtiesText, setSpecialtiesText] = useState('Avaliação Geral');
  const [durationMinutes, setDurationMinutes] = useState('45');
  const [active, setActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    if (editingProf) {
      setName(editingProf.name);
      setCro(editingProf.cro);
      setSpecialtiesText(editingProf.specialties.join(', '));
      setDurationMinutes(String(editingProf.defaultEvaluationMinutes));
      setActive(editingProf.active);
    } else {
      setName('');
      setCro('');
      setSpecialtiesText('Avaliação Geral');
      setDurationMinutes('45');
      setActive(true);
    }
  }, [open, editingProf]);

  const handleClose = () => {
    if (busy) return;
    setFormError(null);
    onClose();
  };

  const appendSpecialty = (spec: string) => {
    const current = specialtiesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!current.some((s) => s.toLowerCase() === spec.toLowerCase())) {
      setSpecialtiesText([...current, spec].join(', '));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      await onSubmit({
        editingId: editingProf?.id ?? null,
        name,
        cro,
        specialtiesText,
        durationMinutes,
        active
      });
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao salvar profissional.');
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={editingProf ? 'Editar profissional' : 'Novo doutor'}
      subtitle="Especialidades e duração usadas pela IA ao sugerir horários."
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {formError ? (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {formError}
          </div>
        ) : null}

        <label className="block">
          <span className="font-semibold text-slate-700">Nome do(a) Doutor(a) *</span>
          <input
            required
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex: Dr. Rafael Oliveira"
            className="sorlivia-input mt-1"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="font-semibold text-slate-700">CRO *</span>
            <input
              required
              type="text"
              value={cro}
              onChange={(e) => setCro(e.target.value)}
              placeholder="Ex: CRO-SP 554433"
              className="sorlivia-input mt-1"
            />
          </label>

          <label className="block">
            <span className="font-semibold text-slate-700">Duração da Avaliação (min) *</span>
            <input
              required
              type="number"
              min={10}
              max={240}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(e.target.value)}
              className="sorlivia-input mt-1"
            />
          </label>
        </div>

        <label className="block">
          <span className="font-semibold text-slate-700">
            Especialidades (separadas por vírgula) *
          </span>
          <input
            required
            type="text"
            value={specialtiesText}
            onChange={(e) => setSpecialtiesText(e.target.value)}
            placeholder="Implantes, Reabilitação Oral, Avaliação Geral"
            className="sorlivia-input mt-1"
          />
        </label>

        <div className="flex flex-wrap gap-1.5">
          {SPECIALTY_SUGGESTIONS.map((spec) => (
            <button
              key={spec}
              type="button"
              onClick={() => appendSpecialty(spec)}
              className="cursor-pointer rounded-full border border-slate-200 bg-slate-50 hover:bg-brand-50 hover:border-brand-300 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition"
            >
              + {spec}
            </button>
          ))}
        </div>

        <label className="flex cursor-pointer items-center gap-2 pt-1">
          <input
            type="checkbox"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
            className="rounded border-slate-300 text-brand-600 focus:ring-brand-600"
          />
          <span className="text-slate-700 font-medium">Profissional ativo para agendamentos</span>
        </label>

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
            {busy ? 'Salvando...' : editingProf ? 'Salvar alterações' : 'Cadastrar doutor'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
