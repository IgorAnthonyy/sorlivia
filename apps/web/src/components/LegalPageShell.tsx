import { ArrowLeft, Stethoscope } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

interface LegalPageShellProps {
  title: string;
  subtitle: string;
  updatedAt: string;
  activePath: '/privacidade' | '/termos' | '/cookies';
  children: ReactNode;
}

export function LegalPageShell({
  title,
  subtitle,
  updatedAt,
  activePath,
  children
}: LegalPageShellProps) {
  const navItems: Array<{ href: '/privacidade' | '/termos' | '/cookies'; label: string }> = [
    { href: '/privacidade', label: 'Privacidade' },
    { href: '/termos', label: 'Termos de Uso' },
    { href: '/cookies', label: 'Cookies' }
  ];

  return (
    <div className="min-h-screen bg-[#f4fafb] text-slate-800 flex flex-col">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto max-w-4xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Link href="/" className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-600 text-white">
                <Stethoscope className="h-4 w-4" />
              </span>
              <span className="font-display text-lg font-bold tracking-tight text-slate-900">
                Sorlivia
              </span>
            </Link>
            <span className="rounded-full bg-brand-50 border border-brand-200/70 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
              Legal &amp; Privacidade
            </span>
          </div>

          <div className="flex items-center gap-4 text-xs font-medium">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={
                  activePath === item.href
                    ? 'text-brand-700 font-semibold underline underline-offset-4'
                    : 'text-slate-600 hover:text-slate-900 transition'
                }
              >
                {item.label}
              </Link>
            ))}
            <Link href="/login" className="sorlivia-btn-secondary py-1.5 px-3">
              <ArrowLeft className="h-3.5 w-3.5" />
              Acessar painel
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-4xl px-4 py-8 md:py-10">
        <article className="sorlivia-card p-6 md:p-10 shadow-elevated space-y-6">
          <div className="border-b border-slate-100 pb-6">
            <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-slate-900">
              {title}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{subtitle}</p>
            <p className="mt-3 text-xs font-medium text-slate-400">
              Última atualização: {updatedAt}
            </p>
          </div>

          <div className="space-y-6 text-sm leading-7 text-slate-700">{children}</div>
        </article>
      </main>

      <footer className="border-t border-slate-200/80 bg-white">
        <div className="mx-auto max-w-4xl px-4 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>Sorlivia • Plataforma de Recepção e Agenda Odontológica</span>
          <div className="flex items-center gap-4">
            <Link href="/privacidade" className="hover:text-brand-700 transition">
              Privacidade
            </Link>
            <Link href="/termos" className="hover:text-brand-700 transition">
              Termos de Uso
            </Link>
            <Link href="/cookies" className="hover:text-brand-700 transition">
              Cookies
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
