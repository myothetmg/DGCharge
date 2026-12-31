import {
  apiConfig,
  getApiBaseUrl,
} from './config';

import {
  getAccessToken,
} from './session-storage';

export type ApiErrorKind =
  | 'configuration'
  | 'network'
  | 'timeout'
  | 'cancelled'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'rate_limit'
  | 'validation'
  | 'server'
  | 'invalid_response'
  | 'request_failed';

export class ApiError extends Error {
  constructor(
    public readonly kind: ApiErrorKind,
    message: string,
    public readonly status: number = 0,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type Method =
  | 'GET'
  | 'POST'
  | 'PUT'
  | 'PATCH'
  | 'DELETE';

export interface RequestOptions {
  method?: Method;
  body?: unknown;
  authenticated?: boolean;
  signal?: AbortSignal;
}

interface ApiEnvelope {
  success: boolean;
  data?: unknown;
}

function isEnvelope(
  value: unknown,
): value is ApiEnvelope {
  return (
    typeof value === 'object' &&
    value !== null &&
    'success' in value &&
    typeof value.success === 'boolean'
  );
}

function responseError(status: number): ApiError {
  switch (status) {
    case 400:
    case 422:
      return new ApiError(
        'validation',
        'Invalid request.',
        status,
      );

    case 401:
      return new ApiError(
        'unauthorized',
        'Authentication required.',
        status,
      );

    case 403:
      return new ApiError(
        'forbidden',
        'Permission denied.',
        status,
      );

    case 404:
      return new ApiError(
        'not_found',
        'Resource not found.',
        status,
      );

    case 409:
      return new ApiError(
        'conflict',
        'Request conflict.',
        status,
      );

    case 429:
      return new ApiError(
        'rate_limit',
        'Too many requests.',
        status,
      );

    default:
      return new ApiError(
        status >= 500
          ? 'server'
          : 'request_failed',
        'Request could not be completed.',
        status,
      );
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const {
    method = 'GET',
    body,
    authenticated = true,
    signal,
  } = options;

  let requestUrl: URL;

  try {
    const base = getApiBaseUrl();

    if (
      !path.startsWith('/') ||
      path.startsWith('//') ||
      path.includes('\\') ||
      path.includes('#') ||
      /[\u0000-\u001F\u007F]/.test(path)
    ) {
      throw new Error('Invalid API path.');
    }

    const pathname = path.split('?')[0];

    if (
      /%(?:2e|2f|5c|25)/i.test(pathname) ||
      pathname.split('/').some(
        part => part === '..' || part === '.',
      )
    ) {
      throw new Error('Invalid API path.');
    }

    requestUrl = new URL(base + path);

    if (
      requestUrl.origin !== new URL(base).origin ||
      !requestUrl.pathname.startsWith('/api/v1/')
    ) {
      throw new Error('Invalid API destination.');
    }
  } catch {
    throw new ApiError(
      'configuration',
      'API configuration is invalid.',
    );
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (authenticated) {
    const token = getAccessToken();

    if (!token) {
      throw new ApiError(
        'unauthorized',
        'Authentication required.',
        401,
      );
    }

    headers.Authorization = `Bearer ${token}`;
  }

  if (body !== undefined) {
    if (method === 'GET') {
      throw new ApiError(
        'validation',
        'GET requests cannot include a body.',
      );
    }

    headers['Content-Type'] = 'application/json';
  }

  let serializedBody: string | undefined;

  try {
    serializedBody =
      body === undefined
        ? undefined
        : JSON.stringify(body);

    if (
      body !== undefined &&
      serializedBody === undefined
    ) {
      throw new Error('Invalid body.');
    }
  } catch {
    throw new ApiError(
      'validation',
      'Request body is invalid.',
    );
  }

  const controller = new AbortController();
  let timedOut = false;

  const cancel = () => controller.abort();

  if (signal?.aborted) {
    throw new ApiError(
      'cancelled',
      'Request cancelled.',
    );
  }

  signal?.addEventListener('abort', cancel);

  if (signal?.aborted) {
    controller.abort();
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, apiConfig.timeoutMs);

  try {
    const response = await fetch(
      requestUrl.toString(),
      {
        method,
        headers,
        body: serializedBody,
        signal: controller.signal,
        credentials: 'omit',
        redirect: 'error',
        cache: 'no-store',
      },
    );

    if (!response.ok) {
      throw responseError(response.status);
    }

    let result: unknown;

    try {
      result = await response.json();
    } catch {
      if (controller.signal.aborted) {
        throw new ApiError(
          timedOut ? 'timeout' : 'cancelled',
          timedOut
            ? 'Request timed out.'
            : 'Request cancelled.',
        );
      }

      throw new ApiError(
        'invalid_response',
        'Invalid server response.',
        response.status,
      );
    }

    if (controller.signal.aborted) {
      throw new ApiError(
        timedOut ? 'timeout' : 'cancelled',
        timedOut
          ? 'Request timed out.'
          : 'Request cancelled.',
      );
    }

    if (!isEnvelope(result)) {
      throw new ApiError(
        'invalid_response',
        'Unexpected server response.',
        response.status,
      );
    }

    if (
      result.success !== true ||
      !('data' in result)
    ) {
      throw new ApiError(
        'request_failed',
        'Request could not be completed.',
        response.status,
      );
    }

    return result.data as T;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (timedOut) {
      throw new ApiError(
        'timeout',
        'Request timed out.',
      );
    }

    if (controller.signal.aborted) {
      throw new ApiError(
        'cancelled',
        'Request cancelled.',
      );
    }

    throw new ApiError(
      'network',
      'Unable to connect to DGCharge.',
    );
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}