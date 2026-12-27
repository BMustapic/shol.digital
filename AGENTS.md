# Notes for coding agents

Shol.Digital is a household expense tracker: an Expo Router app built for the **web only** and installed as a PWA,
plus a small Python server on a home laptop. See README.md for the layout and commands.

- Expo and React Native change between releases. Check the installed version's types or the docs for
  the SDK in `package.json` instead of relying on memory.
- The server uses only Python's standard library and Debian packages, so the laptop needs no
  separate updates. Keep it that way.
- The app must keep working with no server: save locally first, sync afterwards.
- Sync rules live in both `src/lib/household.ts` and `server/server.py`. Change them together.
  Phones update later than the server, so the server has to accept requests from older apps.
- The app was first called Expenses. `expenses.local`, the `expense-tracker` command, its folders and
  the database keep those names: changing the address would make every phone start over.
- Stored field names and category ids are already on people's phones. Don't rename them.
- In storage and in the sync messages `expenses` holds income too; `kind` tells them apart.
- Entries made from a series get an id built from the series and the date (`occurrenceId`), so two
  phones never create duplicates. Changing that function would duplicate everyone's history.
- When adding synced fields: add the column to `ADDED_COLUMNS` in the server, raise `VERSION` in
  `local-db.ts` if phones must fetch everything again, and keep older apps working (`version`).
- Before finishing, run `npm test`, `npm run test:server`, `npm run typecheck` and `npm run lint`.
