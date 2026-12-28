'use client';

import { useCallback, useEffect, useState } from 'react';
import type { PaginationMeta } from '@/types/admin';

export interface BackendPaginationResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  pagination: PaginationMeta;
  loading: boolean;
  setPage: (page: number) => void;
  setPageSize: (pageSize: number) => void;
  reload: () => Promise<void>;
  refreshAfterDelete: () => Promise<void>;
  resetPage: () => void;
}

interface UseBackendPaginationOptions<T> {
  enabled?: boolean;
  initialPageSize?: number;
  resetKey?: string;
  fetcher: (
    page: number,
    pageSize: number
  ) => Promise<{ items: T[]; pagination?: PaginationMeta }>;
  onError?: (message: string) => void;
  defaultErrorMessage: string;
}

export function useBackendPagination<T>({
  enabled = true,
  initialPageSize = 10,
  resetKey,
  fetcher,
  onError,
  defaultErrorMessage
}: UseBackendPaginationOptions<T>): BackendPaginationResult<T> {
  const [items, setItems] = useState<T[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    pageSize: initialPageSize,
    total: 0,
    totalPages: 1
  });
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    if (!enabled) {
      setItems([]);
      setPagination({ page: 1, pageSize, total: 0, totalPages: 1 });
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetcher(page, pageSize);
      const list = res.items ?? [];
      const meta = res.pagination ?? {
        page,
        pageSize,
        total: list.length,
        totalPages: 1
      };
      if (page > meta.totalPages) {
        setPage(meta.totalPages);
        return;
      }
      setItems(list);
      setPagination(meta);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : defaultErrorMessage);
    } finally {
      setLoading(false);
    }
  }, [enabled, fetcher, page, pageSize, onError, defaultErrorMessage]);

  useEffect(() => {
    reload();
  }, [reload]);

  useEffect(() => {
    if (resetKey !== undefined) {
      setPage(1);
    }
  }, [resetKey]);

  const handlePageSizeChange = useCallback((nextSize: number) => {
    setPageSize(nextSize);
    setPage(1);
  }, []);

  const refreshAfterDelete = useCallback(async () => {
    if (items.length === 1 && page > 1) {
      setPage((prev) => prev - 1);
    } else {
      await reload();
    }
  }, [items.length, page, reload]);

  const resetPage = useCallback(() => {
    setPage(1);
  }, []);

  return {
    items,
    page,
    pageSize,
    pagination,
    loading,
    setPage,
    setPageSize: handlePageSizeChange,
    reload,
    refreshAfterDelete,
    resetPage
  };
}
