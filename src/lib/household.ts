import { type Api, ServerError, type SyncResponse, UnreachableError } from './api';
import type { LocalDb } from './local-db';
import type {
  DeviceState,
  Expense,
  ExpenseInput,
  Local,
  SettingRow,
  SharedSettings,
  ThemePreference,
} from './types';

export type SyncStatus =
  /** `away` is normal: the phone is not on the home network. */
  'starting' | 'syncing' | 'synced' | 'away' | 'error';

export type Snapshot = {
  /** Newest first, without deleted ones. */
  expenses: Expense[];
  settings: SharedSettings & { theme: ThemePreference };
  /** null until this phone is paired. */
  name: string | null;
  sync: { status: SyncStatus; pending: number; lastSyncedAt: number | null; error: string | null };
};

const NEW_DEVICE: DeviceState = {
  theme: 'system',
  name: null,
  token: null,
  epoch: null,
  cursor: 0,
};

/** The server's version replaces ours, unless ours has a newer change that it hasn't seen yet. */
export function keepServerRow(
  local: { dirty: boolean; updatedAt: number } | undefined,
  server: { updatedAt: number }
): boolean {
  return !local?.dirty || server.updatedAt >= local.updatedAt;
}

function withoutDirty<T extends { dirty: boolean }>({ dirty, ...row }: T): Omit<T, 'dirty'> {
  return row;
}

/**
 * The household's data on this phone. Every change is saved here first and shows at once; syncing
 * happens afterwards, whenever the server can be reached.
 */
export class Household {
  private expenses = new Map<string, Local<Expense>>();
  private settings = new Map<string, Local<SettingRow>>();
  private device = NEW_DEVICE;
  private status: SyncStatus = 'starting';
  private lastSyncedAt: number | null = null;
  private error: string | null = null;
  private running: Promise<void> | null = null;
  private listeners = new Set<() => void>();
  private snapshot!: Snapshot;

  private constructor(
    private db: LocalDb,
    private api: Api,
    private defaultCurrency: string
  ) {}

  static async open(db: LocalDb, api: Api, defaultCurrency: string): Promise<Household> {
    const household = new Household(db, api, defaultCurrency);
    const data = await db.load();
    for (const row of data.expenses) household.expenses.set(row.id, row);
    for (const row of data.settings) household.settings.set(row.key, row);
    household.device = { ...NEW_DEVICE, ...data.device };
    household.publish();
    return household;
  }

  // --- For React's useSyncExternalStore ---

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = () => this.snapshot;

  private publish() {
    const setting = <K extends keyof SharedSettings>(key: K, fallback: SharedSettings[K]) =>
      (this.settings.get(key)?.value as SharedSettings[K] | undefined) ?? fallback;
    this.snapshot = {
      expenses: [...this.expenses.values()]
        .filter((e) => !e.deleted)
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
      settings: {
        currency: setting('currency', this.defaultCurrency),
        monthlyBudgetCents: setting('monthlyBudgetCents', null),
        theme: this.device.theme,
      },
      name: this.device.token ? this.device.name : null,
      sync: {
        status: this.status,
        pending: this.dirtyExpenses().length + this.dirtySettings().length,
        lastSyncedAt: this.lastSyncedAt,
        error: this.error,
      },
    };
    for (const listener of this.listeners) listener();
  }

  // --- Changes made on this phone ---

  async addExpense(input: ExpenseInput): Promise<void> {
    const now = Date.now();
    await this.putExpense({
      ...input,
      id: crypto.randomUUID(),
      addedBy: this.device.name ?? '?',
      createdAt: now,
      updatedAt: now,
      deleted: false,
      dirty: true,
    });
  }

  async updateExpense(id: string, input: ExpenseInput): Promise<void> {
    await this.changeExpense(id, input);
  }

  async deleteExpense(id: string): Promise<void> {
    await this.changeExpense(id, { deleted: true });
  }

  private async changeExpense(id: string, changes: Partial<Expense>) {
    const current = this.expenses.get(id);
    if (!current) throw new Error('Expense not found');
    // Always later than the version it replaces, even if this phone's clock is behind.
    const updatedAt = Math.max(Date.now(), current.updatedAt + 1);
    await this.putExpense({ ...current, ...changes, updatedAt, dirty: true });
  }

  private async putExpense(row: Local<Expense>) {
    const previous = this.expenses.get(row.id);
    this.expenses.set(row.id, row);
    try {
      await this.db.save({ expenses: [row] });
    } catch (error) {
      if (previous) this.expenses.set(row.id, previous);
      else this.expenses.delete(row.id);
      throw error;
    }
    this.publish();
    void this.sync();
  }

