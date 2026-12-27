import type { DeviceState, Expense, Local, SettingRow } from './types';

const NAME = 'expenses';
const VERSION = 1;

export type LocalData = {
  expenses: Local<Expense>[];
  settings: Local<SettingRow>[];
  device: Partial<DeviceState>;
};

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, VERSION);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('expenses', { keyPath: 'id' });
      request.result.createObjectStore('settings', { keyPath: 'key' });
      request.result.createObjectStore('device');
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
        const tx = db.transaction(['expenses', 'settings', 'device'], mode);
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
      const expenses = tx.objectStore('expenses').getAll();
      const settings = tx.objectStore('settings').getAll();
      const fields = tx.objectStore('device').getAllKeys();
      const values = tx.objectStore('device').getAll();
      return () => ({
        expenses: expenses.result,
        settings: settings.result,
        device: Object.fromEntries(fields.result.map((f, i) => [f, values.result[i]])),
      });
    });
  }

  /** Writes everything given, or nothing. */
  save(changes: {
    expenses?: Local<Expense>[];
    settings?: Local<SettingRow>[];
    device?: Partial<DeviceState>;
  }): Promise<void> {
    return this.transaction('readwrite', (tx) => {
      for (const row of changes.expenses ?? []) tx.objectStore('expenses').put(row);
      for (const row of changes.settings ?? []) tx.objectStore('settings').put(row);
      // Saved field by field, so a second open window can't overwrite the pairing with old values.
      for (const [field, value] of Object.entries(changes.device ?? {})) {
        tx.objectStore('device').put(value, field);
      }
      return () => undefined;
    });
  }
}
