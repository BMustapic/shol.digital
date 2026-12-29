import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';

import { type Api, ServerError, type SyncRequest, type SyncResponse, UnreachableError } from '../api';
import { Household } from '../household';
import { LocalDb } from '../local-db';
import type { RecurringInput, SyncedHealth, Transaction, TransactionInput } from '../types';

globalThis.structuredClone ??= (v) => JSON.parse(JSON.stringify(v));

/** Follows the same rules as server.py, which has tests of its own. */
class FakeServer implements Api {
  epoch = 'e1';
  rev = 0;
  online = true;
  paired = true;
  requests: SyncRequest[] = [];
  onSync: (() => Promise<void> | void) | null = null;
  rows = new Map<string, { row: any; rev: number }>();
  health: SyncedHealth | undefined;

  async pair(_code: string, name: string) {
    if (!this.online) throw new UnreachableError();
    this.paired = true;
    return { token: `token-${name}`, name };
  }

  async sync(_token: string, request: SyncRequest): Promise<SyncResponse> {
    if (!this.online) throw new UnreachableError();
    if (!this.paired) throw new ServerError(401, 'not_paired', 'not paired');
    this.requests.push(request);
    if ((request.epoch && request.epoch !== this.epoch) || request.since > this.rev) {
      return { reset: true, epoch: this.epoch };
    }
    const settings = request.settings.map((s) => (s.key === 'currency' ? { ...s, value: 'EUR' } : s));
    const sent = [...request.expenses, ...request.recurring, ...settings].map((row) => {
      const id = 'id' in row ? row.id : row.key;
      const old = this.rows.get(id);
      if (!old || old.row.updatedAt < row.updatedAt) this.rows.set(id, { row, rev: ++this.rev });
      return id;
    });
    const answer = [...this.rows].filter(([id, r]) => r.rev > request.since || sent.includes(id));
    const cursor = this.rev;
    await this.onSync?.();
    const all = answer.map(([, r]) => r.row);
    return {
      health: this.health,
      epoch: this.epoch,
      cursor,
      expenses: all.filter((r) => 'date' in r),
      recurring: all.filter((r) => 'frequency' in r),
      settings: all.filter((r) => 'key' in r),
    };
  }
}

const lunch: TransactionInput = {
  kind: 'expense',
  amountCents: 1250,
  category: 'eating_out',
  note: 'Lunch',
  date: '2026-03-09',
};

let server: FakeServer;
const phone = async (name = 'Ana') => {
  // Each phone gets storage of its own; LocalDb keeps the connection it opened first.
  globalThis.indexedDB = new IDBFactory();
  const db = new LocalDb();
  const household = await Household.open(db, server);
  await household.pair('1234', name);
  return { household, reopen: () => Household.open(db, server) };
};
const amounts = (h: Household) => h.getSnapshot().transactions.map((e: Transaction) => e.amountCents);

beforeEach(() => {
  server = new FakeServer();
});

test('works away from home, survives a restart, and syncs later', async () => {
  const ana = await phone();
  server.online = false;
  await ana.household.addTransaction(lunch);
  await ana.household.sync();
  expect(ana.household.getSnapshot().sync).toMatchObject({ status: 'away', pending: 1 });

  const restarted = await ana.reopen();
  expect(restarted.getSnapshot().sync.pending).toBe(1);
  server.online = true;
  await restarted.sync();
  expect(restarted.getSnapshot().sync).toMatchObject({ status: 'synced', pending: 0 });

  const ivo = await phone('Ivo');
  expect(ivo.household.getSnapshot().transactions).toMatchObject([{ ...lunch, addedBy: 'Ana' }]);
});

test('an edit made while a sync is running is not lost', async () => {
  const { household } = await phone();
  await household.addTransaction(lunch);
  await household.sync();
  const [{ id }] = household.getSnapshot().transactions;

  server.onSync = async () => {
    server.onSync = null;
    await household.updateTransaction(id, { ...lunch, amountCents: 2 });
  };
  await household.updateTransaction(id, { ...lunch, amountCents: 1 });
  await household.sync();
  expect(amounts(household)).toEqual([2]);
  expect(server.rows.get(id)?.row.amountCents).toBe(2);
  expect(household.getSnapshot().sync.pending).toBe(0);
});

