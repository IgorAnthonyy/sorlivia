import type { PaginatedResult, PaginationQueryParams } from '../../Dtos/PaginationMetaDto.js';
import { buildPaginationMeta } from '../../Http/PaginationQueryParser.js';

export async function runPaginatedQuery<TRow, TItem>(params: {
  pagination?: PaginationQueryParams;
  fetchAll: () => Promise<TRow[]>;
  fetchPage: (limit: number, offset: number) => Promise<TRow[]>;
  fetchTotal: () => Promise<number>;
  mapRow: (row: TRow) => TItem;
}): Promise<PaginatedResult<TItem>> {
  if (!params.pagination) {
    const rows = await params.fetchAll();
    const items = rows.map(params.mapRow);
    return { items, pagination: buildPaginationMeta(items.length) };
  }

  const offset = (params.pagination.page - 1) * params.pagination.pageSize;
  const [total, rows] = await Promise.all([
    params.fetchTotal(),
    params.fetchPage(params.pagination.pageSize, offset)
  ]);

  return {
    items: rows.map(params.mapRow),
    pagination: buildPaginationMeta(total, params.pagination)
  };
}
