---
todos:
  - id: server
    status: completed
    content: Make the server keep EUR whatever currency a phone sends, with a test for an older app
  - id: app-data
    status: completed
    content: Show EUR on every phone and stop sending a currency, with tests
  - id: app-screens
    status: completed
    content: Remove the currency screen and its row in Settings
  - id: docs
    status: completed
    content: Update the README
name: Always EUR
overview: Make EUR the only household currency, without breaking phones that have an older app.
isProject: false
---

# Always use EUR as the household currency

Issue: [#32](https://github.com/BMustapic/shol.digital/issues/32). Build this first, because [#28](https://github.com/BMustapic/shol.digital/issues/28) needs it and it changes the same files as
the other plans.

## Approach

**Server.** In `sync()`, a `currency` setting gets the value `EUR` before it is stored. It keeps the
phone's `updatedAt`. The answer then counts as the newest version, so an older app accepts EUR and has
nothing left to send. The rule that checks the setting stays, so the request isn't refused.

**App.** `publish()` always gives `EUR`, so a phone that has another currency saved shows EUR too. The
app no longer adds a currency when it syncs for the first time. `settings.currency` stays in the
snapshot, so the screens that format amounts don't change.

**Kept for #28:** the `CURRENCIES` list, `currencyDecimals` and the stored `currency` setting.

**Assumption:** nobody uses the app yet, as on 27 December 2026. Amounts saved in another currency would
show as EUR without being converted. Check this again before the merge.

Design: no brief needed. One row and one screen go away.

## Files

| Path | Change |
| ---- | ------ |
| `server/server.py` | Store EUR for every currency change |
| `server/test_server.py` | An older app sends CHF and gets EUR back. Its next sync gets nothing new |
| `src/lib/household.ts` | Always EUR, no `defaultCurrency`, no currency added by `merge()` |
| `src/lib/types.ts` | `updateSettings` accepts only the budget |
| `src/store/store.tsx` | Remove `deviceCurrency()` |
| `src/lib/money.ts` | Remove `isSupportedCurrency`, which nothing uses any more |
| `src/app/currency.tsx` | Delete |
| `src/app/_layout.tsx`, `src/app/(tabs)/settings.tsx` | Remove the screen and the row |
| `src/lib/__tests__/household.test.ts` | A phone with CHF saved, also as an unsent change, shows EUR and has nothing left to send |
| `README.md` | The currency is always EUR and can't be changed |

## Steps

1. `server`: write the failing test for an older app, then keep EUR in `sync()`.
2. `app-data`: do the same in `household.ts`. The CSV test already checks for EUR.
3. `app-screens`: remove the screen, its route and the row in Settings.
4. `docs`: change the two places in the README that mention the currency.

## Out of scope

- Entries in another currency ([#28](https://github.com/BMustapic/shol.digital/issues/28)) and changing the household currency ([#34](https://github.com/BMustapic/shol.digital/issues/34)).
- Changing a currency that is already in the server's database. The app shows EUR anyway.
- Removing `expo-localization`. [#10](https://github.com/BMustapic/shol.digital/issues/10) uses it for the language.
