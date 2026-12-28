import type { PaginationMetaDto, PaginationQueryParams } from '../Dtos/PaginationMetaDto.js';

export interface RawPaginationQuery {
  page?: string | number;
  pageSize?: string | number;
}

const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 100;

function hasQueryValue(value: string | number | undefined): boolean {
  if (value === undefined || value === null) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  return true;
}

export function parsePaginationQuery(
  query?: RawPaginationQuery
): PaginationQueryParams | undefined {
  if (!query) return undefined;
  const hasPage = hasQueryValue(query.page);
  const hasPageSize = hasQueryValue(query.pageSize);
  if (!hasPage && !hasPageSize) return undefined;

  const rawPage = Number(query.page);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;

  const rawPageSize = hasPageSize ? Number(query.pageSize) : DEFAULT_PAGE_SIZE;
  const normalizedSize = Number.isFinite(rawPageSize) ? Math.floor(rawPageSize) : DEFAULT_PAGE_SIZE;
  const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, normalizedSize));

  return { page, pageSize };
}

export function buildPaginationMeta(
  total: number,
  pagination?: PaginationQueryParams
): PaginationMetaDto {
  const safeTotal = Math.max(0, Math.floor(total));
  if (!pagination) {
    return {
      page: 1,
      pageSize: safeTotal > 0 ? safeTotal : 1,
      total: safeTotal,
      totalPages: 1
    };
  }

  return {
    page: pagination.page,
    pageSize: pagination.pageSize,
    total: safeTotal,
    totalPages: Math.max(1, Math.ceil(safeTotal / pagination.pageSize))
  };
}
