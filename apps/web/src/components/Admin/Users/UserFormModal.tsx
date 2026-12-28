'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '@/components/Modal';
import type { SaveUserInput } from '@/hooks/useUsersAdmin';
import type { AppUserAdminItem, AppUserRole, ClinicItem } from '@/types/admin';

interface UserFormModalProps {
  open: boolean;
  editingUser: AppUserAdminItem | null;
  clinics: ClinicItem[];
  saving: boolean;
  onClose: () => void;
  onSubmit: (input: SaveUserInput) => Promise<void>;
}

export function UserFormModal({
  open,
  editingUser,
  clinics,
  saving,
  onClose,
  onSubmit
}: UserFormModalProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<AppUserRole>('CLINIC_MANAGER');
  const [clinicId, setClinicId] = useState<string>(clinics[0]?.id ?? '');
  const [active, setActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    if (editingUser) {
      setFullName(editingUser.fullName);
      setEmail(editingUser.email);
      setPassword('');
      setRole(editingUser.role);
      setClinicId(editingUser.clinicId ?? clinics[0]?.id ?? '');
      setActive(editingUser.active);
    } else {
      setFullName('');
      setEmail('');
      setPassword('');
      setRole('CLINIC_MANAGER');
      setClinicId(clinics[0]?.id ?? '');
      setActive(true);
    }
  }, [open, editingUser, clinics]);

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
        editingId: editingUser?.id ?? null,
        fullName,
        email,
        password,
        role,
        clinicId,
        active
      });
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao salvar usuário.');
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={editingUser ? 'Editar usuário' : 'Novo usuário'}
      subtitle="Defina credenciais, perfil de acesso e vínculo com clínica."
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
            Nome completo *
          </label>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Ex: Dra. Juliana Rocha"
            className="sorlivia-input"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">E-mail *</label>
          <input
            type="email"
            required
            disabled={Boolean(editingUser)}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="gestor@clinica.com.br"
            className="sorlivia-input disabled:bg-slate-50 disabled:text-slate-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            {editingUser
              ? 'Nova senha (vazio mantém atual)'
              : 'Senha inicial (mín. 6 dígitos) *'}
          </label>
          <input
            type="password"
            required={!editingUser}
            minLength={editingUser ? 0 : 6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••"
            className="sorlivia-input"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Perfil *</label>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as AppUserRole)}
            className="sorlivia-input"
          >
            <option value="CLINIC_MANAGER">Gestor de Clínica (acesso restrito)</option>
            <option value="SORLIVIA_ADMIN">Admin Sorlivia (acesso global)</option>
          </select>
        </div>

        {role === 'CLINIC_MANAGER' ? (
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Clínica vinculada *
            </label>
            <select
              value={clinicId}
              required
              onChange={(e) => setClinicId(e.target.value)}
              className="sorlivia-input"
            >
              {clinics.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 pt-1">
          <input
            type="checkbox"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
            className="rounded border-slate-300 text-brand-600 focus:ring-brand-600"
          />
          Usuário ativo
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
            {saving ? 'Salvando...' : editingUser ? 'Salvar alterações' : 'Criar usuário'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
