import {
  type Api,
  PROTOCOL_VERSION,
  ServerError,
  type SyncResponse,
  UnreachableError,
} from './api';
import { toDateKey } from './dates';
import type { LocalDb } from './local-db';
import { HOUSEHOLD_CURRENCY } from './money';
import { createOccurrence, datesUpTo, occurrenceId } from './recurrence';
import type {
  DeviceState,
  LanguagePreference,
  LaptopHealth,
  Local,
  Recurring,
  RecurringInput,
  SettingChanges,
  SettingRow,
  SharedSettings,
  ThemePreference,
  Transaction,
  TransactionInput,
} from './types';

export type SyncStatus =
  /** `away` is normal: the phone is not on the home network. */
  'starting' | 'syncing' | 'synced' | 'away' | 'error';

export type Snapshot = {
  /** Expenses and income, newest first, without deleted ones. */
  transactions: Transaction[];
  /** Series that are still running. */
  recurring: Recurring[];
  settings: SharedSettings & { theme: ThemePreference; language: LanguagePreference };
  /** null until this phone is paired. */
  name: string | null;
  /** The last known state of the laptop, or null. */
  health: LaptopHealth | null;
  sync: {
    status: SyncStatus;
    pending: number;
    lastSyncedAt: number | null;
    /** The server's code for what went wrong. Empty for a problem on this phone. */
    error: string | null;
  };
};

const NEW_DEVICE: DeviceState = {
  theme: 'system',
  language: 'system',
  name: null,
  token: null,
  epoch: null,
  cursor: 0,
  health: null,
};

/** The server's version replaces ours, unless ours has a newer change that it hasn't seen yet. */
function keepServerRow(
  local: { dirty: boolean; updatedAt: number } | undefined,
  server: { updatedAt: number }
): boolean {
  return !local?.dirty || server.updatedAt >= local.updatedAt;
}

/** Removes what only this phone needs to know. */
function toServer<T extends { dirty: boolean; fresh?: boolean; wasFresh?: boolean }>(row: T) {
  const { dirty, fresh, wasFresh, ...rest } = row;
  return rest;
}

/** Puts back what was there before `row`, unless something newer has replaced it already. */
function revert<T>(rows: Map<string, T>, key: string, row: T, before: Map<string, T>) {
  if (rows.get(key) !== row) return;
  const previous = before.get(key);
  if (previous === undefined) rows.delete(key);
  else rows.set(key, previous);
}

/** Always later than the version it replaces, even if this phone's clock is behind. */
function laterThan(previous: number): number {
  return Math.max(Date.now(), previous + 1);
}

/**
 * The household's data on this phone. Every change is saved here first and shows at once; syncing
 * happens afterwards, whenever the server can be reached.
 */