test('two offline edits: the later one wins on both phones', async () => {
  const ana = (await phone('Ana')).household;
  await ana.addTransaction(lunch);
  await ana.sync();
  const ivo = (await phone('Ivo')).household;
  const [{ id }] = ivo.getSnapshot().transactions;

  server.online = false;
  await ana.updateTransaction(id, { ...lunch, amountCents: 111 });
  await ana.sync();
  await new Promise((r) => setTimeout(r, 5));
  await ivo.updateTransaction(id, { ...lunch, amountCents: 222 });
  await ivo.sync();
  server.online = true;
  await ivo.sync();
  await ana.sync();
  expect([amounts(ana), amounts(ivo)]).toEqual([[222], [222]]);
});

test('remembers how the laptop was doing while away and after a restart', async () => {
  const { household, reopen } = await phone();
  expect(household.getSnapshot().health).toBeNull(); // An older server doesn't send it.

  server.health = { lastBackupAt: 5, warnings: ['backup_failed'] };
  const before = Date.now();
  await household.sync();
  const { health } = household.getSnapshot();
  expect(health).toMatchObject(server.health);
  expect(health?.receivedAt).toBeGreaterThanOrEqual(before);

  server.online = false;
  await household.sync();
  expect(household.getSnapshot().health).toEqual(health);
  expect((await reopen()).getSnapshot().health).toEqual(health);

  server.online = true;
  server.health = { lastBackupAt: 6, warnings: [] };
  await household.sync();
  expect(household.getSnapshot().health).toMatchObject(server.health);
  server.health = undefined; // The server went back to an older version.
  await household.sync();
  expect(household.getSnapshot().health).toBeNull();
});

test('keeps the language on this phone only', async () => {
  const ana = await phone('Ana');
  expect(ana.household.getSnapshot().settings.language).toBe('system');
  await ana.household.setLanguage('hr');
  await ana.household.sync();
  expect((await ana.reopen()).getSnapshot().settings.language).toBe('hr');
  expect((await phone('Ivo')).household.getSnapshot().settings.language).toBe('system');
});

test('keeps the code of a server error, for the translated text', async () => {
  const { household } = await phone();
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  server.onSync = () => {
    throw new ServerError(500, 'server_problem', 'The server had a problem');
  };
  await household.sync();
  expect(household.getSnapshot().sync).toMatchObject({ status: 'error', error: 'server_problem' });
  expect(log).toHaveBeenCalled();
  log.mockRestore();
});

test('deleting reaches the other phone', async () => {
  const ana = (await phone('Ana')).household;
  await ana.addTransaction(lunch);
  await ana.sync();
  const ivo = (await phone('Ivo')).household;
  await ivo.deleteTransaction(ivo.getSnapshot().transactions[0].id);
  await ivo.sync();
  await ana.sync();
  expect(amounts(ana)).toEqual([]);
});

test('an edit wins over what it replaces even when this phone has a slow clock', async () => {
  const { household } = await phone();
  await household.addTransaction(lunch);
  await household.sync();
  const [e] = household.getSnapshot().transactions;
  const clock = jest.spyOn(Date, 'now').mockReturnValue(e.updatedAt - 60_000);
  await household.updateTransaction(e.id, { ...lunch, amountCents: 7 });
  await household.sync();
  clock.mockRestore();
  expect(server.rows.get(e.id)?.row.amountCents).toBe(7);
});

test('phones refill a server that lost its data', async () => {
  const { household } = await phone();
  await household.addTransaction(lunch);
  await household.sync();
  server.rows.clear();
  server.rev = 0;
  server.epoch = 'e2';
  await household.sync();
  expect([...server.rows.values()].some((r) => r.row.note === 'Lunch')).toBe(true);
  expect(household.getSnapshot().sync).toMatchObject({ status: 'synced', pending: 0 });
});

