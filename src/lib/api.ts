import type { Expense, SettingRow } from './types';

const TIMEOUT_MS = 8000;

export type SyncRequest = {
  epoch: string | null;
  since: number;
  expenses: Expense[];
  settings: SettingRow[];
};

export type SyncResponse =
  | { reset: true; epoch: string }
  | { reset?: false; epoch: string; cursor: number; expenses: Expense[]; settings: SettingRow[] };

export type Api = {
  pair(code: string, name: string): Promise<{ token: string; name: string }>;
  sync(token: string, request: SyncRequest): Promise<SyncResponse>;
};

/** The server answered, but refused. `message` is written for people. */
export class ServerError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

/** The laptop can't be reached: usually the phone is just not at home. */
export class UnreachableError extends Error {}

async function post<T>(path: string, body: unknown, token?: string): Promise<T> {
  let response: Response;
  let data: unknown;
  try {
    response = await fetch(path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : null),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    data = await response.json();
  } catch {
    throw new UnreachableError('The home server could not be reached');
  }
  // 502-504 come from Caddy while the server behind it is starting or stopped.
  if (response.status >= 502) throw new UnreachableError('The home server is not running');
  if (!response.ok) {
    const message = (data as { error?: string }).error ?? `Error ${response.status}`;
    throw new ServerError(response.status, message);
  }
  return data as T;
}

export const api: Api = {
  pair: (code, name) => post('/api/pair', { code, name }),
  sync: (token, request) => post('/api/sync', request, token),
};
