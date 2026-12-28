'use client';

import {
  ArrowRight,
  CalendarCheck2,
  Lock,
  ShieldCheck,
  Sparkles,
  Stethoscope
} from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { apiRequest, setAuthToken } from '@/lib/apiClient';
import type { AuthUser } from '@/types/admin';

interface LoginViewProps {
  onLoggedIn: (user: AuthUser) => void;
}

export function LoginView({ onLoggedIn }: LoginViewProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });
      setAuthToken(res.token);
      onLoggedIn(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível entrar.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f4fafb] grid grid-cols-1 lg:grid-cols-12">
      <section className="relative hidden lg:flex lg:col-span-6 xl:col-span-7 flex-col justify-between overflow-hidden bg-gradient-to-br from-brand-900 via-brand-800 to-brand-700 p-12 text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-cyan-400/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 -left-24 h-96 w-96 rounded-full bg-emerald-400/15 blur-3xl"
        />

        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25 backdrop-blur">
            <Stethoscope className="h-6 w-6 text-cyan-200" />
          </div>
          <div>
            <span className="font-display text-xl font-bold tracking-tight">Sorlivia</span>
            <p className="text-xs text-cyan-100/80">Recepção Inteligente &amp; Agenda Clínica</p>
          </div>
        </div>

        <div className="relative z-10 max-w-xl space-y-6">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-semibold text-cyan-100">
            <Sparkles className="h-3.5 w-3.5 text-emerald-300" />
            Feito sob medida para clínicas odontológicas particulares
          </span>

          <h1 className="font-display text-4xl font-bold leading-tight tracking-tight text-white">
            Atendimento acolhedor 24h no WhatsApp com agenda sempre sincronizada.
          </h1>

          <p className="text-base leading-relaxed text-cyan-100/90">
            Qualifique pacientes, respeite as normas éticas do CFO, proteja exames em cofre privado
            e mantenha sua equipe focada no cuidado humano dentro do consultório.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
              <ShieldCheck className="h-5 w-5 text-emerald-300 mb-2" />
              <p className="text-xs font-bold text-white">Conformidade CFO</p>
              <p className="mt-1 text-[11px] text-cyan-100/80">
                Sem diagnóstico remoto e preços mínimos transparentes.
              </p>
            </div>

            <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
              <Lock className="h-5 w-5 text-cyan-200 mb-2" />
              <p className="text-xs font-bold text-white">LGPD by Design</p>
              <p className="mt-1 text-[11px] text-cyan-100/80">
                AES-256-GCM, isolamento por clínica e cofre S3 privado.
              </p>
            </div>

            <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
              <CalendarCheck2 className="h-5 w-5 text-emerald-300 mb-2" />
              <p className="text-xs font-bold text-white">Google Agenda</p>
              <p className="mt-1 text-[11px] text-cyan-100/80">
                Pré-reservas sem conflito e sincronização em tempo real.
              </p>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-cyan-100/70">
          Sorlivia • Tecnologia segura para recepção e agendamento odontológico
        </p>
      </section>

      <section className="lg:col-span-6 xl:col-span-5 flex flex-col justify-center px-6 py-10 sm:px-12">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
              <Stethoscope className="h-5 w-5" />
            </div>
            <div>
              <p className="font-display text-lg font-bold text-brand-900">Sorlivia</p>
              <p className="text-xs text-slate-500">Micro-SaaS Odontológico</p>
            </div>
          </div>

          <div className="sorlivia-card p-8 shadow-elevated">
            <div className="mb-6">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 border border-brand-200/70">
                Acesso Seguro
              </span>
              <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-slate-900">
                Entrar no painel
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Informe suas credenciais para gerenciar sua clínica ou a plataforma.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                  htmlFor="login-email"
                >
                  E-mail
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@clinica.com.br"
                  className="sorlivia-input py-2.5"
                />
              </div>

              <div>
                <label
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                  htmlFor="login-password"
                >
                  Senha
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="sorlivia-input py-2.5"
                />
              </div>

              {error ? (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  {error}
                </div>
              ) : null}

              <button
                type="submit"
                disabled={loading}
                className="sorlivia-btn-primary w-full py-2.5 text-sm"
              >
                {loading ? 'Entrando...' : 'Entrar na plataforma'}
                {!loading ? <ArrowRight className="h-4 w-4" /> : null}
              </button>
            </form>

            <div className="mt-6 border-t border-slate-100 pt-5">
              <p className="text-[11px] font-medium text-slate-400 text-center mb-2.5">
                Atalhos rápidos para ambiente local
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEmail('admin@sorlivia.com');
                    setPassword('sorlivia123');
                  }}
                  className="sorlivia-btn-secondary py-2 text-[11px]"
                >
                  Gestor Sorlivia
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmail('gestor@sorlivia.com');
                    setPassword('clinica123');
                  }}
                  className="sorlivia-btn-secondary py-2 text-[11px]"
                >
                  Gestor Clínica Demo
                </button>
              </div>
            </div>
          </div>

          <footer className="mt-6 flex items-center justify-center gap-4 text-xs text-slate-500">
            <Link href="/privacidade" className="hover:text-brand-700 hover:underline transition">
              Privacidade
            </Link>
            <span className="text-slate-300">•</span>
            <Link href="/termos" className="hover:text-brand-700 hover:underline transition">
              Termos de Uso
            </Link>
            <span className="text-slate-300">•</span>
            <Link href="/cookies" className="hover:text-brand-700 hover:underline transition">
              Cookies
            </Link>
          </footer>
        </div>
      </section>
    </div>
  );
}
