export interface PaginationQueryParams {
  page: number;
  pageSize: number;
}

export interface PaginationMetaDto {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResult<T> {
  items: T[];
  pagination: PaginationMetaDto;
}