test('a removed phone keeps its data and asks to pair again', async () => {
  const { household } = await phone();
  await household.addTransaction(lunch);
  await household.sync();
  server.paired = false;
  await household.sync();
  expect(household.getSnapshot().name).toBeNull();
  expect(amounts(household)).toEqual([1250]);
  await household.pair('1234', 'Ana');
  expect(household.getSnapshot().sync.status).toBe('synced');
});

test('the budget is shared; the theme is not', async () => {
  const ana = (await phone('Ana')).household;
  await ana.updateSettings({ monthlyBudgetCents: 5000 });
  await ana.setTheme('dark');
  await ana.sync();
  const ivo = (await phone('Ivo')).household;
  expect(ivo.getSnapshot().settings).toEqual({
    currency: 'EUR',
    monthlyBudgetCents: 5000,
    theme: 'system',
    language: 'system',
  });
  await ivo.updateSettings({ monthlyBudgetCents: null });
  await ivo.sync();
  await ana.sync();
  expect(ana.getSnapshot().settings.monthlyBudgetCents).toBeNull();
});

test.each([true, false])('a currency saved by an older app shows as EUR (unsent: %s)', async (dirty) => {
  globalThis.indexedDB = new IDBFactory();
  const db = new LocalDb();
  await db.save({ settings: [{ key: 'currency', value: 'CHF', updatedAt: 5000, dirty }] });
  const household = await Household.open(db, server);
  expect(household.getSnapshot().settings.currency).toBe('EUR');
  await household.pair('1234', 'Ana');
  expect(household.getSnapshot().settings.currency).toBe('EUR');
  expect(household.getSnapshot().sync.pending).toBe(0);
});

test('a new phone does not send a currency', async () => {
  const { household } = await phone();
  await household.sync();
  expect(server.requests.flatMap((r) => r.settings)).toEqual([]);
});

describe('undoing a delete', () => {
  test('before the delete was synced, also offline', async () => {
    const { household, reopen } = await phone();
    await household.addTransaction(lunch);
    await household.sync();
    const [entry] = household.getSnapshot().transactions;
    server.online = false;
    await household.deleteTransaction(entry.id);
    expect(amounts(household)).toEqual([]);
    await household.undoDelete(entry.id);
    expect(household.getSnapshot().transactions).toMatchObject([{ ...lunch, id: entry.id }]);
    expect(amounts(await reopen())).toEqual([1250]);
    server.online = true;
    await household.sync();
    expect(server.rows.get(entry.id)?.row.deleted).toBe(false);
  });

  test('after every phone already knew about the delete', async () => {
    const ana = (await phone('Ana')).household;
    await ana.addTransaction(lunch);
    await ana.sync();
    const ivo = (await phone('Ivo')).household;
    const [{ id }] = ana.getSnapshot().transactions;
    await ana.deleteTransaction(id);
    await ana.sync();
    await ivo.sync();
    expect(amounts(ivo)).toEqual([]);
    await ana.undoDelete(id);
    await ana.sync();
    await ivo.sync();
    expect(ivo.getSnapshot().transactions).toEqual(ana.getSnapshot().transactions);
    expect(ivo.getSnapshot().transactions).toMatchObject([{ ...lunch, id, addedBy: 'Ana' }]);
  });
});

test('only new changes are sent each time', async () => {
  const { household } = await phone();
  await household.addTransaction(lunch);
  await household.sync();
  await household.sync();
  expect(server.requests.at(-1)).toMatchObject({ expenses: [], settings: [], since: server.rev });
});