  async updateSettings(changes: Partial<SharedSettings>): Promise<void> {
    const rows = Object.entries(changes).map(([key, value]) => ({
      key,
      value,
      updatedAt: Math.max(Date.now(), (this.settings.get(key)?.updatedAt ?? 0) + 1),
      dirty: true,
    })) as Local<SettingRow>[];
    await this.db.save({ settings: rows });
    for (const row of rows) this.settings.set(row.key, row);
    this.publish();
    void this.sync();
  }

  async setTheme(theme: ThemePreference): Promise<void> {
    await this.saveDevice({ theme });
    this.publish();
  }

  private async saveDevice(changes: Partial<DeviceState>) {
    this.device = { ...this.device, ...changes };
    await this.db.save({ device: changes });
  }

  // --- Server ---

  async pair(code: string, name: string): Promise<void> {
    const paired = await this.api.pair(code, name);
    await this.saveDevice({ token: paired.token, name: paired.name });
    this.publish();
    await this.sync();
  }

  /** Safe to call at any time. Calls made while a sync is running share it. */
  sync(): Promise<void> {
    if (!this.device.token) return Promise.resolve();
    this.running ??= this.runSync().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async runSync() {
    this.setStatus('syncing');
    try {
      // Repeats when something changed during the request, or when a full copy was asked for.
      for (let round = 0; round < 5; round++) {
        await this.exchange();
        if (this.snapshot.sync.pending === 0) break;
      }
      this.lastSyncedAt = Date.now();
      this.setStatus('synced');
    } catch (error) {
      if (error instanceof UnreachableError) {
        this.setStatus('away');
      } else if (error instanceof ServerError && error.status === 401) {
        // Removed on the server. Keep the data and ask to pair again.
        await this.saveDevice({ token: null });
        this.setStatus('starting');
      } else {
        this.setStatus('error', error instanceof Error ? error.message : String(error));
      }
    }
  }

  private setStatus(status: SyncStatus, error: string | null = null) {
    this.status = status;
    this.error = error;
    this.publish();
  }

  private dirtyExpenses = () => [...this.expenses.values()].filter((e) => e.dirty);
  private dirtySettings = () => [...this.settings.values()].filter((s) => s.dirty);

  private async exchange() {
    const { token, epoch, cursor } = this.device;
    if (!token) return;
    const response = await this.api.sync(token, {
      epoch,
      since: cursor,
      expenses: this.dirtyExpenses().map((e) => withoutDirty(e)),
      settings: this.dirtySettings().map((s) => withoutDirty(s) as SettingRow),
    });
    if (response.reset) await this.prepareFullCopy(response.epoch);
    else await this.merge(response);
    this.publish();
  }

  /** The server lost data or was restored, so everything here has to be offered again. */
  private async prepareFullCopy(epoch: string) {
    const expenses = [...this.expenses.values()].map((e) => ({ ...e, dirty: true }));
    const settings = [...this.settings.values()].map((s) => ({ ...s, dirty: true }));
    const device = { epoch, cursor: 0 };
    await this.db.save({ expenses, settings, device });
    for (const row of expenses) this.expenses.set(row.id, row);
    for (const row of settings) this.settings.set(row.key, row);
    this.device = { ...this.device, ...device };
  }

  private async merge(response: Extract<SyncResponse, { cursor: number }>) {
    const expenses: Local<Expense>[] = response.expenses
      .filter((row) => keepServerRow(this.expenses.get(row.id), row))
      .map((row) => ({ ...row, dirty: false }));
    const settings: Local<SettingRow>[] = response.settings
      .filter((row) => keepServerRow(this.settings.get(row.key), row))
      .map((row) => ({ ...row, dirty: false }));

    for (const row of expenses) this.expenses.set(row.id, row);
    for (const row of settings) this.settings.set(row.key, row);
    // The first phone decides the currency, so the second doesn't fall back to a different one.
    if (!this.settings.has('currency')) {
      const row = { key: 'currency', value: this.defaultCurrency, updatedAt: 1, dirty: true } as const;
      this.settings.set(row.key, row);
      settings.push(row);
    }
    const device = { epoch: response.epoch, cursor: response.cursor };
    this.device = { ...this.device, ...device };
    // Rows and position are saved together: a crash can repeat a sync but never skip a change.
    await this.db.save({ expenses, settings, device });
  }
}
