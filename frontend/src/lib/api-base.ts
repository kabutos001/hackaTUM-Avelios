import type { ApiErrorResponse } from '../types/api';

// Same-origin by default: the Vite dev server proxies /api to the backend, so a
// phone needs only one HTTPS address (see vite.config.ts).
export const API_URL = import.meta.env.VITE_API_URL || '/api';

export class ApiError extends Error {
  status: number;
  data: ApiErrorResponse;

  constructor(status: number, data: ApiErrorResponse) {
    super(data.message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

function isApiErrorResponse(value: unknown): value is ApiErrorResponse {
  if (typeof value !== 'object' || value === null) return false;
  const r = value as Record<string, unknown>;
  return typeof r.error === 'string' && typeof r.message === 'string';
}

export async function handleResponse<T>(response: Response): Promise<T> {
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const data = isApiErrorResponse(payload)
      ? payload
      : { error: 'unknown', message: response.statusText };
    throw new ApiError(response.status, data);
  }
  return payload as T;
}
