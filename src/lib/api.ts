import type { Recurring, SettingRow, SyncedHealth, Transaction } from './types';

const TIMEOUT_MS = 8000;

/** Tells the server that this app understands income and recurring entries. */
export const PROTOCOL_VERSION = 2;

type Rows = {
  /** Income too. The name is from the first version, which only had expenses. */
  expenses: Transaction[];
  recurring: Recurring[];
  settings: SettingRow[];
};

export type SyncRequest = Rows & { version: number; epoch: string | null; since: number };

export type SyncResponse =
  | { reset: true; epoch: string }
  | (Rows & { reset?: false; epoch: string; cursor: number; health?: SyncedHealth });

export type Api = {
  pair(code: string, name: string): Promise<{ token: string; name: string }>;
  sync(token: string, request: SyncRequest): Promise<SyncResponse>;
};

/** The server answered, but refused. The app has a text for each `code`. */
export class ServerError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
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
    const { code = '', error = `Error ${response.status}` } = data as Record<string, string>;
    throw new ServerError(response.status, code, error);
  }
  return data as T;
}

export const api: Api = {
  pair: (code, name) => post('/api/pair', { code, name }),
  sync: (token, request) => post('/api/sync', request, token),
};
