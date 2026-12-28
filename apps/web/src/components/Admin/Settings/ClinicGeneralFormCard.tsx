'use client';

import { Building2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { UpdateClinicGeneralInput } from '@/hooks/useClinicSettingsAndGoogle';
import { DEFAULT_TIMEZONE } from '@/lib/formatters';
import type { ClinicItem } from '@/types/admin';

interface ClinicGeneralFormCardProps {
  clinic: ClinicItem;
  saving: boolean;
  onSave: (input: UpdateClinicGeneralInput) => Promise<void>;
}

export function ClinicGeneralFormCard({ clinic, saving, onSave }: ClinicGeneralFormCardProps) {
  const [name, setName] = useState(clinic.name);
  const [technicalResponsibleName, setTechnicalResponsibleName] = useState(
    clinic.technicalResponsibleName
  );
  const [technicalResponsibleCro, setTechnicalResponsibleCro] = useState(
    clinic.technicalResponsibleCro
  );
  const [emergencyPhone, setEmergencyPhone] = useState(clinic.emergencyPhone ?? '');
  const [timezone, setTimezone] = useState(clinic.timezone || DEFAULT_TIMEZONE);

  useEffect(() => {
    setName(clinic.name);
    setTechnicalResponsibleName(clinic.technicalResponsibleName);
    setTechnicalResponsibleCro(clinic.technicalResponsibleCro);
    setEmergencyPhone(clinic.emergencyPhone ?? '');
    setTimezone(clinic.timezone || DEFAULT_TIMEZONE);
  }, [clinic]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onSave({
      name,
      technicalResponsibleName,
      technicalResponsibleCro,
      emergencyPhone,
      timezone
    });
  };

  return (
    <form onSubmit={handleSubmit} className="sorlivia-card p-6 space-y-4">
      <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
          <Building2 className="h-5 w-5" />
        </div>
        <div>
          <h2 className="font-display text-base font-bold text-slate-900">
            Dados da Clínica (CFO / LGPD)
          </h2>
          <p className="text-xs text-slate-500">
            Informações usadas pela IA nas respostas ao paciente e nos avisos éticos.
          </p>
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">Nome da clínica</label>
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="sorlivia-input"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Responsável Técnico
          </label>
          <input
            type="text"
            required
            value={technicalResponsibleName}
            onChange={(e) => setTechnicalResponsibleName(e.target.value)}
            className="sorlivia-input"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">CRO</label>
          <input
            type="text"
            required
            value={technicalResponsibleCro}
            onChange={(e) => setTechnicalResponsibleCro(e.target.value)}
            className="sorlivia-input"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Telefone de urgência (P0)
          </label>
          <input
            type="text"
            value={emergencyPhone}
            onChange={(e) => setEmergencyPhone(e.target.value)}
            placeholder="(11) 99999-0000"
            className="sorlivia-input"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Fuso horário</label>
          <input
            type="text"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            className="sorlivia-input"
          />
        </div>
      </div>

      <p className="rounded-xl border border-brand-200/70 bg-brand-50/50 px-3.5 py-2.5 text-xs text-brand-900">
        Valores e descrições dos atendimentos (incluindo consulta de avaliação) são gerenciados na
        aba <strong>Serviços &amp; Preços</strong>.
      </p>

      <button type="submit" disabled={saving} className="sorlivia-btn-primary">
        {saving ? 'Salvando...' : 'Salvar dados da clínica'}
      </button>
    </form>
  );
}
