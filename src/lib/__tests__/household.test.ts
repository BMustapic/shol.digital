import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';

import { type Api, ServerError, type SyncRequest, type SyncResponse, UnreachableError } from '../api';
import { Household } from '../household';
import { LocalDb } from '../local-db';
import type { Expense, ExpenseInput } from '../types';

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

  async pair(_code: string, name: string) {
    if (!this.online) throw new UnreachableError();
    this.paired = true;
    return { token: `token-${name}`, name };
  }

  async sync(_token: string, request: SyncRequest): Promise<SyncResponse> {
    if (!this.online) throw new UnreachableError();
    if (!this.paired) throw new ServerError(401, 'not paired');
    this.requests.push(request);
    if ((request.epoch && request.epoch !== this.epoch) || request.since > this.rev) {
      return { reset: true, epoch: this.epoch };
    }
    const sent = [...request.expenses, ...request.settings].map((row) => {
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
      epoch: this.epoch,
      cursor,
      expenses: all.filter((r) => 'id' in r),
      settings: all.filter((r) => 'key' in r),
    };
  }
}

const lunch: ExpenseInput = {
  amountCents: 1250,
  category: 'eating_out',
  note: 'Lunch',
  date: '2026-03-09',
};

let server: FakeServer;
const phone = async (name = 'Ana', currency = 'EUR') => {
  // Each phone gets storage of its own; LocalDb keeps the connection it opened first.
  globalThis.indexedDB = new IDBFactory();
  const db = new LocalDb();
  const household = await Household.open(db, server, currency);
  await household.pair('1234', name);
  return { household, reopen: () => Household.open(db, server, currency) };
};
const amounts = (h: Household) => h.getSnapshot().expenses.map((e: Expense) => e.amountCents);

beforeEach(() => {
  server = new FakeServer();
});

test('works away from home, survives a restart, and syncs later', async () => {
  const ana = await phone();
  server.online = false;
  await ana.household.addExpense(lunch);
  await ana.household.sync();
  expect(ana.household.getSnapshot().sync).toMatchObject({ status: 'away', pending: 1 });

  const restarted = await ana.reopen();
  expect(restarted.getSnapshot().sync.pending).toBe(1);
  server.online = true;
  await restarted.sync();
  expect(restarted.getSnapshot().sync).toMatchObject({ status: 'synced', pending: 0 });

  const ivo = await phone('Ivo');
  expect(ivo.household.getSnapshot().expenses).toMatchObject([{ ...lunch, addedBy: 'Ana' }]);
});

test('an edit made while a sync is running is not lost', async () => {
  const { household } = await phone();
  await household.addExpense(lunch);
  await household.sync();
  const [{ id }] = household.getSnapshot().expenses;

  server.onSync = async () => {
    server.onSync = null;
    await household.updateExpense(id, { ...lunch, amountCents: 2 });
  };
  await household.updateExpense(id, { ...lunch, amountCents: 1 });
  await household.sync();
  expect(amounts(household)).toEqual([2]);
  expect(server.rows.get(id)?.row.amountCents).toBe(2);
  expect(household.getSnapshot().sync.pending).toBe(0);
});

test('two offline edits: the later one wins on both phones', async () => {
  const ana = (await phone('Ana')).household;
  await ana.addExpense(lunch);
  await ana.sync();
  const ivo = (await phone('Ivo')).household;
  const [{ id }] = ivo.getSnapshot().expenses;

  server.online = false;
  await ana.updateExpense(id, { ...lunch, amountCents: 111 });
  await ana.sync();
  await new Promise((r) => setTimeout(r, 5));
  await ivo.updateExpense(id, { ...lunch, amountCents: 222 });
  await ivo.sync();
  server.online = true;
  await ivo.sync();
  await ana.sync();
  expect([amounts(ana), amounts(ivo)]).toEqual([[222], [222]]);
});

test('deleting reaches the other phone', async () => {
  const ana = (await phone('Ana')).household;
  await ana.addExpense(lunch);
  await ana.sync();
  const ivo = (await phone('Ivo')).household;
  await ivo.deleteExpense(ivo.getSnapshot().expenses[0].id);
  await ivo.sync();
  await ana.sync();
  expect(amounts(ana)).toEqual([]);
});

test('an edit wins over what it replaces even when this phone has a slow clock', async () => {
  const { household } = await phone();
  await household.addExpense(lunch);
  await household.sync();
  const [e] = household.getSnapshot().expenses;
  const clock = jest.spyOn(Date, 'now').mockReturnValue(e.updatedAt - 60_000);
  await household.updateExpense(e.id, { ...lunch, amountCents: 7 });
  await household.sync();
  clock.mockRestore();
  expect(server.rows.get(e.id)?.row.amountCents).toBe(7);
});

test('phones refill a server that lost its data', async () => {
  const { household } = await phone();
  await household.addExpense(lunch);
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
  await household.addExpense(lunch);
  await household.sync();
  server.paired = false;
  await household.sync();
  expect(household.getSnapshot().name).toBeNull();
  expect(amounts(household)).toEqual([1250]);
  await household.pair('1234', 'Ana');
  expect(household.getSnapshot().sync.status).toBe('synced');
});

test('the currency and budget are shared; the theme is not', async () => {
  const ana = (await phone('Ana', 'CHF')).household;
  await ana.updateSettings({ monthlyBudgetCents: 5000 });
  await ana.setTheme('dark');
  await ana.sync();
  const ivo = (await phone('Ivo', 'USD')).household;
  expect(ivo.getSnapshot().settings).toEqual({
    currency: 'CHF',
    monthlyBudgetCents: 5000,
    theme: 'system',
  });
  await ivo.updateSettings({ monthlyBudgetCents: null });
  await ivo.sync();
  await ana.sync();
  expect(ana.getSnapshot().settings.monthlyBudgetCents).toBeNull();
});

test('only new changes are sent each time', async () => {
  const { household } = await phone();
  await household.addExpense(lunch);
  await household.sync();
  await household.sync();
  expect(server.requests.at(-1)).toMatchObject({ expenses: [], settings: [], since: server.rev });
});
