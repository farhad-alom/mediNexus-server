export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiSuccessResponse<T> {
  success: true;
  message: string;
  data: T;
  meta?: PaginationMeta | Record<string, unknown>;
}

export interface ValidationIssue {
  field: string;
  message: string;
}

export interface ApiErrorDetail {
  code: string;
  details?: ValidationIssue[] | Record<string, unknown>;
}

export interface ApiErrorResponse {
  success: false;
  message: string;
  error: ApiErrorDetail;
  requestId?: string;
}
