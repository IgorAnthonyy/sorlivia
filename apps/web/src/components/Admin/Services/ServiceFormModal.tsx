'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '@/components/Modal';
import type { SaveServiceInput } from '@/hooks/useServicesAdmin';
import { formatReaisInput } from '@/lib/formatters';
import type { ClinicServiceItem } from '@/types/admin';

interface ServiceFormModalProps {
  open: boolean;
  editingService: ClinicServiceItem | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (input: SaveServiceInput) => Promise<void>;
}

export function ServiceFormModal({
  open,
  editingService,
  saving,
  onClose,
  onSubmit
}: ServiceFormModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [minPriceReais, setMinPriceReais] = useState('250,00');
  const [durationMinutes, setDurationMinutes] = useState('45');
  const [active, setActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    if (editingService) {
      setName(editingService.name);
      setDescription(editingService.description ?? '');
      setMinPriceReais(formatReaisInput(editingService.minPriceCents));
      setDurationMinutes(String(editingService.durationMinutes));
      setActive(editingService.active);
    } else {
      setName('');
      setDescription('');
      setMinPriceReais('250,00');
      setDurationMinutes('45');
      setActive(true);
    }
  }, [open, editingService]);

  const handleClose = () => {
    if (saving) return;
    setFormError(null);
    onClose();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      await onSubmit({
        editingId: editingService?.id ?? null,
        name,
        description,
        minPriceReais,
        durationMinutes,
        active
      });
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao salvar serviço.');
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={editingService ? 'Editar serviço' : 'Novo serviço'}
      subtitle="Configure o nome, preço mínimo e duração usados pela IA nos atendimentos."
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError ? (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {formError}
          </div>
        ) : null}

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Nome do serviço *
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex: Clareamento Dental"
            className="sorlivia-input"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Preço mínimo (R$) *
            </label>
            <input
              type="text"
              required
              value={minPriceReais}
              onChange={(e) => setMinPriceReais(e.target.value)}
              placeholder="900,00"
              className="sorlivia-input"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Duração (min) *
            </label>
            <input
              type="number"
              min={10}
              max={360}
              required
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(e.target.value)}
              className="sorlivia-input"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Descrição curta (opcional)
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Resumo usado pela IA para explicar o serviço ao paciente"
            className="sorlivia-input"
          />
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
            className="rounded border-slate-300 text-brand-600 focus:ring-brand-600"
          />
          Serviço ativo para consulta da IA
        </label>

        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={handleClose}
            disabled={saving}
            className="sorlivia-btn-secondary"
          >
            Cancelar
          </button>
          <button type="submit" disabled={saving} className="sorlivia-btn-primary">
            {saving ? 'Salvando...' : editingService ? 'Salvar alterações' : 'Adicionar serviço'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