describe('recurring entries', () => {
  const rent: RecurringInput = {
    kind: 'expense',
    amountCents: 60000,
    category: 'bills',
    note: 'Rent',
    frequency: 'monthly',
    startDate: '2026-01-31',
  };
  const list = (h: Household) =>
    h.getSnapshot().transactions.map((t) => [t.date, t.amountCents] as const);
  const setToday = (day: string) => jest.setSystemTime(new Date(`${day}T12:00:00`));

  beforeEach(() => {
    jest.useFakeTimers({ now: 0, doNotFake: ['setImmediate', 'setTimeout', 'queueMicrotask', 'nextTick'] });
    setToday('2026-03-15');
  });
  afterEach(() => jest.useRealTimers());

  test('creates what is due now, then each new entry when its day comes', async () => {
    const { household, reopen } = await phone();
    await household.addRecurring(rent);
    expect(list(household)).toEqual([['2026-02-28', 60000], ['2026-01-31', 60000]]);
    await household.sync();
    expect(household.getSnapshot().sync.pending).toBe(0);

    setToday('2026-03-31');
    const later = await reopen();
    await later.sync();
    expect(list(later)[0]).toEqual(['2026-03-31', 60000]);
    expect(later.getSnapshot().sync.pending).toBe(0);
  });

  test('both phones creating the same entry gives one entry', async () => {
    const ana = (await phone('Ana')).household;
    await ana.addRecurring(rent);
    await ana.sync();
    const ivo = (await phone('Ivo')).household;
    setToday('2026-04-30');
    server.online = false;
    await Promise.all([ana.sync(), ivo.sync()]);
    expect(list(ana)).toHaveLength(4);
    expect(list(ivo)).toEqual(list(ana));
    server.online = true;
    await ana.sync();
    await ivo.sync();
    await ana.sync();
    expect(list(ivo)).toHaveLength(4);
    expect(list(ivo)).toEqual(list(ana));
    expect([...server.rows.values()].filter((r) => 'date' in r.row)).toHaveLength(4);
  });

  test('deleting or editing one entry sticks and leaves the rest alone', async () => {
    const { household } = await phone();
    await household.addRecurring(rent);
    await household.sync();
    const [feb, jan] = household.getSnapshot().transactions;
    await household.deleteTransaction(feb.id);
    await household.updateTransaction(jan.id, { ...lunch, amountCents: 5, date: jan.date });
    await household.sync(); // Lets the sync that the change started finish first.
    setToday('2026-04-01');
    await household.sync();
    expect(list(household)).toEqual([['2026-03-31', 60000], ['2026-01-31', 5]]);
  });

  test('undoing the delete of one entry brings it back once', async () => {
    const { household } = await phone();
    server.online = false; // The entries were never sent, so a sync could still redo them.
    await household.addRecurring(rent);
    const before = list(household);
    const [{ id }] = household.getSnapshot().transactions;
    await household.deleteTransaction(id);
    await household.undoDelete(id);
    expect(list(household)).toEqual(before);
    server.online = true;
    await household.sync();
    await household.sync();
    expect(list(household)).toEqual(before);
    expect(server.rows.get(id)?.row.deleted).toBe(false);
  });

  describe('undoing the delete of an entry that was never sent', () => {
    /** Ivo is away when an entry of the shared series becomes due on his phone. */
    const away = async () => {
      const ana = (await phone('Ana')).household;
      await ana.addRecurring(rent);
      await ana.sync();
      const ivo = (await phone('Ivo')).household;
      server.online = false;
      setToday('2026-03-31');
      await ivo.sync();
      const [entry] = ivo.getSnapshot().transactions;
      expect(entry.date).toBe('2026-03-31');
      const series = ana.getSnapshot().recurring[0].id;
      return { ana, ivo, id: entry.id, series };
    };
    const march = (h: Household) => list(h).filter(([date]) => date === '2026-03-31');

    test.each([true, false])('follows a changed amount (already on the server: %s)', async (there) => {
      const { ana, ivo, id, series } = await away();
      await ivo.deleteTransaction(id);
      await ivo.undoDelete(id);
      await ivo.sync();
      if (!there) setToday('2026-03-30');
      server.online = true;
      await ana.updateRecurring(series, { ...rent, amountCents: 70000 });
      await ana.sync();
      setToday('2026-03-31');
      await ivo.sync();
      await ana.sync();
      expect(march(ivo)).toEqual([['2026-03-31', 70000]]);
      expect(march(ana)).toEqual(march(ivo));
    });

    test('follows a series that was stopped', async () => {
      const { ana, ivo, id, series } = await away();
      await ivo.deleteTransaction(id);
      await ivo.undoDelete(id);
      await ivo.sync();
      setToday('2026-03-30');
      server.online = true;
      await ana.stopRecurring(series);
      await ana.sync();
      setToday('2026-03-31');
      await ivo.sync();
      expect(march(ivo)).toEqual([]);
    });

    test('sticks when the server got the delete but the answer was lost', async () => {
      const { ana, ivo, id } = await away();
      server.online = true;
      server.onSync = () => {
        throw new UnreachableError();
      };
      await ivo.deleteTransaction(id);
      await ivo.sync();
      expect(server.rows.get(id)?.row.deleted).toBe(true);
      server.onSync = null;
      await ivo.undoDelete(id);
      await ivo.sync();
      await ana.sync();
      expect(march(ivo)).toEqual([['2026-03-31', 60000]]);
      expect(march(ana)).toEqual(march(ivo));
    });

    test('sticks when the delete is being sent at that moment', async () => {
      const { ana, ivo, id } = await away();
      server.online = true;
      server.onSync = async () => {
        if (!server.rows.get(id)?.row.deleted) return;
        server.onSync = null;
        await ivo.undoDelete(id);
      };
      await ivo.deleteTransaction(id);
      await ivo.sync();
      expect(server.onSync).toBeNull();
      await ana.sync();
      expect(march(ivo)).toEqual([['2026-03-31', 60000]]);
      expect(march(ana)).toEqual(march(ivo));
    });

    test('sticks when the entry reached the server during the delete', async () => {
      const { ana, ivo, id, series } = await away();
      server.online = true;
      server.onSync = async () => {
        if (!server.rows.has(id)) return;
        // The server has the entry. This phone deletes it, then loses the connection.
        server.onSync = null;
        await ivo.deleteTransaction(id);
        server.online = false;
      };
      await ivo.sync();
      expect(server.onSync).toBeNull();
      expect(server.rows.get(id)?.row.deleted).toBe(false);
      await ivo.undoDelete(id);
      await ivo.sync();
      server.online = true;
      await ana.stopRecurring(series);
      await ana.sync();
      await ivo.sync();
      await ana.sync();
      expect(march(ivo)).toEqual([['2026-03-31', 60000]]);
      expect(march(ana)).toEqual(march(ivo));
    });

    test('sticks after deleting it twice while the first delete is being sent', async () => {
      const { ana, ivo, id } = await away();
      server.online = true;
      server.onSync = async () => {
        if (!server.rows.get(id)?.row.deleted) return;
        server.onSync = null;
        await ivo.undoDelete(id);
        await ivo.deleteTransaction(id);
        server.online = false;
      };
      await ivo.deleteTransaction(id);
      await ivo.sync();
      expect(server.onSync).toBeNull();
      await ivo.undoDelete(id);
      await ivo.sync();
      server.online = true;
      await ivo.sync();
      await ana.sync();
      expect(march(ivo)).toEqual([['2026-03-31', 60000]]);
      expect(march(ana)).toEqual(march(ivo));
    });

    test('a delete without undo still sticks', async () => {
      const { ana, ivo, id } = await away();
      await ivo.deleteTransaction(id);
      await ivo.sync(); // Lets the sync that the change started finish first.
      server.online = true;
      await ivo.sync();
      await ana.sync();
      expect([march(ivo), march(ana)]).toEqual([[], []]);
    });
  });

  test('changing the amount applies to later entries only', async () => {
    const { household } = await phone();
    await household.addRecurring(rent);
    const [{ id }] = household.getSnapshot().recurring;
    await household.updateRecurring(id, { ...rent, amountCents: 65000 });
    await household.sync(); // Lets the sync that the change started finish first.
    setToday('2026-04-01');
    await household.sync();
    expect(list(household).map(([, cents]) => cents)).toEqual([65000, 60000, 60000]);
  });

  test('an entry created while away follows a change the other person had already made', async () => {
    const ana = (await phone('Ana')).household;
    await ana.addRecurring(rent);
    await ana.addRecurring({ ...rent, note: 'Gym', amountCents: 3000 });
    await ana.sync();
    const ivo = (await phone('Ivo')).household;
    const id = (note: string) =>
      ana.getSnapshot().recurring.find((r) => r.note === note)?.id ?? '';
    await ana.updateRecurring(id('Rent'), { ...rent, amountCents: 65000 });
    await ana.stopRecurring(id('Gym'));
    await ana.sync();

    server.online = false;
    setToday('2026-03-31');
    await ivo.sync();
    expect(list(ivo).slice(0, 2).map(([, cents]) => cents).sort()).toEqual([3000, 60000]);
    server.online = true;
    await ivo.sync();
    expect(list(ivo).filter(([date]) => date === '2026-03-31')).toEqual([['2026-03-31', 65000]]);
    await ana.sync();
    expect(list(ana)).toEqual(list(ivo));
  });

  test('a restored server gets history back unchanged, not redone with the new amount', async () => {
    const { household } = await phone();
    await household.addRecurring(rent);
    await household.sync();
    const [{ id }] = household.getSnapshot().recurring;
    await household.updateRecurring(id, { ...rent, amountCents: 65000 });
    await household.sync();
    server.rows.clear();
    server.rev = 0;
    server.epoch = 'e2';
    await household.sync();
    const sent = [...server.rows.values()].filter((r) => 'date' in r.row);
    expect(sent.map((r) => r.row.amountCents)).toEqual([60000, 60000]);
  });

  test('turning a single entry into a series does not count it twice', async () => {
    const { household } = await phone();
    await household.addTransaction({ ...lunch, date: '2026-03-10' });
    const [{ id }] = household.getSnapshot().transactions;
    await household.makeRecurring(id, { ...rent, startDate: '2026-03-10' });
    await household.sync();
    expect(list(household)).toEqual([['2026-03-10', 60000]]);
  });

  test('stopping keeps past entries and creates no more', async () => {
    const { household } = await phone();
    await household.addRecurring(rent);
    await household.stopRecurring(household.getSnapshot().recurring[0].id);
    setToday('2026-06-01');
    await household.sync();
    expect(household.getSnapshot().recurring).toEqual([]);
    expect(list(household)).toHaveLength(2);
  });
});

