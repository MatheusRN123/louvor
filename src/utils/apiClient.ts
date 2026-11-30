let inMemoryToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setAuthToken(token: string | null) {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export function setUnauthorizedHandler(handler: () => void) {
  unauthorizedHandler = handler;
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function getFallbackErrorMessage(status: number): string {
  if (status === 401) return 'Sua sessão expirou. Faça login novamente.';
  if (status === 403) return 'Você não tem permissão para executar esta ação.';
  if (status === 404) return 'Recurso não encontrado no servidor.';
  if (status >= 502 && status <= 504) {
    return 'Servidor temporariamente indisponível. Tente novamente em instantes.';
  }
  return 'Não foi possível concluir a operação no servidor.';
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'LouvorPlus');
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }

  let res: Response;
  try {
    res = await fetch(path, {
      ...options,
      headers,
      credentials: 'include',
    });
  } catch {
    throw new ApiError('Não foi possível conectar ao servidor. Tente novamente em instantes.', 0);
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    if (
      res.status === 401 &&
      path !== '/api/auth/login' &&
      path !== '/api/auth/status' &&
      path !== '/api/auth/forgot-password' &&
      path !== '/api/auth/verify-reset-code' &&
      path !== '/api/auth/reset-password'
    ) {
      inMemoryToken = null;
      unauthorizedHandler?.();
    }
    throw new ApiError(
      typeof data?.error === 'string' ? data.error : getFallbackErrorMessage(res.status),
      res.status,
      typeof data?.code === 'string' ? data.code : undefined
    );
  }

  return data as T;
}
