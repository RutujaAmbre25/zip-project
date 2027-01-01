export const TOKEN_STORAGE_KEY = 'stitchease_auth_token_v1';

export interface ApiMeta {
  request_id?: string;
}

interface ApiSuccessEnvelope<T> {
  success: true;
  data: T;
  meta: ApiMeta;
}

interface ApiErrorEnvelope {
  success: false;
  error: {
    code: string;
    message: string;
    details: unknown;
  };
  meta: ApiMeta;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;
  readonly requestId?: string;

  constructor(
    message: string,
    status: number,
    code = 'API_ERROR',
    details: unknown = null,
    requestId?: string
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }

  getFieldErrors(): Record<string, string> {
    if (
      this.details &&
      typeof this.details === 'object' &&
      'fields' in this.details &&
      this.details.fields &&
      typeof this.details.fields === 'object'
    ) {
      return this.details.fields as Record<string, string>;
    }
    return {};
  }
}

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export function getStoredToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage failures
  }
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  skipAuthCallback?: boolean;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, headers: customHeaders, skipAuthCallback = false, ...rest } = options;
  const headers = new Headers(customHeaders);
  headers.set('Accept', 'application/json');

  const token = getStoredToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let serializedBody: BodyInit | undefined;
  if (body !== undefined) {
    headers.set('Content-Type', 'application/json');
    serializedBody = JSON.stringify(body);
  }

  let response: Response;
  try {
    response = await fetch(path, {
      ...rest,
      headers,
      body: serializedBody,
      credentials: 'include',
    });
  } catch {
    throw new ApiError(
      'Unable to reach the StitchEase backend server. Make sure the backend is running.',
      0,
      'NETWORK_ERROR'
    );
  }

  const text = await response.text();
  let parsed: ApiSuccessEnvelope<T> | ApiErrorEnvelope | null = null;
  if (text) {
    try {
      parsed = JSON.parse(text) as ApiSuccessEnvelope<T> | ApiErrorEnvelope;
    } catch {
      parsed = null;
    }
  }

  if (!response.ok || (parsed && parsed.success === false)) {
    const errPayload = parsed && parsed.success === false ? parsed.error : null;
    const reqId = parsed?.meta?.request_id || response.headers.get('X-Request-ID') || undefined;
    const err = new ApiError(
      errPayload?.message || `Request failed with status ${response.status}.`,
      response.status,
      errPayload?.code || 'HTTP_ERROR',
      errPayload?.details ?? null,
      reqId
    );
    if (response.status === 401 && !skipAuthCallback && unauthorizedHandler) {
      unauthorizedHandler();
    }
    throw err;
  }

  if (!parsed || parsed.success !== true) {
    throw new ApiError('Unexpected response format from server.', response.status, 'INVALID_RESPONSE');
  }

  return parsed.data;
}