test('a change that cannot be stored is reported and not shown', async () => {
  const { household } = await phone();
  const put = jest.spyOn(LocalDb.prototype, 'save').mockRejectedValue(new Error('Disk full'));
  await expect(household.addTransaction(lunch)).rejects.toThrow('Disk full');
  put.mockRestore();
  await household.sync();
  expect(amounts(household)).toEqual([]);
});

test('updating from the first version keeps its data and fetches everything again', async () => {
  globalThis.indexedDB = new IDBFactory();
  await new Promise<void>((resolve) => {
    const request = indexedDB.open('expenses', 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      const { kind, ...old } = lunch;
      db.createObjectStore('expenses', { keyPath: 'id' }).put({
        ...old, id: 'old', addedBy: 'Ana', createdAt: 1, updatedAt: 1, deleted: false, dirty: true,
      }); // prettier-ignore
      db.createObjectStore('settings', { keyPath: 'key' });
      const device = db.createObjectStore('device');
      device.put('token', 'token');
      device.put('Ana', 'name');
      device.put(7, 'cursor');
    };
    request.onsuccess = () => {
      request.result.close();
      resolve();
    };
  });
  const household = await Household.open(new LocalDb(), server);
  expect(household.getSnapshot().transactions).toMatchObject([{ ...lunch, recurringId: null }]);
  await household.sync();
  expect(server.requests[0].since).toBe(0);
  expect(server.rows.get('old')?.row.kind).toBe('expense');
});
