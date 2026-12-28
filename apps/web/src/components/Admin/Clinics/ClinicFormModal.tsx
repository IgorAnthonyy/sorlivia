'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '@/components/Modal';
import type { SaveClinicInput } from '@/hooks/useClinicsAdmin';
import { DEFAULT_TIMEZONE, slugifyClient, TIMEZONE_OPTIONS } from '@/lib/formatters';
import type { ClinicItem } from '@/types/admin';

const DEFAULT_HOURS_TEXT = '08:30-18:30';

interface ClinicFormModalProps {
  open: boolean;
  editingClinic: ClinicItem | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: (input: SaveClinicInput) => Promise<void>;
}

export function ClinicFormModal({
  open,
  editingClinic,
  saving,
  onClose,
  onSubmit
}: ClinicFormModalProps) {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [rtName, setRtName] = useState('');
  const [rtCro, setRtCro] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [timezone, setTimezone] = useState(DEFAULT_TIMEZONE);
  const [businessHoursRange, setBusinessHoursRange] = useState(DEFAULT_HOURS_TEXT);
  const [metaPhoneNumberId, setMetaPhoneNumberId] = useState('');
  const [metaWabaId, setMetaWabaId] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    if (editingClinic) {
      setName(editingClinic.name);
      setSlug(editingClinic.slug);
      setSlugTouched(true);
      setRtName(editingClinic.technicalResponsibleName);
      setRtCro(editingClinic.technicalResponsibleCro);
      setEmergencyPhone(editingClinic.emergencyPhone ?? '');
      setTimezone(editingClinic.timezone || DEFAULT_TIMEZONE);
      const mon = editingClinic.businessHoursJson?.monday;
      setBusinessHoursRange(mon ? `${mon.start}-${mon.end}` : DEFAULT_HOURS_TEXT);
      setMetaPhoneNumberId(editingClinic.metaPhoneNumberId ?? '');
      setMetaWabaId(editingClinic.metaWabaId ?? '');
    } else {
      setName('');
      setSlug('');
      setSlugTouched(false);
      setRtName('');
      setRtCro('');
      setEmergencyPhone('');
      setTimezone(DEFAULT_TIMEZONE);
      setBusinessHoursRange(DEFAULT_HOURS_TEXT);
      setMetaPhoneNumberId('');
      setMetaWabaId('');
    }
  }, [open, editingClinic]);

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
        editingId: editingClinic?.id ?? null,
        name,
        slug,
        technicalResponsibleName: rtName,
        technicalResponsibleCro: rtCro,
        emergencyPhone,
        timezone,
        businessHoursRange,
        metaPhoneNumberId,
        metaWabaId
      });
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao salvar clínica.');
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={editingClinic ? 'Editar clínica' : 'Nova clínica'}
      subtitle="Dados cadastrais e identificação do Responsável Técnico (CFO)."
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {formError ? (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {formError}
          </div>
        ) : null}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <label className="block">
            <span className="font-semibold text-slate-700">Nome da clínica *</span>
            <input
              required
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!slugTouched) setSlug(slugifyClient(e.target.value));
              }}
              placeholder="Ex: Odonto Sorriso Paulista"
              className="sorlivia-input mt-1"
            />
          </label>

          <label className="block">
            <span className="font-semibold text-slate-700">Slug (identificador único)</span>
            <input
              type="text"
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value);
              }}
              placeholder="odonto-sorriso-paulista"
              className="sorlivia-input mt-1 font-mono"
            />
          </label>

          <label className="block">
            <span className="font-semibold text-slate-700">Responsável Técnico (CFO) *</span>
            <input
              required
              type="text"
              value={rtName}
              onChange={(e) => setRtName(e.target.value)}
              placeholder="Ex: Dra. Helena Duarte"
              className="sorlivia-input mt-1"
            />
          </label>

          <label className="block">
            <span className="font-semibold text-slate-700">CRO do Responsável *</span>
            <input
              required
              type="text"
              value={rtCro}
              onChange={(e) => setRtCro(e.target.value)}
              placeholder="Ex: CRO-SP 987654"
              className="sorlivia-input mt-1"
            />
          </label>

          <label className="block">
            <span className="font-semibold text-slate-700">Telefone de Urgência (P0)</span>
            <input
              type="text"
              value={emergencyPhone}
              onChange={(e) => setEmergencyPhone(e.target.value)}
              placeholder="(11) 99999-0000"
              className="sorlivia-input mt-1"
            />
          </label>

          <label className="block">
            <span className="font-semibold text-slate-700">Fuso Horário (IANA)</span>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="sorlivia-input mt-1"
            >
              {TIMEZONE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block md:col-span-2">
            <span className="font-semibold text-slate-700">Horário Comercial (Seg–Sex)</span>
            <input
              type="text"
              value={businessHoursRange}
              onChange={(e) => setBusinessHoursRange(e.target.value)}
              placeholder="08:30-18:30"
              className="sorlivia-input mt-1 font-mono"
            />
          </label>
        </div>

        <p className="rounded-xl border border-brand-200/70 bg-brand-50/50 px-3.5 py-2.5 text-xs text-brand-900">
          Valores e descrições dos serviços (incluindo consulta de avaliação) são configurados na
          aba <strong>Serviços &amp; Preços</strong> dentro de cada clínica.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-2 border-t border-slate-100">
          <label className="block">
            <span className="font-semibold text-slate-600">Meta Phone Number ID (opcional)</span>
            <input
              type="text"
              value={metaPhoneNumberId}
              onChange={(e) => setMetaPhoneNumberId(e.target.value)}
              placeholder="WhatsApp Cloud API"
              className="sorlivia-input mt-1 font-mono"
            />
          </label>

          <label className="block">
            <span className="font-semibold text-slate-600">Meta WABA ID (opcional)</span>
            <input
              type="text"
              value={metaWabaId}
              onChange={(e) => setMetaWabaId(e.target.value)}
              placeholder="ID da conta WhatsApp Business"
              className="sorlivia-input mt-1 font-mono"
            />
          </label>
        </div>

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
            {saving ? 'Salvando...' : editingClinic ? 'Salvar alterações' : 'Criar clínica'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
