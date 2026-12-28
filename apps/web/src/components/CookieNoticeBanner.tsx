'use client';

import { Cookie } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

const COOKIE_ACK_KEY = 'sorlivia_cookie_notice_ack';

export function CookieNoticeBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (!window.localStorage.getItem(COOKIE_ACK_KEY)) {
        setVisible(true);
      }
    } catch {
      return;
    }
  }, []);

  const handleAcknowledge = () => {
    try {
      window.localStorage.setItem(COOKIE_ACK_KEY, '1');
    } catch {
      setVisible(false);
      return;
    }
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div
      role="region"
      aria-label="Aviso de cookies"
      className="fixed bottom-4 left-4 right-4 z-50 mx-auto max-w-3xl rounded-2xl border border-slate-200/90 bg-white/95 px-4 py-3 shadow-elevated backdrop-blur flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600"
    >
      <div className="flex items-center gap-2.5 flex-1 min-w-[220px]">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
          <Cookie className="h-4 w-4" />
        </div>
        <p className="leading-relaxed">
          Usamos apenas armazenamento estritamente necessário para manter sua sessão segura, sem
          cookies de publicidade.{' '}
          <Link href="/cookies" className="font-semibold text-brand-700 hover:underline">
            Saiba mais
          </Link>
          .
        </p>
      </div>
      <button type="button" onClick={handleAcknowledge} className="sorlivia-btn-primary py-1.5">
        Entendi
      </button>
    </div>
  );
}
