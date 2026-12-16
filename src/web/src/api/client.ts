import { vi } from '../i18n/vi';

/** Error body of every failed API response (D-06). */
interface ErrorBody {
  readonly error?: {
    readonly code?: string;
    readonly message?: string;
    readonly fields?: Record<string, string>;
    readonly details?: Record<string, string>;
    readonly currentPriceVnd?: number;
    readonly lockedUntil?: string;
    readonly bookings?: readonly unknown[];
  };
}

/** A failed API call; status 0 means the server could not be reached (D-29). */
export class ApiError extends Error {
  readonly fields: Readonly<Record<string, string>>;
  readonly details: Readonly<Record<string, string>>;
  readonly currentPriceVnd: number | undefined;
  readonly lockedUntil: Date | undefined;
  readonly bookings: readonly unknown[];

  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    body: ErrorBody['error'] = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.fields = body.fields ?? {};
    this.details = body.details ?? {};
    this.currentPriceVnd = body.currentPriceVnd;
    this.lockedUntil = body.lockedUntil === undefined ? undefined : new Date(body.lockedUntil);
    this.bookings = body.bookings ?? [];
  }
}

/** Called when a request answers 401 outside login: the session has ended (NFR-16). */
let onUnauthorized: () => void = () => undefined;
export function setUnauthorizedHandler(handler: () => void): void {
  onUnauthorized = handler;
}

const SESSION_PROBES = new Set(['/auth/login', '/auth/me']);

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** Calls `/api/v1{path}`; same-origin cookies carry the session, the browser adds Origin (D-07). */
export async function apiRequest<T>(method: Method, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError(0, 'NETWORK', vi.network);
  }
  if (response.status === 204) return undefined as T;
  let parsed: unknown;
  try {
    parsed = await response.json();
  } catch {
    throw new ApiError(response.ok ? 0 : response.status, 'NETWORK', vi.network);
  }
  if (response.ok) return parsed as T;
  const error = (parsed as ErrorBody).error ?? {};
  if (response.status === 401 && !SESSION_PROBES.has(path)) onUnauthorized();
  throw new ApiError(response.status, error.code ?? 'UNKNOWN', error.message ?? vi.network, error);
}