export class Household {
  private transactions = new Map<string, Local<Transaction>>();
  private recurring = new Map<string, Local<Recurring>>();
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
    private api: Api
  ) {}

  static async open(db: LocalDb, api: Api): Promise<Household> {
    const household = new Household(db, api);
    const data = await db.load();
    for (const row of data.transactions) household.transactions.set(row.id, row);
    for (const row of data.recurring) household.recurring.set(row.id, row);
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
      transactions: [...this.transactions.values()]
        .filter((t) => !t.deleted)
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
      recurring: [...this.recurring.values()].filter((r) => !r.deleted),
      settings: {
        // Ignores the saved value, because an older app could choose another currency.
        currency: HOUSEHOLD_CURRENCY,
        monthlyBudgetCents: setting('monthlyBudgetCents', null),
        theme: this.device.theme,
        language: this.device.language,
      },
      name: this.device.token ? this.device.name : null,
      health: this.device.health,
      sync: {
        status: this.status,
        pending: this.pendingCount(),
        lastSyncedAt: this.lastSyncedAt,
        error: this.error,
      },
    };
    for (const listener of this.listeners) listener();
  }

  private pendingCount(): number {
    let count = 0;
    for (const rows of [this.transactions, this.recurring, this.settings]) {
      for (const row of rows.values()) if (row.dirty) count += 1;
    }
    return count;
  }

  // --- Changes made on this phone ---

  async addTransaction(input: TransactionInput): Promise<void> {
    await this.commit({ transactions: [{ ...input, ...this.newEntry(), recurringId: null }] });
  }

  async updateTransaction(id: string, input: TransactionInput): Promise<void> {
    await this.commit({ transactions: [this.changed(this.transactions, id, input)] });
  }

  async deleteTransaction(id: string): Promise<void> {
    const wasFresh = this.transactions.get(id)?.fresh;
    const deleted = this.changed(this.transactions, id, { deleted: true });
    await this.commit({ transactions: [{ ...deleted, wasFresh }] });
  }

  /** Works on every phone, because this change is later than the delete. */
  async undoDelete(id: string): Promise<void> {
    const { wasFresh, ...restored } = this.changed(this.transactions, id, { deleted: false });
    // Not an edit by hand: the entry must still follow a change to its series.
    await this.commit({ transactions: [{ ...restored, fresh: wasFresh }] });
  }

  /** Also creates the entries that are already due. */
  async addRecurring(input: RecurringInput): Promise<void> {
    const series: Local<Recurring> = { ...input, ...this.newEntry() };
    await this.commit({ recurring: [series], transactions: this.dueEntries([series]) });
  }

  /** Turns a single entry into the first one of a series. */
  async makeRecurring(id: string, input: RecurringInput): Promise<void> {
    const original = this.changed(this.transactions, id, { deleted: true });
    const series = { ...input, ...this.newEntry(), addedBy: original.addedBy };
    await this.commit({
      recurring: [series],
      transactions: [original, ...this.dueEntries([series])],
    });
  }

  /** Entries that already exist stay as they are. */
  async updateRecurring(id: string, input: RecurringInput): Promise<void> {
    await this.commit({ recurring: [this.changed(this.recurring, id, input)] });
  }

  async stopRecurring(id: string): Promise<void> {
    await this.commit({ recurring: [this.changed(this.recurring, id, { deleted: true })] });
  }

  async updateSettings(changes: SettingChanges): Promise<void> {
    const settings = Object.entries(changes).map(([key, value]) => ({
      key,
      value,
      updatedAt: laterThan(this.settings.get(key)?.updatedAt ?? 0),
      dirty: true,
    })) as Local<SettingRow>[];
    await this.commit({ settings });
  }

  async setTheme(theme: ThemePreference): Promise<void> {
    await this.saveDevice({ theme });
    this.publish();
  }

  async setLanguage(language: LanguagePreference): Promise<void> {
    await this.saveDevice({ language });
    this.publish();
  }

  private newEntry() {
    const now = Date.now();
    return {
      id: crypto.randomUUID() as string,
      addedBy: this.device.name ?? '?',
      createdAt: now,
      updatedAt: now,
      deleted: false,
      dirty: true,
    };
  }

  private changed<T extends { updatedAt: number }>(
    rows: Map<string, Local<T>>,
    id: string,
    changes: Partial<T>
  ): Local<T> {
    const current = rows.get(id);
    if (!current) throw new Error('Entry not found');
    const updatedAt = laterThan(current.updatedAt);
    return { ...current, ...changes, updatedAt, dirty: true, fresh: false };
  }

  /** Rejects, and forgets the change again, if it can't be stored. */
  private async commit(rows: Rows) {
    // In memory first, so a sync that finishes meanwhile sees this change and doesn't undo it.
    const before = this.copies();
    this.remember(rows);
    try {
      await this.db.save(rows);
    } catch (error) {
      for (const row of rows.transactions ?? []) {
        revert(this.transactions, row.id, row, before.transactions);
      }
      for (const row of rows.recurring ?? []) {
        revert(this.recurring, row.id, row, before.recurring);
      }
      for (const row of rows.settings ?? []) revert(this.settings, row.key, row, before.settings);
      throw error;
    }
    this.publish();
    void this.sync();
  }

  private copies() {
    return {
      transactions: new Map(this.transactions),
      recurring: new Map(this.recurring),
      settings: new Map(this.settings),
    };
  }

  private remember({ removed, transactions, recurring, settings }: Rows) {
    for (const id of removed ?? []) this.transactions.delete(id);
    for (const row of transactions ?? []) this.transactions.set(row.id, row);
    for (const row of recurring ?? []) this.recurring.set(row.id, row);
    for (const row of settings ?? []) this.settings.set(row.key, row);
  }

  private async saveDevice(changes: Partial<DeviceState>) {
    this.device = { ...this.device, ...changes };
    await this.db.save({ device: changes });
  }

  // --- Recurring entries ---

  /**
   * Entries that should exist by today but don't. Deleted ones count as existing, so removing a
   * single month sticks.
   */
  private dueEntries(
    series: Iterable<Local<Recurring>> = this.recurring.values(),
    exists: (id: string) => boolean = (id) => this.transactions.has(id)
  ): Local<Transaction>[] {
    const today = toDateKey(new Date());
    return [...series]
      .filter((r) => !r.deleted)
      .flatMap((r) =>
        datesUpTo(r, today)
          .filter((date) => !exists(occurrenceId(r.id, date)))
          .map((date) => ({ ...createOccurrence(r, date), dirty: true, fresh: true }))
      );
  }

  private async addDueEntries() {
    const transactions = this.dueEntries();
    if (transactions.length === 0) return;
    await this.db.save({ transactions });
    this.remember({ transactions });
  }

  // --- Server ---

  async pair(code: string, name: string): Promise<void> {
    const paired = await this.api.pair(code, name);
    await this.saveDevice({ token: paired.token, name: paired.name });
    this.publish();
    await this.sync();
  }

  /**
   * Also adds the recurring entries that became due. Safe to call at any time: calls made while a
   * sync is running share it.
   */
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
      // The first round leaves out entries this phone created from a series, because the other
      // phone may have changed or stopped that series since. merge() redoes them with the latest.
      // More rounds follow while there is something to send, such as a change made meanwhile.
      let upToDate = false;
      for (let round = 0; round < 6; round++) {
        upToDate = await this.exchange(upToDate);
        if (upToDate && this.pendingCount() === 0) break;
      }
      this.lastSyncedAt = Date.now();
      this.setStatus('synced');
    } catch (error) {
      if (error instanceof ServerError && error.status === 401) {
        // Removed on the server. Keep the data and ask to pair again.
        await this.saveDevice({ token: null });
        this.setStatus('starting');
        return;
      }
      await this.addDueEntries().catch(console.error);
      if (error instanceof UnreachableError) this.setStatus('away');
      else {
        console.error(error); // The app only shows a general text for most problems.
        this.setStatus('error', error instanceof ServerError ? error.code : '');
      }
    }
  }

  private setStatus(status: SyncStatus, error: string | null = null) {
    this.status = status;
    this.error = error;
    this.publish();
  }

  /** Returns whether this phone now has everything the server has. */
  private async exchange(includeFresh: boolean): Promise<boolean> {
    const { token, epoch, cursor } = this.device;
    if (!token) return true;
    const response = await this.api.sync(token, {
      version: PROTOCOL_VERSION,
      epoch,
      since: cursor,
      expenses: [...this.transactions.values()]
        .filter((t) => t.dirty && (includeFresh || !t.fresh))
        .map(toServer),
      recurring: [...this.recurring.values()].filter((r) => r.dirty).map(toServer),
      settings: [...this.settings.values()].filter((s) => s.dirty).map(toServer) as SettingRow[],
    });
    if (response.reset) await this.prepareFullCopy(response.epoch);
    else await this.merge(response);
    this.publish();
    return !response.reset;
  }

  /** The server lost data or was restored, so everything here has to be offered again. */
  private async prepareFullCopy(epoch: string) {
    const rows = {
      transactions: [...this.transactions.values()].map((t) => ({ ...t, dirty: true })),
      recurring: [...this.recurring.values()].map((r) => ({ ...r, dirty: true })),
      settings: [...this.settings.values()].map((s) => ({ ...s, dirty: true })),
    };
    const device = { epoch, cursor: 0 };
    this.remember(rows);
    this.device = { ...this.device, ...device };
    await this.db.save({ ...rows, device });
  }

  private async merge(response: Extract<SyncResponse, { cursor: number }>) {
    const accepted = <T extends { updatedAt: number }>(
      rows: T[],
      local: (row: T) => Local<T> | undefined
    ): Local<T>[] =>
      rows
        .filter((row) => keepServerRow(local(row), row))
        .map((row) => ({ ...row, dirty: false }));

    const transactions = response.expenses.flatMap((t): Local<Transaction>[] => {
      const local = this.transactions.get(t.id);
      // A delete that was undone here, but had reached the server. Send the undo as a normal change.
      if (local?.fresh && t.deleted && !keepServerRow(local, t)) return [{ ...local, fresh: false }];
      if (local?.fresh || keepServerRow(local, t)) return [{ ...t, dirty: false }];
      // The server has this entry now, so undoing its delete has to be sent.
      return local?.wasFresh ? [{ ...local, wasFresh: false }] : [];
    });
    const recurring = accepted(response.recurring, (r) => this.recurring.get(r.id));
    const settings = accepted(response.settings, (s) => this.settings.get(s.key));
    this.remember({ transactions, recurring, settings });

    // Redo the unsent recurring entries, now that every series is up to date.
    const removed = [...this.transactions.values()].filter((t) => t.fresh).map((t) => t.id);
    this.remember({ removed });
    const due = this.dueEntries();
    this.remember({ transactions: due });

    const device = {
      epoch: response.epoch,
      cursor: response.cursor,
      health: response.health ? { ...response.health, receivedAt: Date.now() } : null,
    };
    this.device = { ...this.device, ...device };
    // Rows and position are saved together: a crash can repeat a sync but never skip a change.
    await this.db.save({
      removed,
      transactions: [...transactions, ...due],
      recurring,
      settings,
      device,
    });
  }
}

type Rows = {
  removed?: string[];
  transactions?: Local<Transaction>[];
  recurring?: Local<Recurring>[];
  settings?: Local<SettingRow>[];
};
