import type { PaginationMeta } from '@/types/admin';

export const DEFAULT_TIMEZONE = 'America/Sao_Paulo';

export const WEEKDAYS = [
  { value: 0, label: 'Domingo' },
  { value: 1, label: 'Segunda-feira' },
  { value: 2, label: 'Terça-feira' },
  { value: 3, label: 'Quarta-feira' },
  { value: 4, label: 'Quinta-feira' },
  { value: 5, label: 'Sexta-feira' },
  { value: 6, label: 'Sábado' }
] as const;

export const TIMEZONE_OPTIONS = [
  { value: 'America/Sao_Paulo', label: 'America/Sao_Paulo (Brasília)' },
  { value: 'America/Manaus', label: 'America/Manaus' },
  { value: 'America/Cuiaba', label: 'America/Cuiaba' },
  { value: 'America/Fortaleza', label: 'America/Fortaleza' },
  { value: 'America/Rio_Branco', label: 'America/Rio_Branco' }
] as const;

const BRL_CURRENCY_FORMATTER = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL'
});

export function formatBrlCurrency(cents: number): string {
  return BRL_CURRENCY_FORMATTER.format(cents / 100);
}

export function formatReaisInput(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

export function parseReaisInputToCents(value: string): number | null {
  const parsed = Number(value.replace(/\./g, '').replace(',', '.'));
  if (Number.isNaN(parsed) || parsed < 0) return null;
  return Math.round(parsed * 100);
}

export function formatDateTimePtBr(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short'
  });
}

export function formatTimePtBr(iso: string, timeZone?: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', {
    ...(timeZone ? { timeZone } : {}),
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function formatDayKey(iso: string, timeZone = DEFAULT_TIMEZONE): string {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: timeZone || DEFAULT_TIMEZONE });
}

export function formatDayLabelPtBr(iso: string, timeZone = DEFAULT_TIMEZONE): string {
  return new Date(iso).toLocaleDateString('pt-BR', {
    timeZone: timeZone || DEFAULT_TIMEZONE,
    weekday: 'long',
    day: '2-digit',
    month: '2-digit'
  });
}

export function slugifyClient(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result ?? '');
      const commaIndex = result.indexOf(',');
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(new Error('Falha ao ler arquivo de mídia.'));
    reader.readAsDataURL(blob);
  });
}

export function computePaginationBounds(
  meta: PaginationMeta,
  currentCount: number
): { startIndex: number; endIndex: number } {
  const startIndex = meta.total === 0 ? 0 : (meta.page - 1) * meta.pageSize;
  const endIndex = Math.min(startIndex + currentCount, meta.total);
  return { startIndex, endIndex };
}
