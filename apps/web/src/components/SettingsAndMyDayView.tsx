'use client';

import { useEffect, useState } from 'react';
import { apiRequest } from '@/lib/apiClient';

interface ProfessionalsResponse {
  seeded: boolean;
  clinic: {
    name: string;
    technicalResponsibleName: string;
    technicalResponsibleCro: string;
    evaluationPriceCents: number;
    evaluationPolicyText: string;
    emergencyPhone: string | null;
    timezone: string;
  } | null;
  professionals: Array<{
    id: string;
    name: string;
    cro: string;
    specialties: string[];
    icsUrl: string;
  }>;
}

export function SettingsAndMyDayView({ clinicId }: { clinicId?: string }) {
  const [data, setData] = useState<ProfessionalsResponse | null>(null);
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const qs = clinicId ? `?clinicId=${encodeURIComponent(clinicId)}` : '';
    apiRequest<ProfessionalsResponse>(`/api/panel/professionals${qs}`)
      .then((res) => {
        setData(res);
        setSelectedDoctorId(res.professionals?.[0]?.id ?? '');
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Erro ao carregar configurações.');
      });
  }, [clinicId]);

  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        {error}
      </div>
    );
  }

  if (data && !data.seeded) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
        <strong>Clínica ainda não populada.</strong> Rode a migration SQL no Supabase e execute{' '}
        <code className="font-mono">npm run db:seed</code>.
      </div>
    );
  }

  const clinic = data?.clinic;
  const doctor =
    data?.professionals.find((p) => p.id === selectedDoctorId) ?? data?.professionals[0] ?? null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <h2 className="text-base font-semibold text-slate-900">
          Configurações da Clínica (CFO & LGPD)
        </h2>
        {clinic ? (
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Clínica</dt>
              <dd className="font-medium text-slate-900">{clinic.name}</dd>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Responsável Técnico</dt>
              <dd className="font-medium text-slate-900">
                {clinic.technicalResponsibleName} — {clinic.technicalResponsibleCro}
              </dd>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Avaliação Particular</dt>
              <dd className="font-medium text-slate-900">
                R$ {(clinic.evaluationPriceCents / 100).toFixed(2).replace('.', ',')}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Telefone Urgência P0</dt>
              <dd className="font-medium text-slate-900">{clinic.emergencyPhone ?? 'Não definido'}</dd>
            </div>
          </dl>
        ) : (
          <p className="text-xs text-slate-500">Carregando dados da clínica...</p>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Espelho Somente Leitura (.ics)
            </h2>
            <p className="text-xs text-slate-500">
              Link real gerado com o token revogável do profissional no banco
            </p>
          </div>
          {data?.professionals && data.professionals.length > 0 ? (
            <select
              value={selectedDoctorId}
              onChange={(e) => setSelectedDoctorId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
            >
              {data.professionals.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          ) : null}
        </div>

        {doctor ? (
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-2">
            <p className="text-[11px] font-semibold uppercase text-slate-500">
              URL Real do Feed iCal (.ics) — {doctor.name}
            </p>
            <code className="block break-all text-xs text-teal-700">{doctor.icsUrl}</code>
            <a
              href={doctor.icsUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-block rounded-md bg-teal-600 hover:bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white"
            >
              Testar download .ics agora
            </a>
          </div>
        ) : (
          <p className="text-xs text-slate-500">Carregando profissionais...</p>
        )}
      </section>
    </div>
  );
}
