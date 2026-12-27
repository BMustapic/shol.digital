import type { DeviceState, Local, Recurring, SettingRow, Transaction } from './types';

const NAME = 'expenses';
const VERSION = 2;
const STORES = ['expenses', 'recurring', 'settings', 'device'];

export type LocalData = {
  transactions: Local<Transaction>[];
  recurring: Local<Recurring>[];
  settings: Local<SettingRow>[];
  device: Partial<DeviceState>;
};

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, VERSION);
    request.onupgradeneeded = (event) => {
      const db = request.result;
      if (event.oldVersion < 1) {
        db.createObjectStore('expenses', { keyPath: 'id' }); // Holds income too.
        db.createObjectStore('settings', { keyPath: 'key' });
        db.createObjectStore('device');
      }
      if (event.oldVersion < 2) {
        db.createObjectStore('recurring', { keyPath: 'id' });
        // The server hid income from the first version of the app, so start over to receive it.
        request.transaction?.objectStore('device').put(0, 'cursor');
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** The copy kept in the phone's browser storage. */
export class LocalDb {
  private connection: Promise<IDBDatabase> | null = null;

  private async transaction<T>(
    mode: IDBTransactionMode,
    work: (tx: IDBTransaction) => () => T
  ): Promise<T> {
    const attempt = async () => {
      this.connection ??= openDatabase();
      const db = await this.connection;
      // Lets a newer version of the app upgrade the database while this one is still open.
      db.onversionchange = () => db.close();
      return new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORES, mode);
        const result = work(tx);
        tx.oncomplete = () => resolve(result());
        tx.onabort = () => reject(tx.error ?? new Error('Saving was interrupted'));
      });
    };
    try {
      return await attempt();
    } catch {
      // Safari can drop the connection while the app is in the background. Reopen it once.
      this.connection = null;
      return attempt();
    }
  }

  load(): Promise<LocalData> {
    return this.transaction('readonly', (tx) => {
      const transactions = tx.objectStore('expenses').getAll();
      const recurring = tx.objectStore('recurring').getAll();
      const settings = tx.objectStore('settings').getAll();
      const fields = tx.objectStore('device').getAllKeys();
      const values = tx.objectStore('device').getAll();
      return () => ({
        // Rows saved by the first version of the app don't have these two fields.
        transactions: transactions.result.map((row) => ({
          kind: 'expense',
          recurringId: null,
          ...row,
        })),
        recurring: recurring.result,
        settings: settings.result,
        device: Object.fromEntries(fields.result.map((f, i) => [f, values.result[i]])),
      });
    });
  }

  /** Writes everything given, or nothing. */
  save(changes: {
    /** Ids of transactions to drop, before the others are written. */
    removed?: string[];
    transactions?: Local<Transaction>[];
    recurring?: Local<Recurring>[];
    settings?: Local<SettingRow>[];
    device?: Partial<DeviceState>;
  }): Promise<void> {
    return this.transaction('readwrite', (tx) => {
      for (const id of changes.removed ?? []) tx.objectStore('expenses').delete(id);
      for (const row of changes.transactions ?? []) tx.objectStore('expenses').put(row);
      for (const row of changes.recurring ?? []) tx.objectStore('recurring').put(row);
      for (const row of changes.settings ?? []) tx.objectStore('settings').put(row);
      // Saved field by field, so a second open window can't overwrite the pairing with old values.
      for (const [field, value] of Object.entries(changes.device ?? {})) {
        tx.objectStore('device').put(value, field);
      }
      return () => undefined;
    });
  }
}
