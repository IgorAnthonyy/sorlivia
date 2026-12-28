'use client';

import {
  Building2,
  CalendarDays,
  Clock3,
  Inbox,
  MessageSquareText,
  Settings2,
  Sparkles,
  Stethoscope,
  Tag,
  UserRoundCheck,
  Users
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ComponentType } from 'react';

export type WorkspaceMode = 'system' | 'clinic';

interface SidebarNavProps {
  mode: WorkspaceMode;
  clinicId?: string;
  p0Count: number;
  clinicName?: string;
  userFullName?: string;
  userRoleLabel?: string;
}

interface NavItem {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  badge?: string;
}

export function SidebarNav({
  mode,
  clinicId,
  p0Count,
  clinicName,
  userFullName,
  userRoleLabel
}: SidebarNavProps) {
  const pathname = usePathname();

  const renderLink = (item: NavItem) => {
    const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
    const Icon = item.icon;
    return (
      <Link
        key={item.href}
        href={item.href}
        className={`group flex cursor-pointer items-center justify-between gap-2.5 whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-medium transition duration-150 ${
          isActive
            ? 'bg-brand-600 text-white shadow-sm'
            : 'text-slate-600 hover:bg-brand-50/70 hover:text-brand-900'
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Icon
            className={`h-4 w-4 shrink-0 transition ${
              isActive ? 'text-white' : 'text-slate-400 group-hover:text-brand-600'
            }`}
          />
          <span className="truncate">{item.label}</span>
        </span>
        {item.badge ? (
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
              isActive ? 'bg-red-500 text-white' : 'bg-red-100 text-red-700'
            }`}
          >
            {item.badge}
          </span>
        ) : null}
      </Link>
    );
  };

  const baseClinic = clinicId ? `/clinica/${encodeURIComponent(clinicId)}` : '/clinica';
  const initials = (userFullName ?? 'S')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <aside className="w-full lg:w-72 lg:h-screen lg:sticky lg:top-0 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200/80 bg-white px-4 py-5 flex flex-col">
      <div className="shrink-0 mb-5 flex items-center gap-3 px-1">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-sm ${
            mode === 'system'
              ? 'bg-brand-900 text-cyan-200'
              : 'bg-brand-600 text-white'
          }`}
        >
          {mode === 'system' ? (
            <Sparkles className="h-5 w-5" />
          ) : (
            <Stethoscope className="h-5 w-5" />
          )}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="font-display text-lg font-bold tracking-tight text-slate-900">
              Sorlivia
            </h1>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                mode === 'system'
                  ? 'bg-slate-900 text-cyan-200'
                  : 'bg-brand-50 text-brand-700 border border-brand-200/70'
              }`}
            >
              {mode === 'system' ? 'Sistema' : 'Clínica'}
            </span>
          </div>
          <p className="text-xs text-slate-500 truncate mt-0.5">
            {mode === 'system' ? 'Gestão Multi-Clínica' : clinicName || 'Recepção & Agenda'}
          </p>
        </div>
      </div>

      <div className="flex-1 min-h-0 lg:overflow-y-auto lg:pr-1">
        {mode === 'system' ? (
          <nav
            aria-label="Navegação da plataforma"
            className="flex flex-row lg:flex-col gap-1 overflow-x-auto lg:overflow-x-visible"
          >
            <p className="hidden lg:block px-3 pt-1 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Plataforma
            </p>
            {renderLink({ href: '/admin/clinicas', label: 'Clínicas', icon: Building2 })}
            {renderLink({ href: '/admin/usuarios', label: 'Usuários & Acessos', icon: Users })}
          </nav>
        ) : (
          <nav
            aria-label="Navegação da clínica"
            className="flex flex-row lg:flex-col gap-1 overflow-x-auto lg:overflow-x-visible"
          >
            <p className="hidden lg:block px-3 pt-1 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Operação
            </p>
            {renderLink({
              href: `${baseClinic}/inbox`,
              label: 'Inbox (P0/P1/P2)',
              icon: Inbox,
              badge: p0Count > 0 ? `${p0Count} P0` : undefined
            })}
            {renderLink({
              href: `${baseClinic}/agenda`,
              label: 'Agenda da Clínica',
              icon: CalendarDays
            })}
            {renderLink({
              href: `${baseClinic}/simulador`,
              label: 'Simulador WhatsApp',
              icon: MessageSquareText
            })}

            <p className="hidden lg:block px-3 pt-5 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Configurações da Clínica
            </p>
            {renderLink({
              href: `${baseClinic}/servicos`,
              label: 'Serviços & Preços',
              icon: Tag
            })}
            {renderLink({
              href: `${baseClinic}/doutores`,
              label: 'Doutores',
              icon: UserRoundCheck
            })}
            {renderLink({
              href: `${baseClinic}/horarios`,
              label: 'Horários & Bloqueios',
              icon: Clock3
            })}
            {renderLink({
              href: `${baseClinic}/configuracoes`,
              label: 'Dados & Google Agenda',
              icon: Settings2
            })}
          </nav>
        )}
      </div>

      <div className="hidden lg:block shrink-0 pt-4 mt-4 border-t border-slate-100 space-y-3">
        {userFullName ? (
          <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2.5 border border-slate-200/70">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-800">
              {initials}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">{userFullName}</p>
              <p className="text-[11px] text-slate-500 truncate">{userRoleLabel}</p>
            </div>
          </div>
        ) : null}

        <div className="flex items-center justify-between px-1 text-[11px] text-slate-400">
          <Link href="/privacidade" className="hover:text-brand-700 hover:underline transition">
            Privacidade
          </Link>
          <Link href="/termos" className="hover:text-brand-700 hover:underline transition">
            Termos
          </Link>
          <Link href="/cookies" className="hover:text-brand-700 hover:underline transition">
            Cookies
          </Link>
        </div>
      </div>
    </aside>
  );
}
