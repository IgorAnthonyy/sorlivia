import type { Metadata } from 'next';
import { Atkinson_Hyperlegible, Plus_Jakarta_Sans } from 'next/font/google';
import { CookieNoticeBanner } from '@/components/CookieNoticeBanner';
import { AuthWorkspaceProvider } from '@/context/AuthWorkspaceContext';
import './globals.css';

const bodyFont = Atkinson_Hyperlegible({
  subsets: ['latin'],
  weight: ['400', '700'],
  variable: '--font-body',
  display: 'swap'
});

const displayFont = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-display',
  display: 'swap'
});

export const metadata: Metadata = {
  title: 'Sorlivia — Painel da Recepção e Agenda Clínica',
  description:
    'Atendimento 24h no WhatsApp com conformidade CFO/LGPD e agenda independente multi-profissional.'
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${bodyFont.variable} ${displayFont.variable}`}>
      <body className="font-sans antialiased bg-[#f4fafb] text-brand-900">
        <AuthWorkspaceProvider>
          {children}
          <CookieNoticeBanner />
        </AuthWorkspaceProvider>
      </body>
    </html>
  );
}
