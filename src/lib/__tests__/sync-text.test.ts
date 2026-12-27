import { syncText } from '../sync-text';

const syncedAt = (hour: number, minute: number) =>
  syncText({
    status: 'synced',
    pending: 0,
    lastSyncedAt: new Date(2026, 2, 9, hour, minute).getTime(),
    error: null,
  });

test('the last sync time is in 24-hour format on an American device', () => {
  const original = Date.prototype.toLocaleTimeString;
  const spy = jest
    .spyOn(Date.prototype, 'toLocaleTimeString')
    .mockImplementation(function (this: Date, locale, options) {
      return original.call(this, locale ?? 'en-US', options);
    });
  expect(syncedAt(15, 5)).toBe('Synced at 15:05.');
  expect(syncedAt(0, 5)).toBe('Synced at 00:05.');
  spy.mockRestore();
});
